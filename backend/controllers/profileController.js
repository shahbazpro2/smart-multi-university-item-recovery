const User = require('../models/User');

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    // Strictly whitelist editable fields to prevent role/status privilege escalation
    const allowed = ['name', 'profileImage', 'phoneNumber', 'preferences', 'universityId'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
};
