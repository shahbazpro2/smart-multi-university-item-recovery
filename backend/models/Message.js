const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversationId: { type: String, required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
  claimId: { type: mongoose.Schema.Types.ObjectId, ref: 'Claim', default: null },
  content: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  isRead: { type: Boolean, default: false },
  flagged: { type: Boolean, default: false },
  flagReason: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Message', messageSchema);
