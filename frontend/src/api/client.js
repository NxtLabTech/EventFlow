const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {}; // field -> message, from the backend validation
  }
}

// Organizer login token. Kept in localStorage so a page reload keeps the organizer logged in.
const TOKEN_KEY = 'eventflow.token';
let unauthorizedHandler = null;

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null; // storage unavailable (private mode, tests)
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

// Called when the server rejects our token (expired, revoked), so the UI can log out.
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?');
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
    // non-JSON response; handled below
  }

  if (res.status === 401 && token) {
    setToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok) {
    throw new ApiError(res.status, body?.error || `Request failed (${res.status})`, body?.details);
  }
  return body;
}

const send = (method, path, data) =>
  request(path, { method, body: data === undefined ? undefined : JSON.stringify(data) });

export const api = {
  login: (email, password) => send('POST', '/auth/login', { email, password }),
  me: () => request('/auth/me'),
  getStats: () => request('/stats'),
  listEvents: () => request('/events'),
  getEvent: (id) => request(`/events/${id}`),
  createEvent: (data) => send('POST', '/events', data),
  updateEvent: (id, data) => send('PUT', `/events/${id}`, data),
  deleteEvent: (id) => send('DELETE', `/events/${id}`),
  listRegistrations: (id) => request(`/events/${id}/registrations`),
  register: (id, data) => send('POST', `/events/${id}/register`, data),
};
