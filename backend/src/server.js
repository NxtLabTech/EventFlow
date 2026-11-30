require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { getJwtSecret } = require('./config/auth');

const port = process.env.PORT || 5000;

async function start() {
  getJwtSecret(); // fail fast on a missing or weak secret instead of on the first login
  await connectDB(process.env.MONGODB_URI);
  app.listen(port, () => console.log(`EventFlow API listening on http://localhost:${port}`));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
