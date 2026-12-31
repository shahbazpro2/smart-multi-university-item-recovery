const User = require('../models/User');
const Item = require('../models/Item');
const University = require('../models/University');
const MatchResult = require('../models/MatchResult');
const Claim = require('../models/Claim');
const Message = require('../models/Message');
const AuditLog = require('../models/AuditLog');
const SystemSetting = require('../models/SystemSetting');
const bcrypt = require('bcryptjs');
const { logAdminAudit } = require('../utils/notificationService');
const { getEffectiveAiConfig, invalidateAiConfigCache } = require('../utils/geminiService');

function getAdminScope(user) {
  if (user.role === 'superadmin') return {};
  if (user.universityId) {
    return { universityId: user.universityId._id || user.universityId };
  }
  return {};
}

exports.getDashboardStats = async (req, res) => {
  try {
    const scope = getAdminScope(req.user);

    const [
      totalUsers,
      suspendedUsers,
      totalItems,
      lostItems,
      foundItems,
      recoveredItems,
      totalMatches,
      pendingClaims,
      approvedClaims,
      flaggedMessages,
      categoryBreakdown,
      universities,
    ] = await Promise.all([
      User.countDocuments(scope),
      User.countDocuments({ ...scope, isActive: false }),
      Item.countDocuments({ ...scope, type: { $ne: 'registered' } }),
      Item.countDocuments({ ...scope, type: 'lost' }),
      Item.countDocuments({ ...scope, type: 'found' }),
      Item.countDocuments({ ...scope, status: { $in: ['recovered', 'resolved'] } }),
      MatchResult.countDocuments({}),
      Claim.countDocuments({ claimStatus: { $in: ['pending', 'under_review'] } }),
      Claim.countDocuments({ claimStatus: 'approved' }),
      Message.countDocuments({ flagged: true }),
      Item.aggregate([
        { $match: { ...scope, type: { $ne: 'registered' } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      University.find({}).sort({ name: 1 }),
    ]);

    const recentUsers = await User.find(scope)
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('universityId', 'name')
      .select('name email role isActive universityId reputationScore itemsReturnedCount createdAt');

    const recentItems = await Item.find({ ...scope, type: { $ne: 'registered' } })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('user', 'name email')
      .select('title type status category location urgent createdAt');

    const claimsQueue = await Claim.find({
      claimStatus: { $in: ['under_review', 'pending'] },
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('itemId', 'title category location')
      .populate('claimantId', 'name email');

    const flaggedList = await Message.find({ flagged: true })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('senderId', 'name email')
      .select('content flagReason conversationId createdAt');

    const auditLogs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(25);

    const notices = [];
    if (pendingClaims > 0) notices.push({ id: 'claims', text: `${pendingClaims} ownership claim(s) awaiting review.`, type: 'warning' });
    if (flaggedMessages > 0) notices.push({ id: 'flagged', text: `${flaggedMessages} flagged message(s) require moderation.`, type: 'warning' });
    if (suspendedUsers > 0) notices.push({ id: 'suspended', text: `${suspendedUsers} account(s) currently suspended.`, type: 'info' });
    notices.push({ id: 'health', text: `AI Engine active • ${totalMatches} match(es) detected across ${universities.length} universities.`, type: 'info' });

    const recoveryRate = totalItems > 0 ? Math.round((recoveredItems / totalItems) * 100) : 0;

    res.json({
      stats: {
        totalUsers, suspendedUsers, totalItems, lostItems, foundItems,
        recoveredItems, recoveryRate, totalMatches, pendingClaims, approvedClaims, flaggedMessages,
      },
      categoryBreakdown,
      universities,
      recentUsers,
      recentItems,
      claimsQueue,
      flaggedMessages: flaggedList,
      auditLogs,
      systemNotices: notices,
    });
  } catch (err) {
    console.error('Admin Dashboard Error:', err);
    res.status(500).json({ error: 'Failed to load admin dashboard data' });
  }
};

exports.listUsers = async (req, res) => {
  try {
    const { search, universityId, status, role } = req.query;
    const filter = getAdminScope(req.user);

    if (universityId && universityId !== 'all') filter.universityId = universityId;
    if (role && role !== 'all') filter.role = role;
    if (status === 'active') filter.isActive = { $ne: false };
    if (status === 'suspended') filter.isActive = false;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .populate('universityId', 'name domain')
      .select('name email role isActive universityId reputationScore itemsReturnedCount createdAt');

    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load users.' });
  }
};

exports.toggleUserStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot suspend your own admin account.' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { isActive: Boolean(isActive) }, { new: true }).select('name email role isActive');
    if (!user) return res.status(404).json({ error: 'User not found.' });

    await logAdminAudit(req.user, user.isActive ? 'Reactivated User' : 'Suspended User', 'user', user._id, user.email);
    res.json({ message: `User ${user.email} has been ${user.isActive ? 'reactivated' : 'suspended'}.`, user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user status.' });
  }
};

exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    if (!['student', 'staff', 'admin', 'superadmin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('name email role isActive');
    if (!user) return res.status(404).json({ error: 'User not found.' });

    await logAdminAudit(req.user, `Changed Role to ${role}`, 'user', user._id, user.email);
    res.json({ message: `Role for ${user.email} updated to ${role}.`, user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update role.' });
  }
};

exports.resetUserPassword = async (req, res) => {
  try {
    const { userId, newPassword } = req.body;
    if (!userId || !newPassword) return res.status(400).json({ error: 'User ID and new password are required.' });
    const hashed = await bcrypt.hash(newPassword, 10);
    const user = await User.findByIdAndUpdate(userId, { password: hashed, failedLoginAttempts: 0, lockUntil: null }, { new: true });
    if (!user) return res.status(404).json({ error: 'User not found.' });

    await logAdminAudit(req.user, 'Reset User Password', 'user', user._id, user.email);
    res.json({ message: `Password for ${user.email} has been reset successfully.` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset user password.' });
  }
};

exports.deleteItem = async (req, res) => {
  try {
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found.' });
    await logAdminAudit(req.user, 'Deleted Item Report', 'item', item._id, item.title);
    res.json({ message: `Item "${item.title}" removed.` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete item.' });
  }
};

// University Management CRUD
exports.addUniversity = async (req, res) => {
  try {
    const { name, domain, city } = req.body;
    if (!name || !domain || !city) return res.status(400).json({ error: 'Name, domain, and city are required.' });
    const cleanDomain = String(domain).trim().toLowerCase().replace(/^@/, '');
    const exists = await University.findOne({ domain: cleanDomain });
    if (exists) return res.status(400).json({ error: 'A university with this domain already exists.' });

    const uni = await University.create({ name: String(name).trim(), domain: cleanDomain, city: String(city).trim(), isActive: true });
    await logAdminAudit(req.user, 'Added University', 'university', uni._id, `${uni.name} (@${uni.domain})`);
    res.status(201).json({ message: `Added ${uni.name}`, university: uni });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add university.' });
  }
};

exports.toggleUniversity = async (req, res) => {
  try {
    const uni = await University.findById(req.params.id);
    if (!uni) return res.status(404).json({ error: 'University not found.' });
    uni.isActive = !uni.isActive;
    await uni.save();
    await logAdminAudit(req.user, uni.isActive ? 'Activated University' : 'Deactivated University', 'university', uni._id, uni.name);
    res.json({ message: `${uni.name} is now ${uni.isActive ? 'active' : 'inactive'}.`, university: uni });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update university.' });
  }
};

// Export CSV Report
exports.exportCsv = async (req, res) => {
  try {
    const scope = getAdminScope(req.user);
    const items = await Item.find({ ...scope, type: { $ne: 'registered' } })
      .sort({ createdAt: -1 })
      .populate('universityId', 'name')
      .populate('user', 'email')
      .lean();

    const escape = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
    const header = 'ID,Title,Type,Category,Location,Status,Urgent,University,Reporter,Date\n';
    const rows = items.map(i => [
      i._id, i.title, i.type, i.category, i.location, i.status,
      i.urgent ? 'Yes' : 'No', i.universityId?.name || '', i.user?.email || '',
      new Date(i.date).toISOString().split('T')[0],
    ].map(escape).join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="smuirs-items-report.csv"');
    res.send(header + rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
};

function maskSecret(key) {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length < 8) return `${clean.slice(0, 2)}••••`;
  return `${clean.slice(0, 6)}••••••••${clean.slice(-4)}`;
}

exports.getAiSettings = async (req, res) => {
  try {
    invalidateAiConfigCache();
    const cfg = await getEffectiveAiConfig();
    res.json({
      enableGeminiAi: Boolean(cfg.enableGeminiAi),
      hasApiKey: Boolean(cfg.geminiApiKey && cfg.geminiApiKey.trim().length > 0),
      maskedApiKey: maskSecret(cfg.geminiApiKey),
      geminiModel: cfg.geminiModel || 'gemini-helium',
      source: cfg.source || 'env',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load AI settings.' });
  }
};

exports.updateAiSettings = async (req, res) => {
  try {
    const { enableGeminiAi, geminiApiKey, geminiModel, clearApiKey } = req.body;
    const existing = await SystemSetting.findOne({ key: 'ai_config' });

    const update = {
      key: 'ai_config',
      enableGeminiAi: Boolean(enableGeminiAi),
      geminiModel: String(geminiModel || existing?.geminiModel || 'gemini-helium').trim() || 'gemini-helium',
      updatedBy: req.user.email,
    };

    if (clearApiKey === true) {
      update.geminiApiKey = '';
    } else if (typeof geminiApiKey === 'string' && geminiApiKey.trim().length > 0) {
      update.geminiApiKey = geminiApiKey.trim();
    } else if (existing?.geminiApiKey) {
      update.geminiApiKey = existing.geminiApiKey;
    }

    await SystemSetting.findOneAndUpdate({ key: 'ai_config' }, update, { upsert: true, new: true });
    invalidateAiConfigCache();
    const cfg = await getEffectiveAiConfig();

    await logAdminAudit(
      req.user,
      cfg.enableGeminiAi ? 'Enabled Gemini AI' : 'Disabled Gemini AI',
      'settings',
      null,
      `model=${cfg.geminiModel}`
    );

    res.json({
      message: `AI settings saved. Gemini AI is now ${cfg.enableGeminiAi ? 'ENABLED' : 'DISABLED'}.`,
      settings: {
        enableGeminiAi: Boolean(cfg.enableGeminiAi),
        hasApiKey: Boolean(cfg.geminiApiKey && cfg.geminiApiKey.trim().length > 0),
        maskedApiKey: maskSecret(cfg.geminiApiKey),
        geminiModel: cfg.geminiModel,
        source: 'database',
      },
    });
  } catch (err) {
    console.error('Update AI settings error:', err);
    res.status(500).json({ error: 'Failed to update AI settings.' });
  }
};
