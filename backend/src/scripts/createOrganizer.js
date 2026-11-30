// Creates an organizer account, or resets the password of an existing one.
//
//   npm run create-organizer -- <email> "<name>"
//
// The password is read from the ORGANIZER_PASSWORD environment variable or, if that is
// not set, asked for on the terminal. It is never passed as a command-line argument,
// because those end up in shell history and process lists.
require('dotenv').config();
const readline = require('node:readline');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Organizer = require('../models/Organizer');
const { hashPassword } = require('../controllers/authController');
const { EMAIL_RE } = require('../services/validation');

const MIN_PASSWORD_LENGTH = 8;

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Hide what is typed
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const [email, ...nameParts] = process.argv.slice(2);
  const name = nameParts.join(' ').trim();
  if (!email || !EMAIL_RE.test(email.trim()) || !name) {
    console.error('Usage: npm run create-organizer -- <email> "<name>"');
    process.exit(1);
  }

  const password = process.env.ORGANIZER_PASSWORD || (await askHidden('Password: '));
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 72) {
    console.error(`Password must be between ${MIN_PASSWORD_LENGTH} and 72 characters.`);
    process.exit(1);
  }

  await connectDB(process.env.MONGODB_URI);
  const normalized = email.trim().toLowerCase();
  const existing = await Organizer.exists({ email: normalized });
  await Organizer.findOneAndUpdate(
    { email: normalized },
    { email: normalized, name, passwordHash: await hashPassword(password) },
    { upsert: true, runValidators: true }
  );
  console.log(existing ? `Updated organizer ${normalized}` : `Created organizer ${normalized}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Could not create organizer:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
