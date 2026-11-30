const express = require('express');
const events = require('../controllers/eventController');
const registrations = require('../controllers/registrationController');
const validateObjectId = require('../middleware/validateObjectId');
const requireOrganizer = require('../middleware/requireOrganizer');

const router = express.Router();

router.get('/', events.listEvents);
router.post('/', requireOrganizer, events.createEvent);
router
  .route('/:id')
  .get(validateObjectId('id'), events.getEvent)
  .put(requireOrganizer, validateObjectId('id'), events.updateEvent)
  .delete(requireOrganizer, validateObjectId('id'), events.deleteEvent);

router.post('/:eventId/register', validateObjectId('eventId'), registrations.registerParticipant);
router.get(
  '/:eventId/registrations',
  requireOrganizer,
  validateObjectId('eventId'),
  registrations.listRegistrations,
);

module.exports = router;
