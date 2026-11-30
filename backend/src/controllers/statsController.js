const Event = require('../models/Event');
const Registration = require('../models/Registration');

function startOfTodayUTC() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function getStats(req, res) {
  const [totalEvents, registrationTotals, upcomingEvents] = await Promise.all([
    Event.countDocuments().active(),
    Registration.aggregate([
      { $group: { _id: '$eventId', count: { $sum: 1 } } },
      { $lookup: { from: Event.collection.name, localField: '_id', foreignField: '_id', as: 'event' } },
      { $unwind: '$event' },
      { $match: { 'event.deleting': { $ne: true } } },
      { $group: { _id: null, count: { $sum: '$count' } } },
    ]),
    Event.countDocuments({ date: { $gte: startOfTodayUTC() } }).active(),
  ]);
  res.json({ totalEvents, totalRegistrations: registrationTotals[0]?.count ?? 0, upcomingEvents });
}

module.exports = { getStats };
