const express = require('express');
const SavedSearch = require('../models/SavedSearch');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res) => {
  try {
    const list = await SavedSearch.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load saved searches.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { keyword, category, type, location, crossUniversity } = req.body;
    if (!keyword || !String(keyword).trim()) {
      return res.status(400).json({ error: 'Please enter a keyword to save this search alert.' });
    }
    const created = await SavedSearch.create({
      userId: req.user._id,
      universityId: req.user.universityId?._id || req.user.universityId || null,
      keyword: String(keyword).trim(),
      category: category || 'All',
      type: type || '',
      location: location ? String(location).trim() : '',
      crossUniversity: Boolean(crossUniversity),
    });
    res.status(201).json({ message: `Saved search alert for "${created.keyword}"!`, savedSearch: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save search alert.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await SavedSearch.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    res.json({ message: 'Saved search removed.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete saved search.' });
  }
});

module.exports = router;
