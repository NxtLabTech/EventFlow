const express = require('express');
const auth = require('../controllers/authController');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.post('/login', auth.login);
router.get('/me', requireAuth, auth.me);

module.exports = router;
