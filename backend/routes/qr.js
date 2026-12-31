const express = require('express');
const crypto = require('crypto');
const QRCodeLib = require('qrcode');
const QRCode = require('../models/QRCode');
const Item = require('../models/Item');
const { protect } = require('../middleware/auth');
const { createNotification, logUserActivity } = require('../utils/notificationService');

const router = express.Router();
router.use(protect);

// POST /api/qr/preregister — Preventive QR tag for a personal belonging BEFORE losing it
router.post('/preregister', async (req, res) => {
  try {
    const { title, category, description } = req.body;
    if (!title || !category) {
      return res.status(400).json({ error: 'Item name and category are required.' });
    }

    const codeString = `SMUIRS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const imageUrl = await QRCodeLib.toDataURL(codeString, {
      width: 300,
      margin: 2,
      color: { dark: '#0B1120', light: '#ffffff' },
    });

    const item = await Item.create({
      title: String(title).trim(),
      description: description ? String(description).trim() : 'Pre-registered personal belonging protected by SMUIRS QR Tag.',
      category,
      location: 'Personal Belonging',
      date: new Date(),
      type: 'registered',
      status: 'active',
      qrCodeId: codeString,
      user: req.user._id,
      universityId: req.user.universityId ? (req.user.universityId._id || req.user.universityId) : null,
    });

    const qrCode = await QRCode.create({
      itemId: item._id,
      ownerId: req.user._id,
      codeString,
      imageUrl,
    });

    await logUserActivity(req.user._id, `Pre-registered QR tag (${codeString}) for "${item.title}"`);
    const populated = await QRCode.findById(qrCode._id).populate('itemId', 'title category location type status');
    res.status(201).json({ message: 'Preventive QR tag created!', qrCode: populated });
  } catch (err) {
    console.error('QR preregister error:', err);
    res.status(500).json({ error: 'Failed to pre-register QR tag.' });
  }
});

// POST /api/qr/generate/:itemId
router.post('/generate/:itemId', async (req, res) => {
  try {
    const item = await Item.findById(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    if (item.user.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only the item owner can generate a QR code for this item.' });
    }

    let existing = await QRCode.findOne({ itemId: item._id }).populate('itemId', 'title category location type status');
    if (existing) return res.json({ message: 'QR code retrieved.', qrCode: existing });

    const codeString = `SMUIRS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const imageUrl = await QRCodeLib.toDataURL(codeString, {
      width: 300,
      margin: 2,
      color: { dark: '#0B1120', light: '#ffffff' },
    });

    const qrCode = await QRCode.create({
      itemId: item._id,
      ownerId: item.user,
      codeString,
      imageUrl,
    });

    item.qrCodeId = codeString;
    await item.save();

    await logUserActivity(req.user._id, `Generated QR code (${codeString}) for "${item.title}"`);
    const populated = await QRCode.findById(qrCode._id).populate('itemId', 'title category location type status');
    res.status(201).json({ message: 'QR code generated successfully!', qrCode: populated });
  } catch (err) {
    console.error('QR generate error:', err);
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// GET /api/qr/my
router.get('/my', async (req, res) => {
  try {
    const qrCodes = await QRCode.find({ ownerId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('itemId', 'title category location type status date images');
    res.json(qrCodes.filter(q => q.itemId));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load QR codes.' });
  }
});

// GET /api/qr/scan/:codeString
router.get('/scan/:codeString', async (req, res) => {
  try {
    const code = String(req.params.codeString || '').trim().toUpperCase();
    const qr = await QRCode.findOne({ codeString: code }).populate({
      path: 'itemId',
      populate: { path: 'universityId', select: 'name city' },
    });

    if (!qr || !qr.itemId) {
      return res.status(404).json({
        error: 'Unrecognized or invalid QR code. Please check the tracking code and try again.',
      });
    }

    qr.scanCount += 1;
    qr.lastScannedAt = new Date();
    await qr.save();

    const item = qr.itemId;
    const isRecovered = item.status === 'recovered' || item.status === 'resolved';

    res.json({
      qrCode: { codeString: qr.codeString, scanCount: qr.scanCount, createdAt: qr.createdAt },
      item: {
        _id: item._id,
        ownerId: item.user,
        title: item.title,
        description: item.description,
        category: item.category,
        location: item.location,
        date: item.date,
        type: item.type,
        status: item.status,
        images: item.images,
        university: item.universityId?.name || 'Verified University',
        isOwnItem: item.user.toString() === req.user._id.toString(),
      },
      alreadyRecovered: isRecovered,
      notice: isRecovered
        ? 'This item has already been marked as recovered.'
        : 'Item identified! Owner contact details remain private. Notify the owner or start an anonymous chat.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to process QR code.' });
  }
});

// POST /api/qr/notify/:codeString
router.post('/notify/:codeString', async (req, res) => {
  try {
    const code = String(req.params.codeString || '').trim().toUpperCase();
    const { foundLocation, note } = req.body;

    const qr = await QRCode.findOne({ codeString: code }).populate('itemId');
    if (!qr || !qr.itemId) return res.status(404).json({ error: 'QR code not found.' });

    const item = qr.itemId;
    if (item.status === 'recovered' || item.status === 'resolved') {
      return res.status(400).json({ error: 'This item has already been marked as recovered.' });
    }

    const locInfo = foundLocation ? ` near ${foundLocation}` : '';
    const noteInfo = note ? ` Message: "${note}"` : '';

    await createNotification({
      userId: qr.ownerId,
      notificationType: 'qr',
      title: `QR Tag Scanned: ${item.title}`,
      message: `A verified campus member scanned your QR tag (${code})${locInfo}.${noteInfo}`,
      relatedEntityId: item._id,
      relatedEntityType: 'item',
    });

    await logUserActivity(req.user._id, `Scanned QR ${code} and notified owner of "${item.title}"`);
    res.json({
      message: 'Owner has been notified instantly! You can also open Anonymous Chat to arrange return.',
      itemId: item._id,
      ownerId: qr.ownerId,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to notify item owner.' });
  }
});

module.exports = router;
