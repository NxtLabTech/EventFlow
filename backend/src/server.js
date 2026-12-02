require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const mongoose = require('mongoose');

const port = process.env.PORT || 5000;

async function start() {
  await connectDB(process.env.MONGODB_URI);
  const server = app.listen(port, () => console.log(`EventFlow API listening on http://localhost:${port}`));

  async function shutdown(signal) {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await mongoose.disconnect();
      if (global.__eventflowMemoryMongo) await global.__eventflowMemoryMongo.stop();
      process.exit(0);
    });
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
