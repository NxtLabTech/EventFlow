import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, getToken, setToken } from '../api/client.js';
import { AuthContext, AuthProvider } from '../context/AuthContext.jsx';
import RequireAuth from '../components/RequireAuth.jsx';
import Navbar from '../components/Navbar.jsx';
import Login from '../pages/Login.jsx';
import EventDetails from '../pages/EventDetails.jsx';
import EventsList from '../pages/EventsList.jsx';

const ORGANIZER = { _id: 'o1', name: 'Priya', email: 'priya@example.com' };
const loggedOut = { organizer: null, ready: true, login: vi.fn(), logout: vi.fn() };
const loggedIn = { ...loggedOut, organizer: ORGANIZER };

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('api client', () => {
  test('sends the stored token as a Bearer header', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, []));
    setToken('abc.def.ghi');
    await api.listEvents();
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer abc.def.ghi');
  });

  test('sends no Authorization header when logged out', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, []));
    await api.listEvents();
    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  test('forgets the token when the server answers 401', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(401, { error: 'Session expired, please log in again' }));
    setToken('expired');
    await expect(api.createEvent({})).rejects.toMatchObject({ status: 401 });
    expect(getToken()).toBeNull();
  });
});

describe('RequireAuth', () => {
  function renderAt(auth) {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/events/new']}>
          <Routes>
            <Route path="/events/new" element={<RequireAuth><p>secret form</p></RequireAuth>} />
            <Route path="/login" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
  }

  test('redirects logged-out visitors to /login', () => {
    renderAt(loggedOut);
    expect(screen.queryByText('secret form')).not.toBeInTheDocument();
    expect(screen.getByTestId('path')).toHaveTextContent('/login');
  });

  test('renders the page for a logged-in organizer', () => {
    renderAt(loggedIn);
    expect(screen.getByText('secret form')).toBeInTheDocument();
  });

  test('waits while a stored token is being checked', () => {
    renderAt({ ...loggedOut, ready: false });
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });
});

describe('Login page', () => {
  function renderLogin(from = '/events/new') {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
  }

  async function fillAndSubmit(email, password) {
    await userEvent.type(screen.getByLabelText('Email'), email);
    await userEvent.type(screen.getByLabelText('Password'), password);
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  }

  test('logs in, stores the token and returns to the requested page', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, { token: 'tok123', organizer: ORGANIZER }));
    renderLogin('/events/new');
    await fillAndSubmit('priya@example.com', 'secret password');

    expect(await screen.findByTestId('path')).toHaveTextContent('/events/new');
    expect(getToken()).toBe('tok123');
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(opts.body)).toEqual({ email: 'priya@example.com', password: 'secret password' });
  });

  test('shows the server error for wrong credentials and stays logged out', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(401, { error: 'Invalid email or password' }));
    renderLogin();
    await fillAndSubmit('priya@example.com', 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(getToken()).toBeNull();
  });

  test('validates empty fields without calling the API', async () => {
    globalThis.fetch = vi.fn();
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('ignores a redirect target that is not an in-app path', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, { token: 't', organizer: ORGANIZER }));
    renderLogin('//evil.example.com');
    await fillAndSubmit('priya@example.com', 'secret password');
    expect(await screen.findByTestId('path')).toHaveTextContent('/events');
  });
});

describe('AuthProvider', () => {
  test('restores the session from a stored token', async () => {
    setToken('stored');
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, { organizer: ORGANIZER }));
    render(
      <AuthProvider>
        <MemoryRouter><Navbar /></MemoryRouter>
      </AuthProvider>
    );
    expect(await screen.findByText('Priya')).toBeInTheDocument();
    expect(fetch.mock.calls[0][0]).toMatch(/\/auth\/me$/);
  });

  test('drops a stored token the server no longer accepts', async () => {
    setToken('revoked');
    globalThis.fetch = vi.fn().mockResolvedValue(json(401, { error: 'Invalid token' }));
    render(
      <AuthProvider>
        <MemoryRouter><Navbar /></MemoryRouter>
      </AuthProvider>
    );
    expect(await screen.findByRole('link', { name: 'Organizer login' })).toBeInTheDocument();
    await waitFor(() => expect(getToken()).toBeNull());
  });
});

describe('Navbar', () => {
  test('shows the login link and hides New Event when logged out', () => {
    render(
      <AuthContext.Provider value={loggedOut}>
        <MemoryRouter><Navbar /></MemoryRouter>
      </AuthContext.Provider>
    );
    expect(screen.getByRole('link', { name: 'Organizer login' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New Event' })).not.toBeInTheDocument();
  });

  test('shows New Event and logs out for an organizer', async () => {
    const logout = vi.fn();
    render(
      <AuthContext.Provider value={{ ...loggedIn, logout }}>
        <MemoryRouter><Navbar /></MemoryRouter>
      </AuthContext.Provider>
    );
    expect(screen.getByRole('link', { name: 'New Event' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(logout).toHaveBeenCalled();
  });
});

describe('organizer-only UI on public pages', () => {
  const event = { _id: 'e1', title: 'Node Meetup', description: '', date: '2099-01-15T00:00:00.000Z', time: '18:30', location: 'L', organizer: 'O', capacity: 5, registrationCount: 0 };

  test('EventDetails hides Edit, Delete and the participant list from visitors', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, event));
    render(
      <AuthContext.Provider value={loggedOut}>
        <MemoryRouter initialEntries={['/events/e1']}>
          <Routes><Route path="/events/:id" element={<EventDetails />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(await screen.findByText('Node Meetup')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByText('Registered participants')).not.toBeInTheDocument();
    // Visitors can still register
    expect(screen.getByRole('button', { name: 'Register' })).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/registrations'))).toBe(false);
  });

  test('EventsList shows New Event only to organizers', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json(200, []));
    const { unmount } = render(
      <AuthContext.Provider value={loggedOut}>
        <MemoryRouter><EventsList /></MemoryRouter>
      </AuthContext.Provider>
    );
    expect(await screen.findByText('No events yet')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New Event' })).not.toBeInTheDocument();
    unmount();

    render(
      <AuthContext.Provider value={loggedIn}>
        <MemoryRouter><EventsList /></MemoryRouter>
      </AuthContext.Provider>
    );
    expect(await screen.findByRole('link', { name: 'New Event' })).toBeInTheDocument();
  });
});
