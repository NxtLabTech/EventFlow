from datetime import timezone

from django.core.exceptions import ValidationError
from django.db import transaction

from .models import Event, Registration


def _aware(dt):
    # pymongo returns naive datetimes (always UTC) unless tz_aware is set
    return dt.replace(tzinfo=timezone.utc) if dt and dt.tzinfo is None else dt


def _validate_and_save(instance, model_name, doc_id, nullable_fields=()):
    exclude = [field for field in nullable_fields if getattr(instance, field) is None]
    try:
        instance.full_clean(exclude=exclude)
    except ValidationError as exc:
        details = "; ".join(f"{field}: {', '.join(msgs)}" for field, msgs in exc.message_dict.items())
        raise ValidationError(f"Invalid {model_name} document {doc_id}: {details}") from exc
    instance.save()
    return instance


def sync_from_mongo(db):
    """Replace the local snapshot with the current contents of MongoDB.

    `db` is a pymongo Database (or mongomock). Returns (events, registrations) counts.
    """
    with transaction.atomic():
        Registration.objects.all().delete()
        Event.objects.all().delete()

        events = {}
        for doc in db["events"].find():
            raw_date = doc["date"]
            event = Event(
                mongo_id=str(doc["_id"]),
                title=doc["title"],
                description=doc.get("description") or "",
                date=raw_date.date() if hasattr(raw_date, "date") else raw_date,
                time=doc["time"],
                location=doc["location"],
                organizer=doc["organizer"],
                capacity=doc["capacity"],
                created_at=_aware(doc.get("createdAt")),
                updated_at=_aware(doc.get("updatedAt")),
            )
            events[doc["_id"]] = _validate_and_save(
                event, "Event", doc["_id"], nullable_fields=("created_at", "updated_at")
            )

        registrations = 0
        for doc in db["registrations"].find():
            event = events.get(doc["eventId"])
            if event is None:  # orphaned registration; skip it
                continue
            registration = Registration(
                mongo_id=str(doc["_id"]),
                name=doc["name"],
                email=doc["email"],
                event=event,
                registered_at=_aware(doc.get("registeredAt")),
            )
            _validate_and_save(registration, "Registration", doc["_id"], nullable_fields=("registered_at",))
            registrations += 1

    return len(events), registrations
