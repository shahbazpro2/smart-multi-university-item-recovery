const mongoose = require('mongoose');

const qrCodeSchema = new mongoose.Schema({
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  codeString: { type: String, required: true, unique: true },
  imageUrl: { type: String, required: true },
  scanCount: { type: Number, default: 0 },
  lastScannedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('QRCode', qrCodeSchema);
