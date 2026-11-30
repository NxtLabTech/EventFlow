# Architecture and design decisions

```
React (5173) ──/api──▶ Express (5000) ──▶ MongoDB ◀── FastAPI (8000)   [reads]
                                              │
                                              └──▶ Django admin (8001)  [snapshot via sync_from_mongo]
```

## Decisions

- **Express is the only writer.** Business rules (validation, duplicate and capacity checks) live in one place.
- **Validation is hand-written** (`backend/src/services/validation.js`) instead of adding a library; Mongoose schema constraints act as a second line of defence.
- **Dates**: `date` is stored as a UTC-midnight `Date`, `time` as an `HH:MM` string. "Upcoming" = date >= start of today (UTC).
- **Duplicate registrations**: an explicit check gives a friendly 409, and a unique index on `(eventId, email)` covers concurrent requests.
- **Capacity**: checked before insert. Two simultaneous requests for the last seat could both succeed (documented limitation).
- **Deleting an event** also deletes its registrations.
- **FastAPI reads MongoDB directly** with PyMongo and returns three counts. It is read-only. Tests inject an in-memory `mongomock` database through a FastAPI dependency.
- **Django + MongoDB**: Django has no first-class MongoDB support. Rather than pull in an experimental backend, Django keeps a SQLite snapshot filled by `sync_from_mongo`, and the admin is read-only. This shows Django admin without a duplicate second backend.
- **Backend tests use Vitest** rather than Jest: Jest's sandbox breaks the MongoDB driver's client metadata handshake.
- **Organizer authentication**: organizers log in with email and password (bcrypt hash in the `organizers` collection) and get a JWT. `requireAuth` protects create, update, delete and the registrations list; browsing, registering and stats stay public. Accounts are created with `npm run create-organizer`, never through the API. The FastAPI and Django services read MongoDB directly and are not affected.
