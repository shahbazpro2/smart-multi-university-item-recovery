const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    enableGeminiAi: { type: Boolean, default: false },
    geminiApiKey: { type: String, default: '' },
    geminiModel: { type: String, default: 'gemini-helium' },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
