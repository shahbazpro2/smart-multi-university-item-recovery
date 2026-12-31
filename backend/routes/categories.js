const express = require('express');
const Category = require('../models/Category');
const { protect, authorize } = require('../middleware/auth');
const { logAdminAudit } = require('../utils/notificationService');

const router = express.Router();

const DEFAULT_CATEGORIES = [
  { name: 'Electronics', icon: 'laptop', order: 1 },
  { name: 'Wallets/Bags', icon: 'bag-personal-outline', order: 2 },
  { name: 'Keys', icon: 'key-variant', order: 3 },
  { name: 'ID/Documents', icon: 'card-account-details-outline', order: 4 },
  { name: 'Clothing', icon: 'tshirt-crew-outline', order: 5 },
  { name: 'Other', icon: 'shape-outline', order: 99 },
];

async function ensureDefaultCategories() {
  const count = await Category.countDocuments({});
  if (count === 0) {
    await Category.insertMany(DEFAULT_CATEGORIES);
  }
}

// GET /api/categories — active categories for all app screens
router.get('/', async (req, res) => {
  try {
    await ensureDefaultCategories();
    const list = await Category.find({ isActive: { $ne: false } }).sort({ order: 1, name: 1 });
    res.json(list);
  } catch (err) {
    console.error('Get categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

// GET /api/categories/all — all categories (including disabled) for admin/superadmin
router.get('/all', protect, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDefaultCategories();
    const list = await Category.find({}).sort({ order: 1, name: 1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

// POST /api/categories — create category (admin / superadmin)
router.post('/', protect, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const icon = String(req.body.icon || 'tag-outline').trim() || 'tag-outline';
    const order = typeof req.body.order === 'number' ? req.body.order : 50;
    if (!name) return res.status(400).json({ error: 'Category name is required.' });

    const existing = await Category.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (existing) return res.status(400).json({ error: 'A category with this name already exists.' });

    const category = await Category.create({ name, icon, order, isActive: true });
    await logAdminAudit(req.user, 'Added Category', 'category', category._id, category.name);
    res.status(201).json({ message: `Category "${category.name}" created.`, category });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

// PUT /api/categories/:id — update category name, icon, order, or active status
router.put('/:id', protect, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const update = {};
    if (req.body.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (!cleanName) return res.status(400).json({ error: 'Category name cannot be empty.' });
      update.name = cleanName;
    }
    if (req.body.icon !== undefined) update.icon = String(req.body.icon).trim() || 'tag-outline';
    if (req.body.isActive !== undefined) update.isActive = Boolean(req.body.isActive);
    if (typeof req.body.order === 'number') update.order = req.body.order;

    const category = await Category.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!category) return res.status(404).json({ error: 'Category not found.' });

    await logAdminAudit(req.user, 'Updated Category', 'category', category._id, category.name);
    res.json({ message: `Category "${category.name}" updated.`, category });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ error: 'Category name already exists.' });
    res.status(500).json({ error: 'Failed to update category.' });
  }
});

// DELETE /api/categories/:id — delete category
router.delete('/:id', protect, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ error: 'Category not found.' });

    await logAdminAudit(req.user, 'Deleted Category', 'category', category._id, category.name);
    res.json({ message: `Category "${category.name}" deleted.` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete category.' });
  }
});

module.exports = router;
