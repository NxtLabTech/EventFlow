const BASE_URL = import.meta.env.VITE_API_URL || '/api';
const ORGANIZER_TOKEN_KEY = 'eventflow-organizer-token';

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {}; // field -> message, from the backend validation
  }
}

async function request(path, options = {}) {
  const { token, ...fetchOptions } = options;
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...fetchOptions.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?');
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
    // non-JSON response; handled below
  }

  if (!res.ok) {
    throw new ApiError(res.status, body?.error || `Request failed (${res.status})`, body?.details);
  }
  return body;
}

const send = (method, path, data) =>
  request(path, { method, body: data === undefined ? undefined : JSON.stringify(data) });
const organizerRequest = (path, options = {}) =>
  request(path, { ...options, token: sessionStorage.getItem(ORGANIZER_TOKEN_KEY) });

export const api = {
  getStats: () => request('/stats'),
  listEvents: () => request('/events'),
  getEvent: (id) => request(`/events/${id}`),
  authenticateOrganizer: async (token) => {
    const result = await request('/auth/organizer', { method: 'POST', token });
    sessionStorage.setItem(ORGANIZER_TOKEN_KEY, token);
    return result;
  },
  isOrganizerAuthenticated: () => Boolean(sessionStorage.getItem(ORGANIZER_TOKEN_KEY)),
  clearOrganizerToken: () => sessionStorage.removeItem(ORGANIZER_TOKEN_KEY),
  createEvent: (data) => organizerRequest('/events', sendOptions('POST', data)),
  updateEvent: (id, data) => organizerRequest(`/events/${id}`, sendOptions('PUT', data)),
  deleteEvent: (id) => organizerRequest(`/events/${id}`, { method: 'DELETE' }),
  listRegistrations: (id) => organizerRequest(`/events/${id}/registrations`),
  register: (id, data) => send('POST', `/events/${id}/register`, data),
};

function sendOptions(method, data) {
  return { method, body: data === undefined ? undefined : JSON.stringify(data) };
}
