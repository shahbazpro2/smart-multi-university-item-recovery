const express = require('express');
const Claim = require('../models/Claim');
const Item = require('../models/Item');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const {
  generateVerificationQuestions,
  evaluateClaimAnswers,
  generateHandoverPin,
} = require('../utils/claimVerificationService');
const { createNotification, logUserActivity, logAdminAudit } = require('../utils/notificationService');

const router = express.Router();
router.use(protect);

function sanitizeClaim(claim, viewerId, includeExpected = false) {
  const obj = claim.toObject ? claim.toObject() : { ...claim };
  if (Array.isArray(obj.questions)) {
    obj.questions = obj.questions.map(({ expectedKeywords, expectedAnswerText, ...rest }) =>
      includeExpected ? { ...rest, expectedAnswerText } : rest
    );
  }
  const claimantId = obj.claimantId?._id ? String(obj.claimantId._id) : String(obj.claimantId);
  obj.isClaimant = viewerId ? claimantId === String(viewerId) : false;
  // Only expose the 4-digit Handover PIN to the verified claimant; reporter/finder asks for it at meetup
  if (!obj.isClaimant) {
    obj.hasHandoverPin = Boolean(obj.handoverPin);
    delete obj.handoverPin;
  }
  return obj;
}

// POST /api/claims/initiate/:itemId
router.post('/initiate/:itemId', async (req, res) => {
  try {
    const item = await Item.findById(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    if (item.user.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot submit a claim on your own item.' });
    }
    if (item.status === 'recovered' || item.status === 'resolved') {
      return res.status(400).json({ error: 'This item has already been recovered.' });
    }

    const existingClaim = await Claim.findOne({
      claimantId: req.user._id,
      itemId: item._id,
      claimStatus: { $in: ['pending', 'under_review', 'approved'] },
    }).populate('itemId', 'title category location date type images status');

    if (existingClaim) {
      if (existingClaim.claimStatus === 'pending') {
        return res.json({
          message: 'Resuming your pending verification.',
          resumed: true,
          claim: sanitizeClaim(existingClaim, req.user._id),
        });
      }
      return res.status(400).json({
        error: `You already have an active (${existingClaim.claimStatus.replace('_', ' ')}) claim for this item.`,
        claim: sanitizeClaim(existingClaim, req.user._id),
      });
    }

    const questions = generateVerificationQuestions(item);
    const claim = await Claim.create({
      claimantId: req.user._id,
      itemId: item._id,
      finderId: item.user,
      questions,
      claimStatus: 'pending',
    });

    await logUserActivity(req.user._id, `Initiated ownership claim for "${item.title}"`);
    const populated = await Claim.findById(claim._id).populate('itemId', 'title category location date type images status');
    res.status(201).json({
      message: 'Verification questions generated. Please answer to prove ownership.',
      claim: sanitizeClaim(populated, req.user._id),
    });
  } catch (err) {
    console.error('Initiate claim error:', err);
    res.status(500).json({ error: 'Failed to initiate claim.' });
  }
});

// POST /api/claims/:claimId/verify
router.post('/:claimId/verify', async (req, res) => {
  try {
    const { answers } = req.body;
    const claim = await Claim.findById(req.params.claimId).populate('itemId');
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    if (claim.claimantId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized to submit answers for this claim.' });
    }
    if (claim.claimStatus !== 'pending') {
      return res.status(400).json({ error: `This claim is already ${claim.claimStatus.replace('_', ' ')}.` });
    }

    const { scoredQuestions, verificationScore, decision } = await evaluateClaimAnswers(
      claim.questions,
      answers,
      claim.itemId?.title || ''
    );
    claim.questions = scoredQuestions;
    claim.verificationScore = verificationScore;
    claim.claimStatus = decision;

    if (decision === 'approved') {
      claim.resolvedAt = new Date();
      claim.handoverPin = generateHandoverPin();
    } else if (decision === 'rejected') {
      claim.resolvedAt = new Date();
    }
    await claim.save();

    const pct = Math.round(verificationScore * 100);
    const itemTitle = claim.itemId?.title || 'item';

    if (decision === 'approved') {
      await Item.findByIdAndUpdate(claim.itemId._id, { status: 'claimed' });
      await createNotification({
        userId: claim.claimantId,
        notificationType: 'claim',
        title: `Claim Approved (${pct}%)`,
        message: `Ownership verified for "${itemTitle}"! Share Handover PIN ${claim.handoverPin} with the finder when you collect your item.`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
      await createNotification({
        userId: claim.finderId,
        notificationType: 'claim',
        title: `Verified Owner Found for "${itemTitle}"`,
        message: `A claimant passed AI verification (${pct}%). Coordinate meetup in Anonymous Chat and enter their 4-digit Handover PIN to close the case.`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
      await logUserActivity(req.user._id, `Claim approved (${pct}%) for "${itemTitle}"`);
    } else if (decision === 'under_review') {
      await createNotification({
        userId: claim.claimantId,
        notificationType: 'claim',
        title: `Claim Under Admin Review (${pct}%)`,
        message: `Your claim for "${itemTitle}" scored ${pct}% and is queued for manual admin review.`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
    } else {
      await createNotification({
        userId: claim.claimantId,
        notificationType: 'claim',
        title: `Claim Rejected (${pct}%)`,
        message: `Your answers for "${itemTitle}" did not meet the verification threshold (${pct}%).`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
    }

    res.json({
      message:
        decision === 'approved'
          ? `Ownership verified (${pct}%)! Your 4-digit Handover PIN is ${claim.handoverPin}.`
          : decision === 'under_review'
          ? `Borderline score (${pct}%). Routed to an administrator for manual review.`
          : `Verification failed (${pct}%). Answers did not match item details.`,
      claim: sanitizeClaim(claim, req.user._id),
    });
  } catch (err) {
    console.error('Verify claim error:', err);
    res.status(500).json({ error: 'Failed to evaluate claim.' });
  }
});

// POST /api/claims/:claimId/confirm-handover — Finder enters 4-digit Handover PIN to close case & earn Good-Samaritan badge
router.post('/:claimId/confirm-handover', async (req, res) => {
  try {
    const { pin } = req.body;
    const claim = await Claim.findById(req.params.claimId).populate('itemId');
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    if (claim.finderId.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only the finder can confirm the handover PIN.' });
    }
    if (claim.claimStatus !== 'approved') {
      return res.status(400).json({ error: 'Claim must be approved before confirming handover.' });
    }
    if (claim.handoverConfirmedAt) {
      return res.status(400).json({ error: 'Handover has already been confirmed.' });
    }
    if (String(pin || '').trim() !== String(claim.handoverPin)) {
      return res.status(400).json({ error: 'Incorrect Handover PIN. Please ask the owner for their 4-digit PIN.' });
    }

    claim.handoverConfirmedAt = new Date();
    await claim.save();

    await Item.findByIdAndUpdate(claim.itemId._id, { status: 'recovered' });

    // Award Good-Samaritan reputation & badge to the finder!
    const finder = await User.findById(claim.finderId);
    if (finder) {
      finder.itemsReturnedCount = (finder.itemsReturnedCount || 0) + 1;
      finder.reputationScore = (finder.reputationScore || 10) + 25;
      const badges = new Set(finder.badges || []);
      badges.add('Campus Helper');
      if (finder.itemsReturnedCount >= 3) badges.add('Top Samaritan');
      finder.badges = Array.from(badges);
      await finder.save();
    }

    const itemTitle = claim.itemId?.title || 'item';
    await createNotification({
      userId: claim.claimantId,
      notificationType: 'claim',
      title: `Item Recovered: ${itemTitle}`,
      message: `Handover confirmed via PIN! "${itemTitle}" is now officially marked as Recovered.`,
      relatedEntityId: claim._id,
      relatedEntityType: 'claim',
    });

    await logUserActivity(req.user._id, `Confirmed handover PIN & returned "${itemTitle}" (+25 Trust Score)`);

    res.json({
      message: `Handover confirmed! "${itemTitle}" is marked as Recovered and you earned +25 Trust Score.`,
      claim: sanitizeClaim(claim, req.user._id),
    });
  } catch (err) {
    console.error('Confirm handover error:', err);
    res.status(500).json({ error: 'Failed to confirm handover.' });
  }
});

// GET /api/claims/my
router.get('/my', async (req, res) => {
  try {
    const claims = await Claim.find({
      $or: [{ claimantId: req.user._id }, { finderId: req.user._id }],
    })
      .sort({ createdAt: -1 })
      .populate('itemId', 'title category location date type status images');

    res.json(claims.filter(c => c.itemId).map(c => sanitizeClaim(c, req.user._id)));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load claims.' });
  }
});

// GET /api/claims/item/:itemId/ranked — AI-ranked comparison of all users who answered verification questions for an item
router.get('/item/:itemId/ranked', async (req, res) => {
  try {
    const item = await Item.findById(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    if (item.user.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only the item reporter or admin can compare candidate answers.' });
    }

    const claims = await Claim.find({ itemId: item._id })
      .sort({ verificationScore: -1, createdAt: 1 })
      .populate('claimantId', 'name role reputationScore badges');

    const ranked = claims.map((c, idx) => {
      const sanitized = sanitizeClaim(c, req.user._id, true);
      const cid = String(c.claimantId?._id || c.claimantId);
      return {
        ...sanitized,
        rank: idx + 1,
        isBestMatch: idx === 0 && (c.verificationScore || 0) > 0,
        candidateLabel: `Verified Candidate #${cid.slice(-4).toUpperCase()}`,
        candidateRole: c.claimantId?.role || 'student',
        candidateTrustScore: c.claimantId?.reputationScore ?? 10,
        candidateBadges: c.claimantId?.badges || [],
      };
    });

    res.json({
      item: { _id: item._id, title: item.title, type: item.type, status: item.status },
      totalCandidates: ranked.length,
      candidates: ranked,
    });
  } catch (err) {
    console.error('Ranked claims error:', err);
    res.status(500).json({ error: 'Failed to load AI-ranked candidates.' });
  }
});

// POST /api/claims/:claimId/select-authentic — Reporter picks the best authentic candidate from AI rankings
router.post('/:claimId/select-authentic', async (req, res) => {
  try {
    const claim = await Claim.findById(req.params.claimId).populate('itemId');
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    if (claim.finderId.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only the item reporter can select the authentic match.' });
    }

    claim.claimStatus = 'approved';
    claim.resolvedAt = new Date();
    if (!claim.handoverPin) claim.handoverPin = generateHandoverPin();
    await claim.save();

    await Item.findByIdAndUpdate(claim.itemId._id, { status: 'claimed' });

    // Reject competing claims on the same item
    const competing = await Claim.find({
      itemId: claim.itemId._id,
      _id: { $ne: claim._id },
      claimStatus: { $in: ['pending', 'under_review'] },
    });
    for (const other of competing) {
      other.claimStatus = 'rejected';
      other.resolvedAt = new Date();
      other.adminNotes = 'Another candidate achieved a higher AI authenticity match.';
      await other.save();
      await createNotification({
        userId: other.claimantId,
        notificationType: 'claim',
        title: `Claim Closed: ${claim.itemId.title}`,
        message: `Another candidate was verified as the authentic match for "${claim.itemId.title}".`,
        relatedEntityId: other._id,
        relatedEntityType: 'claim',
      });
    }

    await createNotification({
      userId: claim.claimantId,
      notificationType: 'claim',
      title: `Selected as Authentic Match!`,
      message: `You were selected as the authentic match for "${claim.itemId.title}"! Handover PIN: ${claim.handoverPin}. Open Anonymous Chat to arrange meetup.`,
      relatedEntityId: claim._id,
      relatedEntityType: 'claim',
    });

    await logUserActivity(req.user._id, `Selected best authentic match for "${claim.itemId.title}"`);
    res.json({
      message: 'Selected as authentic match! Anonymous Chat is unlocked and a 4-digit Handover PIN was sent to them.',
      claim: sanitizeClaim(claim, req.user._id, true),
    });
  } catch (err) {
    console.error('Select authentic error:', err);
    res.status(500).json({ error: 'Failed to select authentic candidate.' });
  }
});

// PUT /api/claims/:claimId/admin-review
router.put('/:claimId/admin-review', authorize('admin'), async (req, res) => {
  try {
    const { decision, adminNotes } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be approved or rejected.' });
    }

    const claim = await Claim.findById(req.params.claimId).populate('itemId');
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    claim.claimStatus = decision;
    claim.adminNotes = adminNotes || '';
    claim.resolvedAt = new Date();
    if (decision === 'approved' && !claim.handoverPin) {
      claim.handoverPin = generateHandoverPin();
    }
    await claim.save();

    const itemTitle = claim.itemId?.title || 'item';
    await logAdminAudit(req.user, `Claim ${decision}`, 'claim', claim._id, `Item: ${itemTitle}`);

    if (decision === 'approved') {
      await Item.findByIdAndUpdate(claim.itemId._id, { status: 'claimed' });
      await createNotification({
        userId: claim.claimantId,
        notificationType: 'claim',
        title: 'Claim Approved by Admin',
        message: `Admin approved your claim for "${itemTitle}". Handover PIN: ${claim.handoverPin}.`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
      await createNotification({
        userId: claim.finderId,
        notificationType: 'claim',
        title: 'Claim Approved by Admin',
        message: `Admin verified the owner of "${itemTitle}". Coordinate handover via Anonymous Chat.`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
    } else {
      await createNotification({
        userId: claim.claimantId,
        notificationType: 'claim',
        title: 'Claim Rejected by Admin',
        message: `Your claim for "${itemTitle}" was rejected.${adminNotes ? ` Note: ${adminNotes}` : ''}`,
        relatedEntityId: claim._id,
        relatedEntityType: 'claim',
      });
    }

    res.json({ message: `Claim ${decision} successfully.`, claim });
  } catch (err) {
    res.status(500).json({ error: 'Failed to review claim.' });
  }
});

module.exports = router;
