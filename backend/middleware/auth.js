const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Verify JWT and attach user to request
exports.protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.headers['x-auth-token']) {
    token = req.headers['x-auth-token'];
  }
  if (!token) {
    return res.status(401).json({ error: 'Not authorized, no token' });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password').populate('universityId');
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    if (user.isActive === false) {
      return res.status(403).json({
        error: 'Your account has been suspended. Please contact the administrator.',
      });
    }
    req.user = user; // attach user to request
    next();
  } catch (err) {
    console.error(err);
    return res.status(401).json({ error: 'Token verification failed' });
  }
};

// Helper: true for both admin and superadmin
exports.isAdminRole = (role) => role === 'admin' || role === 'superadmin';

// Role based access control – pass allowed roles as array (superadmin always allowed)
exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(500).json({ error: 'User not attached to request' });
    }
    if (req.user.role === 'superadmin') {
      return next();
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'User role not authorized' });
    }
    next();
  };
};
