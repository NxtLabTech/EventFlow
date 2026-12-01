from datetime import timezone

from django.db import transaction

from .models import Event, Registration


class SyncError(ValueError):
    """Raised when a MongoDB document cannot be synced into Django."""


def _require_field(doc, field, model_name):
    if field not in doc or doc[field] is None:
        doc_id = doc.get("_id", "<unknown>")
        raise SyncError(f"{model_name} document {doc_id} is missing required field '{field}'.")
    return doc[field]


def _aware(dt):
    # pymongo returns naive datetimes (always UTC) unless tz_aware is set
    return dt.replace(tzinfo=timezone.utc) if dt and dt.tzinfo is None else dt


def sync_from_mongo(db):
    """Replace the local snapshot with the current contents of MongoDB.

    `db` is a pymongo Database (or mongomock). Returns (events, registrations) counts.
    """
    with transaction.atomic():
        Registration.objects.all().delete()
        Event.objects.all().delete()

        events = {}
        for doc in db["events"].find():
            doc_id = _require_field(doc, "_id", "Event")
            raw_date = _require_field(doc, "date", "Event")
            events[doc_id] = Event.objects.create(
                mongo_id=str(doc_id),
                title=_require_field(doc, "title", "Event"),
                description=doc.get("description") or "",
                date=raw_date.date() if hasattr(raw_date, "date") else raw_date,
                time=_require_field(doc, "time", "Event"),
                location=_require_field(doc, "location", "Event"),
                organizer=_require_field(doc, "organizer", "Event"),
                capacity=_require_field(doc, "capacity", "Event"),
                created_at=_aware(doc.get("createdAt")),
                updated_at=_aware(doc.get("updatedAt")),
            )

        registrations = 0
        for doc in db["registrations"].find():
            reg_id = _require_field(doc, "_id", "Registration")
            event_id = _require_field(doc, "eventId", "Registration")
            event = events.get(event_id)
            if event is None:  # orphaned registration; skip it
                continue
            Registration.objects.create(
                mongo_id=str(reg_id),
                name=_require_field(doc, "name", "Registration"),
                email=_require_field(doc, "email", "Registration"),
                event=event,
                registered_at=_aware(doc.get("registeredAt")),
            )
            registrations += 1

    return len(events), registrations
