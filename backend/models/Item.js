const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  // Hidden from public listings on found items; used by AI Claim Verification so claimants cannot cheat
  privateDetails: { type: String, default: '' },
  // Reporter-defined multiple verification questions & hidden expected answers
  customQuestions: [{
    question: { type: String, required: true },
    expectedAnswer: { type: String, required: true },
  }],
  category: { type: String, required: true },
  location: { type: String, required: true },
  city: { type: String, default: 'Islamabad' },
  area: { type: String, default: '' },
  color: { type: String, default: '' },
  brand: { type: String, default: '' },
  showPhoneToPublic: { type: Boolean, default: false },
  contactPhone: { type: String, default: '' },
  coords: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },
  date: { type: Date, required: true },
  type: { type: String, enum: ['lost', 'found', 'registered'], required: true },
  status: {
    type: String,
    enum: ['active', 'matched', 'claimed', 'recovered', 'resolved'],
    default: 'active'
  },
  urgent: { type: Boolean, default: false },
  images: [{ type: String }], // Up to 4 base64 images or URLs
  imagePending: { type: Boolean, default: false },
  featureVector: [{ type: Number }],
  textTokens: [{ type: String }],
  qrCodeId: { type: String, default: null },
  flagged: { type: Boolean, default: false },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  universityId: { type: mongoose.Schema.Types.ObjectId, ref: 'University', default: null }
}, { timestamps: true });

itemSchema.index({ title: 'text', description: 'text', category: 'text', location: 'text' });

module.exports = mongoose.model('Item', itemSchema);
