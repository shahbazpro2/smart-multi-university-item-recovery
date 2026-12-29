const mongoose = require('mongoose');

const claimQuestionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  question: { type: String, required: true },
  hint: { type: String, default: '' },
  expectedKeywords: [{ type: String }],
  expectedAnswerText: { type: String, default: '' },
  answer: { type: String, default: '' },
  score: { type: Number, default: 0 }
}, { _id: false });

const claimSchema = new mongoose.Schema({
  claimantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  finderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  questions: [claimQuestionSchema],
  claimStatus: {
    type: String,
    enum: ['pending', 'under_review', 'approved', 'rejected'],
    default: 'pending'
  },
  verificationScore: { type: Number, default: null },
  handoverPin: { type: String, default: null },
  handoverConfirmedAt: { type: Date, default: null },
  adminNotes: { type: String, default: '' },
  resolvedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Claim', claimSchema);
