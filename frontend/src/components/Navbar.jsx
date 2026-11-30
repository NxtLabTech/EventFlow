import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { api } from '../api/client.js';

const linkClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-indigo-700 text-white' : 'text-indigo-100 hover:bg-indigo-500'
  }`;

export default function Navbar({ onAuthenticationChange = () => {} }) {
  const [authenticated, setAuthenticated] = useState(api.isOrganizerAuthenticated());
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.authenticateOrganizer(token);
      setAuthenticated(true);
      setToken('');
      onAuthenticationChange();
    } catch (authError) {
      setError(authError.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSignOut() {
    api.clearOrganizerToken();
    setAuthenticated(false);
    onAuthenticationChange();
  }

  return (
    <header className="bg-indigo-600 shadow">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="text-lg font-bold text-white">EventFlow</span>
        <div className="flex gap-1">
          <NavLink to="/" end className={linkClass}>
            Dashboard
          </NavLink>
          <NavLink to="/events" end className={linkClass}>
            Events
          </NavLink>
          <NavLink to="/events/new" className={linkClass}>
            New Event
          </NavLink>
        </div>
        {authenticated ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-md bg-indigo-800 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-900"
          >
            Organizer sign out
          </button>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor="organizer-token" className="sr-only">Organizer token</label>
            <input
              id="organizer-token"
              type="password"
              autoComplete="current-password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Organizer token"
              required
              className="w-40 rounded-md px-2 py-2 text-sm text-slate-900"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-indigo-800 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-900 disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Organizer sign in'}
            </button>
            {error && <span role="alert" className="text-sm text-white">{error}</span>}
          </form>
        )}
      </nav>
    </header>
  );
}
