const HttpError = require('../utils/HttpError');

function notFound(req, res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Centralized error handler. Never leaks stack traces; details only outside production.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  // Express throws a URIError with status 400 when a URL parameter is not valid
  // percent-encoding (for example /api/events/%E0%A4%A). The client sent a bad URL.
  if (err instanceof URIError && err.status === 400) {
    return res.status(400).json({ error: 'Malformed URL' });
  }
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json(body);
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'Duplicate entry' });
  }

  console.error(err);
  const body = { error: 'Internal server error' };
  if (process.env.NODE_ENV !== 'production') body.message = err.message;
  res.status(500).json(body);
}

module.exports = { notFound, errorHandler };
