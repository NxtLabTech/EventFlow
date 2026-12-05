import logging
from datetime import datetime, timedelta, timezone

import mongomock
import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.main import app, get_db


@pytest.fixture
def db():
    database = mongomock.MongoClient().eventflow
    app.dependency_overrides[get_db] = lambda: database
    yield database
    app.dependency_overrides.clear()


@pytest.fixture
def client(db):
    return TestClient(app)


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_health_database_error_returns_503():
    class BrokenDb:
        def command(self, cmd):
            raise PyMongoError("connection failure")

    app.dependency_overrides[get_db] = lambda: BrokenDb()
    try:
        res = TestClient(app).get("/health")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"detail": "Database unavailable"}


def test_health_without_database_config_returns_503(monkeypatch):
    monkeypatch.delenv("MONGODB_URI", raising=False)
    res = TestClient(app).get("/health")
    assert res.status_code == 503
    assert res.json() == {"detail": "Database not configured"}


def test_health_error_does_not_expose_connection_string():
    class SensitiveBrokenDb:
        def command(self, cmd):
            raise PyMongoError("Failed connecting to mongodb+srv://admin:secret123@cluster.xyz")

    app.dependency_overrides[get_db] = lambda: SensitiveBrokenDb()
    try:
        res = TestClient(app).get("/health")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert "secret123" not in res.text
    assert "mongodb+srv" not in res.text
    assert res.json() == {"detail": "Database unavailable"}


def test_analytics_empty(client):
    res = client.get("/analytics/events")
    assert res.status_code == 200
    assert res.json() == {"totalEvents": 0, "totalRegistrations": 0, "upcomingEvents": 0}


def test_analytics_counts(client, db):
    now = datetime.now(timezone.utc)
    db.events.insert_many(
        [
            {"title": "past", "date": now - timedelta(days=10)},
            {"title": "future 1", "date": now + timedelta(days=5)},
            {"title": "future 2", "date": now + timedelta(days=30)},
        ]
    )
    db.registrations.insert_many([{"email": "a@x.com"}, {"email": "b@x.com"}])

    res = client.get("/analytics/events")
    assert res.status_code == 200
    assert res.json() == {"totalEvents": 3, "totalRegistrations": 2, "upcomingEvents": 2}


def test_analytics_database_error_returns_503():
    class BrokenDb:
        def __getitem__(self, name):
            raise PyMongoError("boom")

    app.dependency_overrides[get_db] = lambda: BrokenDb()
    try:
        res = TestClient(app).get("/analytics/events")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"detail": "Database unavailable"}


def test_analytics_without_database_config_returns_503(monkeypatch):
    monkeypatch.delenv("MONGODB_URI", raising=False)
    res = TestClient(app).get("/analytics/events")
    assert res.status_code == 503
    assert res.json() == {"detail": "Database not configured"}


def test_health_database_error_logs_exception(caplog):
    class BrokenDb:
        def command(self, cmd):
            raise PyMongoError("connection failure")

    app.dependency_overrides[get_db] = lambda: BrokenDb()
    try:
        with caplog.at_level(logging.ERROR):
            res = TestClient(app).get("/health")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"detail": "Database unavailable"}
    assert "MongoDB health check failed" in caplog.text
    assert "connection failure" in caplog.text


def test_analytics_database_error_logs_exception(caplog):
    class BrokenDb:
        def __getitem__(self, name):
            raise PyMongoError("boom")

    app.dependency_overrides[get_db] = lambda: BrokenDb()
    try:
        with caplog.at_level(logging.ERROR):
            res = TestClient(app).get("/analytics/events")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"detail": "Database unavailable"}
    assert "Failed to fetch event analytics from MongoDB" in caplog.text
    assert "boom" in caplog.text


def test_database_config_error_logs_exception(monkeypatch, caplog):
    monkeypatch.delenv("MONGODB_URI", raising=False)
    with caplog.at_level(logging.ERROR):
        res = TestClient(app).get("/health")
    assert res.status_code == 503
    assert res.json() == {"detail": "Database not configured"}
    assert "Database configuration error" in caplog.text
    assert "MONGODB_URI is not set" in caplog.text
