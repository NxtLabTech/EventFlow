import importlib
import os
from unittest import mock

from django.test import SimpleTestCase

from datetime import datetime, timezone

import mongomock
from bson import ObjectId
from django.contrib.auth import get_user_model
from django.test import TestCase

from .models import Event, Registration
from .sync import sync_from_mongo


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




class DebugSettingsTests(SimpleTestCase):
    SETTINGS_MODULE = "eventflow_admin.settings"

    def _reload_settings(self, env_overrides=None, remove_keys=None):
        settings_module = importlib.import_module(self.SETTINGS_MODULE)
        env_copy = os.environ.copy()

        for key in remove_keys or []:
            env_copy.pop(key, None)

        if env_overrides:
            env_copy.update(env_overrides)

        with mock.patch("dotenv.load_dotenv"), mock.patch.dict(
            os.environ, env_copy, clear=True
        ):
            return importlib.reload(settings_module)

    def tearDown(self):
        settings_module = importlib.import_module(self.SETTINGS_MODULE)
        importlib.reload(settings_module)

    def test_debug_defaults_to_false_when_env_var_missing(self):
        reloaded = self._reload_settings(
            env_overrides={"DJANGO_SECRET_KEY": "test-secret-key"},
            remove_keys=["DJANGO_DEBUG"],
        )
        self.assertFalse(reloaded.DEBUG)

    def test_debug_enabled_when_env_var_is_true(self):
        reloaded = self._reload_settings(
            env_overrides={"DJANGO_DEBUG": "true"},
            remove_keys=["DJANGO_SECRET_KEY"],
        )
        self.assertTrue(reloaded.DEBUG)

    def test_debug_disabled_when_env_var_is_false(self):
        reloaded = self._reload_settings(
            env_overrides={
                "DJANGO_DEBUG": "false",
                "DJANGO_SECRET_KEY": "test-secret-key",
            },
        )
        self.assertFalse(reloaded.DEBUG)

    def test_missing_debug_and_secret_key_raises_runtime_error(self):
        with self.assertRaises(RuntimeError):
            self._reload_settings(
                remove_keys=["DJANGO_DEBUG", "DJANGO_SECRET_KEY"],
            )        


