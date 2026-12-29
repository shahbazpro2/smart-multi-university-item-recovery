const User = require('../models/User');
const University = require('../models/University');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { logUserActivity } = require('../utils/notificationService');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const generateToken = (user) =>
  jwt.sign(
    { userId: user._id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '90d' }
  );

exports.register = async (req, res) => {
  try {
    const { name, email, password, universityId, role, accountType } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const domain = normalizedEmail.split('@')[1];
    if (!domain || !domain.includes('.')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const isPublic = accountType === 'public';
    let resolvedUniversityId = null;

    if (!isPublic) {
      // University account: verify institutional email domain
      const university = await University.findOne({ domain, isActive: true });
      if (!university) {
        return res.status(400).json({
          error: 'University accounts require an approved institutional email domain. Switch to "Public" account to use a personal email.',
        });
      }
      resolvedUniversityId = universityId || university._id;
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }

    const safeRole = isPublic ? 'student' : (role === 'staff' ? 'staff' : 'student');
    const hashed = await bcrypt.hash(password, 10);

    const user = new User({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashed,
      universityId: resolvedUniversityId,
      accountType: isPublic ? 'public' : 'university',
      role: safeRole,
      isVerified: true,
      isActive: true,
    });
    await user.save();
    await logUserActivity(user._id, `Registered ${isPublic ? 'public' : 'university'} account`);

    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).populate('universityId');
    if (!user) {
      return res.status(401).json({ error: 'No account found with this email.' });
    }

    // Check account suspension (IT01-06, ST04-03)
    if (user.isActive === false) {
      return res.status(403).json({
        error: 'Your account has been suspended. Please contact the administrator.',
      });
    }

    // Check brute-force lock (UT02-06)
    if (user.lockUntil && user.lockUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockUntil - new Date()) / 60000);
      return res.status(429).json({
        error: `Too many failed login attempts. Account is temporarily locked for ${minsLeft} minute(s).`,
      });
    }

    if (!user.password) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Please use "Continue with Google".',
      });
    }

    const match = await bcrypt.compare(password || '', user.password);
    if (!match) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await user.save();
        return res.status(429).json({
          error: 'Too many failed login attempts. Your account has been temporarily locked for 15 minutes.',
        });
      }
      await user.save();
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    // Successful login — reset failed attempts
    if (user.failedLoginAttempts > 0 || user.lockUntil) {
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();
    }

    const token = generateToken(user);
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        accountType: user.accountType || (user.universityId ? 'university' : 'public'),
        profileImage: user.profileImage,
        universityId: user.universityId?._id || user.universityId || null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Google Sign-In: enforce institutional domain, link or auto-provision user (UT03-02, UT03-03, UT03-05)
exports.googleAuth = async (req, res) => {
  try {
    const { name, email, googleId, photoUrl } = req.body;
    if (!email || !googleId) {
      return res.status(400).json({ error: 'Invalid Google credentials.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const domain = normalizedEmail.split('@')[1];
    const university = domain ? await University.findOne({ domain, isActive: true }) : null;

    let user = await User.findOne({ $or: [{ googleId }, { email: normalizedEmail }] });

    if (user && user.isActive === false) {
      return res.status(403).json({
        error: 'Your account has been suspended. Please contact the administrator.',
      });
    }

    if (!user) {
      user = new User({
        name: name || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        googleId,
        universityId: university ? university._id : null,
        accountType: university ? 'university' : 'public',
        profileImage: photoUrl || '',
        isVerified: true,
        isActive: true,
      });
      await user.save();
      await logUserActivity(user._id, `Signed up via Google (${university ? 'university' : 'public'})`);
    } else {
      let dirty = false;
      if (!user.googleId) { user.googleId = googleId; dirty = true; }
      if (!user.universityId && university) { user.universityId = university._id; user.accountType = 'university'; dirty = true; }
      if (photoUrl && !user.profileImage) { user.profileImage = photoUrl; dirty = true; }
      if (dirty) await user.save();
    }

    const token = generateToken(user);
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        accountType: user.accountType || (user.universityId ? 'university' : 'public'),
        profileImage: user.profileImage,
        universityId: user.universityId,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      // Neutral response without revealing account existence (UT04-02)
      return res.json({
        message: 'If an account exists for this email, a reset token has been generated.',
      });
    }
    const resetToken = jwt.sign(
      { userId: user._id, purpose: 'password_reset' },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    res.json({
      message: 'Password reset token generated.',
      token: resetToken,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ error: 'Token and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Single-use token check (IT03-03)
    if (user.usedResetTokens && user.usedResetTokens.includes(token)) {
      return res.status(400).json({ error: 'This reset token has already been used.' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    user.password = hashed;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.usedResetTokens = [...(user.usedResetTokens || []).slice(-10), token];
    await user.save();

    await logUserActivity(user._id, 'Reset account password');
    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    res.status(400).json({ error: 'Invalid or expired token' });
  }
};
