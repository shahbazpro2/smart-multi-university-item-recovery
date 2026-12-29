const mongoose = require('mongoose');

const matchResultSchema = new mongoose.Schema({
  lostItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  foundItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  similarityScore: { type: Number, required: true, min: 0, max: 1 },
  visualScore: { type: Number, default: 0 },
  textScore: { type: Number, default: 0 },
  categoryScore: { type: Number, default: 0 },
  locationScore: { type: Number, default: 0 },
  matchType: { type: String, enum: ['visual', 'hybrid', 'text'], default: 'hybrid' },
  matchStatus: { type: String, enum: ['pending', 'accepted', 'dismissed'], default: 'pending' }
}, { timestamps: true });

matchResultSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true });

module.exports = mongoose.model('MatchResult', matchResultSchema);
