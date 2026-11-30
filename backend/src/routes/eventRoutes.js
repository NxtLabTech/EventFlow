const express = require('express');
const events = require('../controllers/eventController');
const registrations = require('../controllers/registrationController');
const validateObjectId = require('../middleware/validateObjectId');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

// Public: browse events, view details, register.
// Organizer only (requireAuth): create, update, delete, view registrations (they contain emails).
router.route('/').get(events.listEvents).post(requireAuth, events.createEvent);
router
  .route('/:id')
  .all(validateObjectId('id'))
  .get(events.getEvent)
  .put(requireAuth, events.updateEvent)
  .delete(requireAuth, events.deleteEvent);

router.post('/:eventId/register', validateObjectId('eventId'), registrations.registerParticipant);
router.get(
  '/:eventId/registrations',
  requireAuth,
  validateObjectId('eventId'),
  registrations.listRegistrations
);

module.exports = router;
