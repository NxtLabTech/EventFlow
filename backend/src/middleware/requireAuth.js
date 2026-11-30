const jwt = require('jsonwebtoken');
const Organizer = require('../models/Organizer');
const HttpError = require('../utils/HttpError');
const { getJwtSecret, JWT_ALGORITHM } = require('../config/auth');

// Protects organizer-only routes. Expects `Authorization: Bearer <token>` from POST /api/auth/login.
// On success sets req.organizer; otherwise responds 401 through the error handler.
async function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Authentication required');
  }

  let payload;
  try {
    // Pin the algorithm so a token signed with "none" or another algorithm is rejected
    payload = jwt.verify(token, getJwtSecret(), { algorithms: [JWT_ALGORITHM] });
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    throw new HttpError(401, message);
  }

  // Look the organizer up so a deleted account loses access straight away
  const organizer = await Organizer.findById(payload.sub);
  if (!organizer) throw new HttpError(401, 'Invalid token');

  req.organizer = organizer.toJSON();
  next();
}

module.exports = requireAuth;
