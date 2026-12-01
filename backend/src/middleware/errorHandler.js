const HttpError = require('../utils/HttpError');

function notFound(req, res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

const PARSER_ERRORS = {
  'entity.parse.failed': { status: 400, error: 'Invalid JSON body' },
  'entity.too.large': { status: 413, error: 'Request payload is too large' },
  'encoding.unsupported': { status: 415, error: 'Unsupported content encoding' },
};

// Centralized error handler. Never leaks stack traces; details only outside production.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const parserError = PARSER_ERRORS[err.type];
  if (parserError) {
    return res.status(parserError.status).json({ error: parserError.error });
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
