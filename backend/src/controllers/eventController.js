const Event = require('../models/Event');
const Registration = require('../models/Registration');
const HttpError = require('../utils/HttpError');
const { validateEventInput } = require('../services/validation');

async function findEventOr404(id) {
  const event = await Event.findById(id).active();
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

function parseOrThrow(body) {
  const { errors, value } = validateEventInput(body);
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);
  return value;
}

async function createEvent(req, res) {
  const event = await Event.create(parseOrThrow(req.body));
  res.status(201).json(event);
}

async function listEvents(req, res) {
  const events = await Event.find().active().sort({ date: 1, time: 1 });
  res.json(events);
}

async function getEvent(req, res) {
  const event = await findEventOr404(req.params.id);
  const registrationCount = await Registration.countDocuments({ eventId: event._id });
  res.json({ ...event.toObject(), registrationCount });
}

async function updateEvent(req, res) {
  const event = await findEventOr404(req.params.id);
  const data = parseOrThrow(req.body);

  const registrationCount = await Registration.countDocuments({ eventId: event._id });
  if (data.capacity < registrationCount) {
    throw new HttpError(400, 'Validation failed', {
      capacity: `capacity cannot be lower than the current number of registrations (${registrationCount})`,
    });
  }

  const updated = await Event.findOneAndUpdate(
    { _id: event._id },
    { $set: data },
    { returnDocument: 'after', runValidators: true }
  ).active();
  if (!updated) throw new HttpError(404, 'Event not found');
  res.json(updated);
}

async function deleteEvent(req, res) {
  const id = req.params.id;
  // Keep the event unavailable if cleanup fails so another DELETE can finish it.
  const { matchedCount } = await Event.updateOne({ _id: id }, { $set: { deleting: true } });
  const { deletedCount } = await Registration.deleteMany({ eventId: id });
  if (!matchedCount && !deletedCount) throw new HttpError(404, 'Event not found');
  if (matchedCount) await Event.deleteOne({ _id: id });
  res.json({ message: 'Event deleted' });
}

module.exports = { createEvent, listEvents, getEvent, updateEvent, deleteEvent, findEventOr404 };
