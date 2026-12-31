const express = require('express');
const Message = require('../models/Message');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const { protect } = require('../middleware/auth');
const { createNotification } = require('../utils/notificationService');
const { emitToConversation, emitToUser } = require('../utils/socketService');

const router = express.Router();
router.use(protect);

function makeConversationId(userA, userB, itemId) {
  const pair = [String(userA), String(userB)].sort().join('_');
  return `${itemId || 'general'}_${pair}`;
}

// GET /api/messages/conversations
router.get('/conversations', async (req, res) => {
  try {
    const uid = req.user._id;
    const messages = await Message.find({
      $or: [{ senderId: uid }, { receiverId: uid }],
    })
      .sort({ createdAt: -1 })
      .populate('itemId', 'title type status category images')
      .lean();

    const threadMap = new Map();
    for (const msg of messages) {
      const cid = msg.conversationId;
      const isMine = msg.senderId.toString() === uid.toString();
      const otherUserId = isMine ? msg.receiverId.toString() : msg.senderId.toString();

      if (!threadMap.has(cid)) {
        const item = msg.itemId;
        const otherRoleLabel = item
          ? item.type === 'found' ? 'Verified Finder / Claimant' : 'Verified Owner / Finder'
          : 'Verified Campus Member';

        threadMap.set(cid, {
          conversationId: cid,
          otherUserId,
          anonymousLabel: `${otherRoleLabel} #${otherUserId.slice(-4).toUpperCase()}`,
          item: item || null,
          lastMessage: msg.content || (msg.imageUrl ? '📷 Sent a photo' : ''),
          lastMessageAt: msg.createdAt,
          unreadCount: !isMine && !msg.isRead ? 1 : 0,
        });
      } else if (!isMine && !msg.isRead) {
        threadMap.get(cid).unreadCount += 1;
      }
    }

    res.json(Array.from(threadMap.values()));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

// GET /api/messages/thread/:conversationId
router.get('/thread/:conversationId', async (req, res) => {
  try {
    const uid = req.user._id.toString();
    const { conversationId } = req.params;

    const messages = await Message.find({ conversationId }).sort({ createdAt: 1 }).lean();

    if (messages.length > 0) {
      const participates = messages.some(
        m => m.senderId.toString() === uid || m.receiverId.toString() === uid
      );
      if (!participates && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
        return res.status(403).json({ error: 'Not authorized to view this conversation.' });
      }
    }

    await Message.updateMany(
      { conversationId, receiverId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    const masked = messages.map(m => {
      const isMe = m.senderId.toString() === uid;
      return {
        _id: m._id,
        conversationId: m.conversationId,
        isMe,
        senderLabel: isMe ? 'You' : `Verified Member #${m.senderId.toString().slice(-4).toUpperCase()}`,
        content: m.content,
        imageUrl: m.imageUrl || '',
        isRead: m.isRead,
        flagged: m.flagged,
        createdAt: m.createdAt,
      };
    });

    res.json(masked);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

// POST /api/messages/send — Supports text + optional photo + real-time Socket.io delivery
router.post('/send', async (req, res) => {
  try {
    const { receiverId, itemId, claimId, content, imageUrl } = req.body;
    const trimmed = String(content || '').trim();
    const img = String(imageUrl || '').trim();

    if (!trimmed && !img) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    let targetReceiverId = receiverId;
    if (itemId) {
      const item = await Item.findById(itemId);
      if (item) {
        if (!targetReceiverId) targetReceiverId = item.user;

        // Enforce ownership verification before allowing chat when item has custom ownership questions
        const isItemReporter = String(item.user) === String(req.user._id);
        const hasQuestions = Array.isArray(item.customQuestions) && item.customQuestions.length > 0;
        if (hasQuestions && !isItemReporter && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
          const approvedClaim = await Claim.findOne({
            itemId: item._id,
            claimantId: req.user._id,
            claimStatus: 'approved',
          });
          if (!approvedClaim) {
            return res.status(403).json({
              error: 'Chat is locked until you answer and pass the item ownership verification questions.',
            });
          }
        }
      }
    }

    if (!targetReceiverId) return res.status(400).json({ error: 'Recipient is required.' });
    if (String(targetReceiverId) === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot message yourself.' });
    }

    const conversationId =
      req.body.conversationId || makeConversationId(req.user._id, targetReceiverId, itemId);

    const msg = await Message.create({
      conversationId,
      senderId: req.user._id,
      receiverId: targetReceiverId,
      itemId: itemId || null,
      claimId: claimId || null,
      content: trimmed,
      imageUrl: img,
    });

    const senderPayload = {
      _id: msg._id,
      conversationId: msg.conversationId,
      isMe: true,
      senderLabel: 'You',
      content: msg.content,
      imageUrl: msg.imageUrl,
      isRead: msg.isRead,
      flagged: msg.flagged,
      createdAt: msg.createdAt,
    };

    const receiverPayload = {
      ...senderPayload,
      isMe: false,
      senderLabel: `Verified Member #${req.user._id.toString().slice(-4).toUpperCase()}`,
    };

    // Real-time push to receiver via Socket.io
    emitToUser(targetReceiverId, 'message:new', receiverPayload);
    emitToConversation(conversationId, 'message:new', receiverPayload);

    await createNotification({
      userId: targetReceiverId,
      notificationType: 'message',
      title: 'New Anonymous Message',
      message: trimmed
        ? `New message: "${trimmed.slice(0, 60)}${trimmed.length > 60 ? '...' : ''}"`
        : 'You received a verification photo in Anonymous Chat.',
      relatedEntityId: conversationId,
      relatedEntityType: 'message',
    });

    res.status(201).json(senderPayload);
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

// POST /api/messages/:id/report
router.post('/:id/report', async (req, res) => {
  try {
    const { reason } = req.body;
    const msg = await Message.findByIdAndUpdate(
      req.params.id,
      { flagged: true, flagReason: reason || 'Reported by user as inappropriate' },
      { new: true }
    );
    if (!msg) return res.status(404).json({ error: 'Message not found.' });
    res.json({ message: 'Message has been flagged for administrator review.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to report message.' });
  }
});

module.exports = router;
