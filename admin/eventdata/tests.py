from datetime import datetime, timezone
from io import StringIO
from unittest.mock import MagicMock, patch

import mongomock
from bson import ObjectId
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from .models import Event, Registration
from .sync import SyncError, sync_from_mongo


def make_db():
    db = mongomock.MongoClient().eventflow
    event_id = ObjectId()
    db.events.insert_one(
        {
            "_id": event_id,
            "title": "Node Meetup",
            "description": "Talks",
            "date": datetime(2099, 1, 15, tzinfo=timezone.utc),
            "time": "18:30",
            "location": "Hyderabad",
            "organizer": "NxtLabTech",
            "capacity": 10,
            "createdAt": datetime(2026, 1, 1, tzinfo=timezone.utc),
            "updatedAt": datetime(2026, 1, 2, tzinfo=timezone.utc),
        }
    )
    db.registrations.insert_many(
        [
            {"name": "Asha", "email": "asha@example.com", "eventId": event_id, "registeredAt": datetime(2026, 2, 1, tzinfo=timezone.utc)},
            {"name": "Orphan", "email": "o@example.com", "eventId": ObjectId()},
        ]
    )
    return db


class SyncTests(TestCase):
    def test_sync_copies_events_and_registrations(self):
        events, registrations = sync_from_mongo(make_db())
        self.assertEqual((events, registrations), (1, 1))
        event = Event.objects.get()
        self.assertEqual(event.title, "Node Meetup")
        self.assertEqual(str(event.date), "2099-01-15")
        self.assertEqual(Registration.objects.get().event, event)

    def test_sync_is_repeatable(self):
        db = make_db()
        sync_from_mongo(db)
        sync_from_mongo(db)
        self.assertEqual(Event.objects.count(), 1)
        self.assertEqual(Registration.objects.count(), 1)

    def test_sync_missing_event_required_field_raises_clear_error(self):
        db = mongomock.MongoClient().eventflow
        bad_event_id = ObjectId()
        db.events.insert_one(
            {
                "_id": bad_event_id,
                "title": "Missing Date Event",
                "time": "18:30",
                "location": "Hyderabad",
                "organizer": "NxtLabTech",
                "capacity": 10,
            }
        )

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        message = str(ctx.exception)
        self.assertIn(str(bad_event_id), message)
        self.assertIn("date", message)

    def test_sync_none_event_required_field_raises_clear_error(self):
        db = mongomock.MongoClient().eventflow
        bad_event_id = ObjectId()
        db.events.insert_one(
            {
                "_id": bad_event_id,
                "title": "Null Date Event",
                "date": None,
                "time": "18:30",
                "location": "Hyderabad",
                "organizer": "NxtLabTech",
                "capacity": 10,
            }
        )

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        message = str(ctx.exception)
        self.assertIn(str(bad_event_id), message)
        self.assertIn("date", message)

    def test_sync_missing_registration_required_field_raises_clear_error(self):
        db = mongomock.MongoClient().eventflow
        event_id = ObjectId()
        reg_id = ObjectId()
        db.events.insert_one(
            {
                "_id": event_id,
                "title": "Node Meetup",
                "date": datetime(2099, 1, 15, tzinfo=timezone.utc),
                "time": "18:30",
                "location": "Hyderabad",
                "organizer": "NxtLabTech",
                "capacity": 10,
            }
        )
        db.registrations.insert_one({"_id": reg_id, "name": "Asha", "eventId": event_id})

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        message = str(ctx.exception)
        self.assertIn(str(reg_id), message)
        self.assertIn("email", message)

    def test_sync_missing_registration_event_id_raises_clear_error(self):
        db = mongomock.MongoClient().eventflow
        reg_id = ObjectId()
        db.registrations.insert_one({"_id": reg_id, "name": "Asha", "email": "asha@example.com"})

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        message = str(ctx.exception)
        self.assertIn(str(reg_id), message)
        self.assertIn("eventId", message)

    def test_sync_rolls_back_transaction_on_missing_field(self):
        sync_from_mongo(make_db())
        self.assertEqual(Event.objects.count(), 1)
        self.assertEqual(Registration.objects.count(), 1)

        bad_db = mongomock.MongoClient().eventflow
        bad_db.events.insert_many(
            [
                {
                    "_id": ObjectId(),
                    "title": "New Valid Event",
                    "date": datetime(2099, 2, 1, tzinfo=timezone.utc),
                    "time": "10:00",
                    "location": "Online",
                    "organizer": "NxtLabTech",
                    "capacity": 50,
                },
                {
                    "_id": ObjectId(),
                    "title": "Broken Event",
                    "time": "12:00",
                    "location": "Online",
                    "organizer": "NxtLabTech",
                    "capacity": 20,
                },
            ]
        )

        with self.assertRaises(SyncError):
            sync_from_mongo(bad_db)

        self.assertEqual(Event.objects.count(), 1)
        self.assertEqual(Event.objects.get().title, "Node Meetup")
        self.assertEqual(Registration.objects.count(), 1)
        self.assertEqual(Registration.objects.get().name, "Asha")


class SyncCommandTests(TestCase):
    @override_settings(MONGODB_URI="mongodb://localhost:27017/eventflow")
    @patch("eventdata.management.commands.sync_from_mongo.MongoClient")
    def test_command_raises_command_error_on_missing_field(self, mock_client_cls):
        db = mongomock.MongoClient().eventflow
        bad_event_id = ObjectId()
        db.events.insert_one(
            {
                "_id": bad_event_id,
                "title": "Missing Date Event",
                "time": "18:30",
                "location": "Hyderabad",
                "organizer": "NxtLabTech",
                "capacity": 10,
            }
        )
        mock_client = MagicMock()
        mock_client.get_default_database.return_value = db
        mock_client_cls.return_value = mock_client

        with self.assertRaises(CommandError) as ctx:
            call_command("sync_from_mongo")

        message = str(ctx.exception)
        self.assertIn(str(bad_event_id), message)
        self.assertIn("date", message)
        mock_client.close.assert_called_once()

    @override_settings(MONGODB_URI="mongodb://localhost:27017/eventflow")
    @patch("eventdata.management.commands.sync_from_mongo.MongoClient")
    def test_command_syncs_valid_data(self, mock_client_cls):
        db = make_db()
        mock_client = MagicMock()
        mock_client.get_default_database.return_value = db
        mock_client_cls.return_value = mock_client

        stdout = StringIO()
        call_command("sync_from_mongo", stdout=stdout)

        self.assertIn("Synced 1 events and 1 registrations.", stdout.getvalue())
        mock_client.close.assert_called_once()


class AdminTests(TestCase):
    def setUp(self):
        sync_from_mongo(make_db())
        get_user_model().objects.create_superuser("admin", "a@example.com", "pw-for-tests-123")
        self.client.login(username="admin", password="pw-for-tests-123")

    def test_lists_load(self):
        for path in ("/eventdata/event/", "/eventdata/registration/"):
            self.assertEqual(self.client.get(path).status_code, 200)

    def test_admin_is_read_only(self):
        self.assertEqual(self.client.get("/eventdata/event/add/").status_code, 403)
        self.assertEqual(self.client.get(f"/eventdata/event/{Event.objects.get().pk}/delete/").status_code, 403)
