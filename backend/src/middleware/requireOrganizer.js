const { createHash, timingSafeEqual } = require('node:crypto');
const HttpError = require('../utils/HttpError');

function requireOrganizer(req, res, next) {
  const expectedToken = process.env.ORGANIZER_API_TOKEN;
  if (!expectedToken) {
    return next(new HttpError(503, 'Organizer authentication is not configured'));
  }

  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  const suppliedToken = match && match[1];
  if (!suppliedToken) {
    res.set('WWW-Authenticate', 'Bearer');
    return next(new HttpError(401, 'Organizer authentication required'));
  }

  const expectedDigest = createHash('sha256').update(expectedToken).digest();
  const suppliedDigest = createHash('sha256').update(suppliedToken).digest();
  if (!timingSafeEqual(expectedDigest, suppliedDigest)) {
    res.set('WWW-Authenticate', 'Bearer');
    return next(new HttpError(401, 'Organizer authentication required'));
  }

  next();
}

module.exports = requireOrganizer;
