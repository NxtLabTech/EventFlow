const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Organizer = require('../models/Organizer');
const HttpError = require('../utils/HttpError');
const { validateLoginInput } = require('../services/validation');
const { getJwtSecret, getJwtExpiresIn, BCRYPT_ROUNDS, JWT_ALGORITHM } = require('../config/auth');

// Compared against when the email is unknown, so a login for a missing account takes
// about as long as one with a wrong password (no account enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

function signToken(organizer) {
  return jwt.sign({ sub: organizer.id, email: organizer.email }, getJwtSecret(), {
    algorithm: JWT_ALGORITHM,
    expiresIn: getJwtExpiresIn(),
  });
}

async function login(req, res) {
  const { errors, value } = validateLoginInput(req.body);
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);

  const organizer = await Organizer.findOne({ email: value.email }).select('+passwordHash');
  const ok = await bcrypt.compare(value.password, organizer ? organizer.passwordHash : DUMMY_HASH);
  // Same message for unknown email and wrong password
  if (!organizer || !ok) throw new HttpError(401, 'Invalid email or password');

  res.json({ token: signToken(organizer), organizer: organizer.toJSON() });
}

async function me(req, res) {
  res.json({ organizer: req.organizer });
}

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

module.exports = { login, me, signToken, hashPassword };
