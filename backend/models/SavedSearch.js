const mongoose = require('mongoose');

const savedSearchSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  universityId: { type: mongoose.Schema.Types.ObjectId, ref: 'University', default: null },
  keyword: { type: String, required: true },
  category: { type: String, default: 'All' },
  type: { type: String, enum: ['', 'lost', 'found'], default: 'found' },
  location: { type: String, default: '' },
  crossUniversity: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('SavedSearch', savedSearchSchema);
