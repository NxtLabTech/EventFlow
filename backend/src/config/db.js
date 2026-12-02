const mongoose = require('mongoose');

async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and set it.');
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB connected');
  } catch (err) {
    if (process.env.NODE_ENV === 'production') throw err;

    const { MongoMemoryServer } = require('mongodb-memory-server');
    const memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri());
    global.__eventflowMemoryMongo = memoryServer;
    console.log('Local MongoDB is unavailable; connected to an in-memory MongoDB');
  }
}

module.exports = connectDB;
