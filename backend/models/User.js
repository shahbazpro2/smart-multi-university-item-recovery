const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, default: null },
  googleId: { type: String, default: null },
  universityId: { type: mongoose.Schema.Types.ObjectId, ref: 'University', default: null },
  accountType: { type: String, enum: ['university', 'public'], default: 'university' },
  role: { type: String, enum: ['student', 'staff', 'admin', 'superadmin'], default: 'student' },
  profileImage: { type: String, default: '' },
  phoneNumber: { type: String, default: '' },
  isVerified: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  failedLoginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date, default: null },
  usedResetTokens: [{ type: String }],
  // Good-Samaritan Trust & Reputation
  reputationScore: { type: Number, default: 10 },
  itemsReturnedCount: { type: Number, default: 0 },
  badges: [{ type: String }],
  preferences: {
    notificationsEnabled: { type: Boolean, default: true },
    darkMode: { type: Boolean, default: true }
  },
  activityHistory: [{
    action: { type: String },
    date: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
