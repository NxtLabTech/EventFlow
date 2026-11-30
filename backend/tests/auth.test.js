import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createRequire } from 'node:module';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.JWT_SECRET = SECRET;

const require = createRequire(import.meta.url);
const app = require('../src/app.js');
const Event = require('../src/models/Event.js');
const Registration = require('../src/models/Registration.js');
const Organizer = require('../src/models/Organizer.js');
const { hashPassword } = require('../src/controllers/authController.js');
const { getJwtSecret } = require('../src/config/auth.js');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

let mongod;
const ORGANIZER = { email: 'organizer@example.com', password: 'correct horse battery' };

const validEvent = (overrides = {}) => ({
  title: 'Node Meetup',
  date: '2099-01-15',
  time: '18:30',
  location: 'Hyderabad',
  organizer: 'NxtLabTech',
  capacity: 5,
  ...overrides,
});

const login = (body = ORGANIZER) => request(app).post('/api/auth/login').send(body);
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function loginToken() {
  return (await login()).body.token;
}

// Inserted directly so the tests for unauthenticated requests do not depend on login
async function insertEvent() {
  return Event.create({ ...validEvent(), date: new Date('2099-01-15T00:00:00Z') });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([Registration.init(), Organizer.init()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Organizer.create({
    email: ORGANIZER.email,
    name: 'Test Organizer',
    passwordHash: await hashPassword(ORGANIZER.password),
  });
});

afterEach(async () => {
  await Promise.all([Event.deleteMany({}), Registration.deleteMany({}), Organizer.deleteMany({})]);
});

describe('POST /api/auth/login', () => {
  test('returns a token and the organizer for valid credentials', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.organizer).toMatchObject({ email: ORGANIZER.email, name: 'Test Organizer' });
    expect(res.body.organizer.passwordHash).toBeUndefined();
  });

  test('treats the email case-insensitively', async () => {
    const res = await login({ ...ORGANIZER, email: '  Organizer@Example.COM ' });
    expect(res.status).toBe(200);
  });

  test('rejects a wrong password and an unknown email with the same 401 message', async () => {
    const wrongPassword = await login({ ...ORGANIZER, password: 'wrong password' });
    const unknownEmail = await login({ ...ORGANIZER, email: 'nobody@example.com' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error).toBe('Invalid email or password');
    expect(unknownEmail.body.error).toBe(wrongPassword.body.error);
    expect(wrongPassword.body.token).toBeUndefined();
  });

  test('returns 400 when email or password is missing', async () => {
    const res = await login({});
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  test('returns 400 for non-string credentials', async () => {
    const res = await login({ email: { $ne: null }, password: ['x'] });
    expect(res.status).toBe(400);
  });
});

describe('password storage', () => {
  test('stores a bcrypt hash, never the plain password', async () => {
    const stored = await Organizer.findOne({ email: ORGANIZER.email }).select('+passwordHash').lean();
    expect(stored.passwordHash).not.toBe(ORGANIZER.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  test('does not return the hash from normal queries', async () => {
    const organizer = await Organizer.findOne({ email: ORGANIZER.email }).lean();
    expect(organizer.passwordHash).toBeUndefined();
  });
});

describe('GET /api/auth/me', () => {
  test('returns the logged-in organizer', async () => {
    const res = await request(app).get('/api/auth/me').set(bearer(await loginToken()));
    expect(res.status).toBe(200);
    expect(res.body.organizer.email).toBe(ORGANIZER.email);
  });

  test('returns 401 without a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });
});

describe('organizer-only endpoints reject unauthenticated requests', () => {
  test('POST /api/events returns 401 and creates nothing', async () => {
    const res = await request(app).post('/api/events').send(validEvent());
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Authentication required');
    expect(await Event.countDocuments()).toBe(0);
  });

  test('PUT /api/events/:id returns 401 and changes nothing', async () => {
    const event = await insertEvent();
    const res = await request(app).put(`/api/events/${event._id}`).send(validEvent({ title: 'Hacked' }));
    expect(res.status).toBe(401);
    expect((await Event.findById(event._id)).title).toBe('Node Meetup');
  });

  test('DELETE /api/events/:id returns 401 and deletes nothing', async () => {
    const event = await insertEvent();
    const res = await request(app).delete(`/api/events/${event._id}`);
    expect(res.status).toBe(401);
    expect(await Event.exists({ _id: event._id })).toBeTruthy();
  });

  test('GET /api/events/:id/registrations returns 401 (it contains participant emails)', async () => {
    const event = await insertEvent();
    const res = await request(app).get(`/api/events/${event._id}/registrations`);
    expect(res.status).toBe(401);
  });

  test('returns 401, not 404, for organizer routes with an unknown id', async () => {
    const res = await request(app).delete(`/api/events/${new mongoose.Types.ObjectId()}`);
    expect(res.status).toBe(401);
  });
});

describe('invalid tokens are rejected with 401', () => {
  const post = (headers) => request(app).post('/api/events').set(headers).send(validEvent());

  test('a header that is not "Bearer <token>"', async () => {
    const token = await loginToken();
    expect((await post({ Authorization: token })).status).toBe(401);
    expect((await post({ Authorization: `Basic ${token}` })).status).toBe(401);
    expect((await post({ Authorization: 'Bearer' })).status).toBe(401);
  });

  test('a garbage token', async () => {
    const res = await post(bearer('not.a.jwt'));
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid token');
  });

  test('a token signed with a different secret', async () => {
    const organizer = await Organizer.findOne({ email: ORGANIZER.email });
    const forged = jwt.sign({ sub: organizer.id }, 'some-other-secret-that-is-32-characters-long');
    expect((await post(bearer(forged))).status).toBe(401);
  });

  test('an unsigned token (alg "none")', async () => {
    const organizer = await Organizer.findOne({ email: ORGANIZER.email });
    const unsigned = jwt.sign({ sub: organizer.id }, null, { algorithm: 'none' });
    expect((await post(bearer(unsigned))).status).toBe(401);
  });

  test('an expired token', async () => {
    const organizer = await Organizer.findOne({ email: ORGANIZER.email });
    const expired = jwt.sign({ sub: organizer.id, exp: Math.floor(Date.now() / 1000) - 60 }, SECRET);
    const res = await post(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/expired/i);
  });

  test('a valid token for an organizer that was deleted', async () => {
    const token = await loginToken();
    await Organizer.deleteMany({});
    expect((await post(bearer(token))).status).toBe(401);
  });
});

describe('authenticated organizers can manage events', () => {
  test('create, update, view registrations and delete', async () => {
    const auth = bearer(await loginToken());

    const created = await request(app).post('/api/events').set(auth).send(validEvent());
    expect(created.status).toBe(201);
    const id = created.body._id;

    const updated = await request(app).put(`/api/events/${id}`).set(auth).send(validEvent({ title: 'Renamed' }));
    expect(updated.status).toBe(200);
    expect(updated.body.title).toBe('Renamed');

    await request(app).post(`/api/events/${id}/register`).send({ name: 'Asha', email: 'asha@example.com' });
    const regs = await request(app).get(`/api/events/${id}/registrations`).set(auth);
    expect(regs.status).toBe(200);
    expect(regs.body).toHaveLength(1);

    const deleted = await request(app).delete(`/api/events/${id}`).set(auth);
    expect(deleted.status).toBe(200);
  });
});

describe('public endpoints stay open without a token', () => {
  test('list events, view an event, register and read stats', async () => {
    const event = await insertEvent();

    expect((await request(app).get('/api/events')).status).toBe(200);
    expect((await request(app).get(`/api/events/${event._id}`)).status).toBe(200);
    const reg = await request(app)
      .post(`/api/events/${event._id}/register`)
      .send({ name: 'Asha', email: 'asha@example.com' });
    expect(reg.status).toBe(201);
    expect((await request(app).get('/api/stats')).status).toBe(200);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

describe('JWT_SECRET configuration', () => {
  afterEach(() => {
    process.env.JWT_SECRET = SECRET;
  });

  test('a missing or too short secret is refused', () => {
    delete process.env.JWT_SECRET;
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
    process.env.JWT_SECRET = 'short';
    expect(() => getJwtSecret()).toThrow(/at least 32/);
  });
});
