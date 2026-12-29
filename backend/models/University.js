const mongoose = require('mongoose');

const universitySchema = new mongoose.Schema({
  name: { type: String, required: true },
  domain: { type: String, required: true, unique: true },
  city: String,
  isActive: { type: Boolean, default: true }
});

module.exports = mongoose.model('University', universitySchema);