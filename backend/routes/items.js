const express = require('express');
const {
  createItem,
  getItems,
  visualSearch,
  getItemById,
  updateItem,
  deleteItem,
} = require('../controllers/itemController');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.post('/', createItem);
router.post('/visual-search', visualSearch);
router.get('/', getItems);
router.get('/:id', getItemById);
router.put('/:id', updateItem);
router.delete('/:id', deleteItem);

module.exports = router;
