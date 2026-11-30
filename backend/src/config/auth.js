const MIN_SECRET_LENGTH = 32;

// Read at call time (not import time) so tests and scripts can set the env first.
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be set to a random string of at least ${MIN_SECRET_LENGTH} characters. ` +
        'See backend/.env.example.'
    );
  }
  return secret;
}

function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN || '8h';
}

const BCRYPT_ROUNDS = 12;
const JWT_ALGORITHM = 'HS256';

module.exports = { getJwtSecret, getJwtExpiresIn, BCRYPT_ROUNDS, JWT_ALGORITHM, MIN_SECRET_LENGTH };
