const express = require('express');
const { getUniversities, verifyDomain } = require('../controllers/universityController');
const router = express.Router();

router.get('/', getUniversities);
router.post('/verify', verifyDomain);        // FIX: was /verify-domain
router.post('/verify-domain', verifyDomain); // keep old one too for compatibility

module.exports = router;