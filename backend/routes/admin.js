const express = require('express');
const {
  getDashboardStats,
  listUsers,
  toggleUserStatus,
  updateUserRole,
  resetUserPassword,
  deleteItem,
  addUniversity,
  toggleUniversity,
  exportCsv,
  getAiSettings,
  updateAiSettings,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(protect);
router.use(authorize('admin', 'superadmin'));

router.get('/dashboard', getDashboardStats);
router.get('/users', listUsers);
router.put('/users/:id/status', toggleUserStatus);
router.put('/users/:id/role', updateUserRole);
router.post('/reset-password', resetUserPassword);
router.delete('/items/:id', deleteItem);
router.post('/universities', addUniversity);
router.put('/universities/:id/toggle', toggleUniversity);
router.get('/export-csv', exportCsv);
router.get('/ai-settings', getAiSettings);
router.put('/ai-settings', updateAiSettings);

module.exports = router;
