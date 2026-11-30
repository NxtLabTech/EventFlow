const mongoose = require('mongoose');

// An organizer can manage events. Accounts are created with `npm run create-organizer`;
// there is deliberately no public sign-up endpoint.
const organizerSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    // bcrypt hash; never the plain password. Excluded from queries unless asked for.
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

organizerSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Organizer', organizerSchema);
