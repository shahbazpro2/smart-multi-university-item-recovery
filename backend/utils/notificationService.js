const Notification = require('../models/Notification');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { emitToUser } = require('./socketService');

async function createNotification({
  userId,
  notificationType,
  title,
  message,
  relatedEntityId = null,
  relatedEntityType = null,
}) {
  try {
    if (!userId) return null;

    const user = await User.findById(userId).select('preferences');
    if (user && user.preferences && user.preferences.notificationsEnabled === false) {
      return null;
    }

    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
    const existing = await Notification.findOne({
      userId,
      notificationType,
      title,
      relatedEntityId: relatedEntityId ? String(relatedEntityId) : null,
      isRead: false,
      createdAt: { $gte: twoMinutesAgo },
    });
    if (existing) return existing;

    const created = await Notification.create({
      userId,
      notificationType,
      title,
      message,
      relatedEntityId: relatedEntityId ? String(relatedEntityId) : null,
      relatedEntityType,
    });

    // Real-time push over Socket.io
    emitToUser(userId, 'notification:new', created);
    return created;
  } catch (err) {
    console.error('Notification creation error:', err.message);
    return null;
  }
}

async function logUserActivity(userId, action) {
  try {
    if (!userId || !action) return;
    await User.findByIdAndUpdate(userId, {
      $push: {
        activityHistory: {
          $each: [{ action, date: new Date() }],
          $position: 0,
          $slice: 30,
        },
      },
    });
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
}

async function logAdminAudit(adminUser, action, targetType = 'system', targetId = '', details = '') {
  try {
    if (!adminUser) return;
    await AuditLog.create({
      adminId: adminUser._id,
      adminEmail: adminUser.email,
      action,
      targetType,
      targetId: String(targetId || ''),
      details,
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { createNotification, logUserActivity, logAdminAudit };
