const express = require('express');
const MatchResult = require('../models/MatchResult');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const { protect } = require('../middleware/auth');
const { runMatchingForItem } = require('../utils/aiMatchingService');
const { createNotification, logUserActivity } = require('../utils/notificationService');

const router = express.Router();
router.use(protect);

// GET /api/matches — List all matches involving the logged-in user's items
router.get('/', async (req, res) => {
  try {
    const myItems = await Item.find({ user: req.user._id }).select('_id');
    const myItemIds = myItems.map(i => i._id);

    const matches = await MatchResult.find({
      $or: [
        { lostItemId: { $in: myItemIds } },
        { foundItemId: { $in: myItemIds } },
      ],
    })
      .sort({ similarityScore: -1, createdAt: -1 })
      .populate({
        path: 'lostItemId',
        populate: { path: 'user', select: 'name role universityId' },
      })
      .populate({
        path: 'foundItemId',
        populate: { path: 'user', select: 'name role universityId' },
      });

    // Filter out orphaned matches if an item was deleted
    const valid = matches.filter(m => m.lostItemId && m.foundItemId);

    // Check which found items have approved claims by the current user
    const uid = req.user._id.toString();
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const foundIds = valid.map(m => m.foundItemId._id);
    const approvedClaims = await Claim.find({
      itemId: { $in: foundIds },
      claimantId: req.user._id,
      claimStatus: 'approved',
    }).select('itemId');
    const approvedSet = new Set(approvedClaims.map(c => c.itemId.toString()));

    const enriched = valid.map(m => {
      const obj = m.toObject();
      const found = obj.foundItemId;
      const foundOwnerId = found?.user?._id?.toString() || found?.user?.toString();
      const hasQuestions = Array.isArray(found?.customQuestions) && found.customQuestions.length > 0;
      const isFoundOwner = foundOwnerId === uid;
      obj.canChat = isAdmin || isFoundOwner || !hasQuestions || approvedSet.has(found._id.toString());
      return obj;
    });

    res.json(enriched);
  } catch (err) {
    console.error('Get matches error:', err);
    res.status(500).json({ error: 'Failed to load AI matches.' });
  }
});

// POST /api/matches/run/:itemId — Manually trigger AI matching for an item
router.post('/run/:itemId', async (req, res) => {
  try {
    const item = await Item.findById(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const matches = await runMatchingForItem(item);
    res.json({
      message: `AI matching completed. Found ${matches.length} potential match(es).`,
      matchCount: matches.length,
      matches,
    });
  } catch (err) {
    console.error('Run matching error:', err);
    res.status(500).json({ error: 'Failed to run AI matching.' });
  }
});

// PUT /api/matches/:id/status — Accept or dismiss a match
router.put('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['accepted', 'dismissed', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid match status.' });
    }

    const match = await MatchResult.findById(req.params.id)
      .populate('lostItemId')
      .populate('foundItemId');
    if (!match) return res.status(404).json({ error: 'Match not found.' });

    const uid = req.user._id.toString();
    const isOwner = match.lostItemId?.user?.toString() === uid;
    const isFinder = match.foundItemId?.user?.toString() === uid;
    if (!isOwner && !isFinder && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Not authorized to update this match.' });
    }

    match.matchStatus = status;
    await match.save();

    if (status === 'accepted') {
      await Item.findByIdAndUpdate(match.lostItemId._id, { status: 'matched' });
      await Item.findByIdAndUpdate(match.foundItemId._id, { status: 'matched' });

      const otherUserId = isOwner ? match.foundItemId.user : match.lostItemId.user;
      await createNotification({
        userId: otherUserId,
        notificationType: 'match',
        title: 'Match Accepted!',
        message: `Your match for "${match.foundItemId.title}" was accepted. You can now coordinate recovery.`,
        relatedEntityId: match._id,
        relatedEntityType: 'match',
      });
      await logUserActivity(req.user._id, `Accepted AI match for "${match.foundItemId.title}"`);
    }

    res.json({ message: `Match ${status}.`, match });
  } catch (err) {
    console.error('Update match status error:', err);
    res.status(500).json({ error: 'Failed to update match status.' });
  }
});

module.exports = router;
