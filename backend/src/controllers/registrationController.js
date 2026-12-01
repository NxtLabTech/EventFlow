const Event = require('../models/Event');
const Registration = require('../models/Registration');
const HttpError = require('../utils/HttpError');
const { validateRegistrationInput } = require('../services/validation');
const { findEventOr404 } = require('./eventController');

async function registerParticipant(req, res) {
  const event = await findEventOr404(req.params.eventId);

  const { errors, value } = validateRegistrationInput(req.body);
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);

  const existing = await Registration.exists({ eventId: event._id, email: value.email });
  if (existing) throw new HttpError(409, 'This email is already registered for this event');

  // Atomically claim a seat on the Event document so concurrent requests cannot exceed capacity.
  const reserved = await Event.findOneAndUpdate(
    {
      _id: event._id,
      $expr: { $lt: [{ $ifNull: ['$registrationCount', 0] }, '$capacity'] },
    },
    { $inc: { registrationCount: 1 } },
    { returnDocument: 'after' }
  );
  if (!reserved) throw new HttpError(409, 'Event is full');

  // Release the reserved seat if inserting the registration fails (e.g. concurrent duplicate email).
  try {
    const registration = await Registration.create({ ...value, eventId: event._id });
    res.status(201).json(registration);
  } catch (err) {
    await Event.updateOne(
      { _id: event._id, registrationCount: { $gt: 0 } },
      { $inc: { registrationCount: -1 } }
    );
    if (err.code === 11000) {
      throw new HttpError(409, 'This email is already registered for this event');
    }
    throw err;
  }
}

async function listRegistrations(req, res) {
  const event = await findEventOr404(req.params.eventId);
  const registrations = await Registration.find({ eventId: event._id }).sort({ registeredAt: 1 });
  res.json(registrations);
}

module.exports = { registerParticipant, listRegistrations };
