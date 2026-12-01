from datetime import datetime, timezone
from unittest import mock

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

    def test_missing_required_event_field_raises_sync_error_and_rolls_back(self):
        sync_from_mongo(make_db())
        bad_id = ObjectId()
        db = mongomock.MongoClient().eventflow
        db.events.insert_one(
            {
                "_id": bad_id,
                "title": "Broken Event",
                "time": "10:00",
                "location": "Online",
                "organizer": "Org",
                "capacity": 5,
            }
        )

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        self.assertIn(str(bad_id), str(ctx.exception))
        self.assertIn("date", str(ctx.exception))
        self.assertEqual(Event.objects.count(), 1)
        self.assertEqual(Registration.objects.count(), 1)

    def test_missing_required_registration_field_raises_sync_error_and_rolls_back(self):
        sync_from_mongo(make_db())
        db = make_db()
        bad_reg_id = ObjectId()
        event_id = db.events.find_one()["_id"]
        db.registrations.insert_one({"_id": bad_reg_id, "name": "NoEmail", "eventId": event_id})

        with self.assertRaises(SyncError) as ctx:
            sync_from_mongo(db)

        self.assertIn(str(bad_reg_id), str(ctx.exception))
        self.assertIn("email", str(ctx.exception))
        self.assertEqual(Event.objects.get().title, "Node Meetup")
        self.assertEqual(Registration.objects.count(), 1)

    @override_settings(MONGODB_URI="mongodb://127.0.0.1:27017/eventflow")
    def test_management_command_converts_missing_field_to_command_error(self):
        bad_id = ObjectId()
        db = mongomock.MongoClient().eventflow
        db.events.insert_one({"_id": bad_id, "date": datetime(2099, 1, 1, tzinfo=timezone.utc)})

        mock_client = mock.MagicMock()
        mock_client.get_default_database.return_value = db

        with mock.patch("eventdata.management.commands.sync_from_mongo.MongoClient", return_value=mock_client):
            with self.assertRaises(CommandError) as ctx:
                call_command("sync_from_mongo")

        self.assertIn(str(bad_id), str(ctx.exception))
        self.assertIn("title", str(ctx.exception))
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
