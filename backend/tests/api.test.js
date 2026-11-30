import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createRequire } from 'node:module';
import { vi } from 'vitest';

// Load the CommonJS app through require so the app and the tests share one Mongoose instance
const require = createRequire(import.meta.url);
const app = require('../src/app.js');
const Event = require('../src/models/Event.js');
const Registration = require('../src/models/Registration.js');
const mongoose = require('mongoose');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Registration.init(); // make sure the unique index exists
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Event.deleteMany({});
  await Registration.deleteMany({});
});

const validEvent = (overrides = {}) => ({
  title: 'Node Meetup',
  description: 'Talks about Node.js',
  date: '2099-01-15',
  time: '18:30',
  location: 'Hyderabad',
  organizer: 'NxtLabTech',
  capacity: 2,
  ...overrides,
});

const createEvent = async (overrides) => (await request(app).post('/api/events').send(validEvent(overrides))).body;

describe('events', () => {
  test('creates an event', async () => {
    const res = await request(app).post('/api/events').send(validEvent());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ title: 'Node Meetup', capacity: 2 });
    expect(res.body._id).toBeDefined();
    expect(res.body.createdAt).toBeDefined();
  });

  test('rejects invalid event data with 400', async () => {
    const res = await request(app)
      .post('/api/events')
      .send(validEvent({ title: '', date: '2026-02-31', capacity: 0 }));
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['title', 'date', 'capacity']));
  });

  test('rejects overly long title', async () => {
    const res = await request(app).post('/api/events').send(validEvent({ title: 'x'.repeat(101) }));
    expect(res.status).toBe(400);
    expect(res.body.details.title).toBeDefined();
  });

  test('lists events sorted by date', async () => {
    await createEvent({ title: 'Later', date: '2099-05-01' });
    await createEvent({ title: 'Sooner', date: '2099-02-01' });
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.title)).toEqual(['Sooner', 'Later']);
  });

  test('gets an event by id with registration count', async () => {
    const event = await createEvent();
    const res = await request(app).get(`/api/events/${event._id}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Node Meetup');
    expect(res.body.registrationCount).toBe(0);
  });

  test('returns 404 for unknown or malformed event id', async () => {
    const missing = await request(app).get(`/api/events/${new mongoose.Types.ObjectId()}`);
    expect(missing.status).toBe(404);
    const malformed = await request(app).get('/api/events/not-an-id');
    expect(malformed.status).toBe(404);
  });

  test('updates an event', async () => {
    const event = await createEvent();
    const res = await request(app)
      .put(`/api/events/${event._id}`)
      .send(validEvent({ title: 'Renamed', capacity: 10 }));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Renamed', capacity: 10 });
  });

  test('does not allow capacity below current registrations', async () => {
    const event = await createEvent({ capacity: 2 });
    await request(app).post(`/api/events/${event._id}/register`).send({ name: 'A', email: 'a@x.com' });
    await request(app).post(`/api/events/${event._id}/register`).send({ name: 'B', email: 'b@x.com' });
    const res = await request(app).put(`/api/events/${event._id}`).send(validEvent({ capacity: 1 }));
    expect(res.status).toBe(400);
    expect(res.body.details.capacity).toBeDefined();
  });

  test('update of missing event returns 404', async () => {
    const res = await request(app).put(`/api/events/${new mongoose.Types.ObjectId()}`).send(validEvent());
    expect(res.status).toBe(404);
  });

  test('deletes an event and its registrations', async () => {
    const event = await createEvent();
    await request(app).post(`/api/events/${event._id}/register`).send({ name: 'A', email: 'a@x.com' });
    const res = await request(app).delete(`/api/events/${event._id}`);
    expect(res.status).toBe(200);
    expect((await request(app).get(`/api/events/${event._id}`)).status).toBe(404);
    expect(await Registration.countDocuments()).toBe(0);
  });

  test('leaves registrations intact if marking the event for deletion fails', async () => {
    const event = await createEvent();
    const path = `/api/events/${event._id}`;
    await request(app).post(`${path}/register`).send({ name: 'A', email: 'a@x.com' }).expect(201);
    const update = vi.spyOn(Event, 'updateOne').mockRejectedValueOnce(new Error('Database write failed'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await request(app).delete(path).expect(500);
    } finally {
      update.mockRestore();
      log.mockRestore();
    }

    const detail = await request(app).get(path).expect(200);
    expect(detail.body.registrationCount).toBe(1);
  });

  test.each([
    ['registration cleanup', Registration, 'deleteMany', 1],
    ['event removal', Event, 'deleteOne', 0],
  ])('hides the event and allows a retry when %s fails', async (stage, model, method, remaining) => {
    const event = await createEvent();
    const path = `/api/events/${event._id}`;
    await request(app).post(`${path}/register`).send({ name: 'A', email: 'a@x.com' }).expect(201);
    const cleanup = vi.spyOn(model, method).mockRejectedValueOnce(new Error(`Failed during ${stage}`));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await request(app).delete(path).expect(500);
    } finally {
      cleanup.mockRestore();
      log.mockRestore();
    }

    expect(await Registration.countDocuments({ eventId: event._id })).toBe(remaining);
    await request(app).get(path).expect(404);
    await request(app).get('/api/events').expect(200, []);
    await request(app).put(path).send(validEvent()).expect(404);
    await request(app).get(`${path}/registrations`).expect(404);
    await request(app).post(`${path}/register`).send({ name: 'B', email: 'b@x.com' }).expect(404);
    await request(app).get('/api/stats').expect(200, { totalEvents: 0, totalRegistrations: 0, upcomingEvents: 0 });

    await request(app).delete(path).expect(200);
    expect(await Registration.countDocuments({ eventId: event._id })).toBe(0);
    expect(await Event.findById(event._id)).toBeNull();
    await request(app).delete(path).expect(404);
  });

  test('rejects and removes an in-flight registration inserted after event deletion', async () => {
    const event = await createEvent();
    const path = `/api/events/${event._id}`;
    let signalInsertReached;
    const insertReached = new Promise((resolve) => { signalInsertReached = resolve; });
    let resumeInsert;
    const insertPaused = new Promise((resolve) => { resumeInsert = resolve; });
    const insert = Registration.create.bind(Registration);
    const create = vi.spyOn(Registration, 'create').mockImplementationOnce(async (...args) => {
      signalInsertReached();
      await insertPaused;
      return insert(...args);
    });
    const registration = request(app).post(`${path}/register`)
      .send({ name: 'A', email: 'a@x.com' }).then((response) => response);

    try {
      await Promise.race([
        insertReached,
        registration.then(() => { throw new Error('Registration completed before the insert was paused'); }),
      ]);
      await request(app).delete(path).expect(200);
    } finally {
      resumeInsert();
      create.mockRestore();
    }

    expect((await registration).status).toBe(404);
    expect(await Registration.countDocuments({ eventId: event._id })).toBe(0);
  });

  test('retries cleanup when a late insert outlives the deleted event', async () => {
    const event = await createEvent();
    const path = `/api/events/${event._id}`;
    await request(app).delete(path).expect(200);
    await Registration.create({ eventId: event._id, name: 'Late arrival', email: 'late@x.com' });

    await request(app).delete(path).expect(200);
    expect(await Registration.countDocuments({ eventId: event._id })).toBe(0);
    await request(app).delete(path).expect(404);
  });
});

describe('registrations', () => {
  test('registers a participant and lists them', async () => {
    const event = await createEvent();
    const res = await request(app)
      .post(`/api/events/${event._id}/register`)
      .send({ name: 'Asha', email: 'Asha@Example.com' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Asha', email: 'asha@example.com', eventId: event._id });

    const list = await request(app).get(`/api/events/${event._id}/registrations`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
  });

  test('rejects invalid name/email', async () => {
    const event = await createEvent();
    const res = await request(app).post(`/api/events/${event._id}/register`).send({ name: ' ', email: 'nope' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['name', 'email']));
  });

  test('rejects duplicate registration with 409', async () => {
    const event = await createEvent();
    const body = { name: 'Asha', email: 'asha@example.com' };
    await request(app).post(`/api/events/${event._id}/register`).send(body);
    const res = await request(app).post(`/api/events/${event._id}/register`).send({ ...body, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
  });

  test('rejects registration when capacity is reached', async () => {
    const event = await createEvent({ capacity: 1 });
    await request(app).post(`/api/events/${event._id}/register`).send({ name: 'A', email: 'a@x.com' });
    const res = await request(app).post(`/api/events/${event._id}/register`).send({ name: 'B', email: 'b@x.com' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/full/i);
  });

  test('registration for a nonexistent event returns 404', async () => {
    const id = new mongoose.Types.ObjectId();
    const post = await request(app).post(`/api/events/${id}/register`).send({ name: 'A', email: 'a@x.com' });
    expect(post.status).toBe(404);
    const get = await request(app).get(`/api/events/${id}/registrations`);
    expect(get.status).toBe(404);
  });
});

describe('stats & misc', () => {
  test('returns dashboard stats', async () => {
    const upcoming = await createEvent({ date: '2099-01-01' });
    await createEvent({ date: '2000-01-01' });
    await request(app).post(`/api/events/${upcoming._id}/register`).send({ name: 'A', email: 'a@x.com' });
    await Registration.create({ eventId: new mongoose.Types.ObjectId(), name: 'Orphan', email: 'orphan@x.com' });
    const res = await request(app).get('/api/stats');
    expect(res.body).toEqual({ totalEvents: 2, totalRegistrations: 1, upcomingEvents: 1 });
  });

  test('invalid JSON returns 400 and unknown route 404', async () => {
    const bad = await request(app).post('/api/events').set('Content-Type', 'application/json').send('{bad');
    expect(bad.status).toBe(400);
    expect((await request(app).get('/api/nope')).status).toBe(404);
  });
});
