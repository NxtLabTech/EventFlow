const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const eventRoutes = require('./routes/eventRoutes');
const statsRoutes = require('./routes/statsRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (req, res) => {
  try {
    // ping the database, give up after 2 seconds so the request never hangs
    await mongoose.connection.db.admin().command({ ping: 1 }, { timeoutMS: 2000 });
    res.json({ status: 'ok' });
  } catch (err) {
    // log the real error here, the client only gets a general message
    console.error('Health check failed:', err.message);
    res.status(503).json({ error: 'Database unavailable' });
  }
});
app.use('/api/events', eventRoutes);
app.use('/api/stats', statsRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
