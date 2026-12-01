import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch.js';
import { api } from '../api/client.js';
import EventCard from '../components/EventCard.jsx';
import Loading from '../components/Loading.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function EventsList() {
  const [query, setQuery] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchTerm('');
      return;
    }
    const timer = setTimeout(() => setSearchTerm(trimmed), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: events, loading, error, reload } = useFetch(() => api.listEvents(searchTerm), [searchTerm]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Events</h1>
        <Link to="/events/new" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          New Event
        </Link>
      </div>
      <div className="mb-6 flex items-center gap-2">
        <input
          type="search"
          aria-label="Search events"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search events..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:max-w-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
        )}
      </div>
      {loading && <Loading />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {events && events.length === 0 && (
        searchTerm ? (
          <EmptyState title={`No events match "${searchTerm}"`}>
            <button type="button" onClick={() => setQuery('')} className="text-indigo-600 underline">
              Clear search
            </button>
          </EmptyState>
        ) : (
          <EmptyState title="No events yet">
            <Link to="/events/new" className="text-indigo-600 underline">
              Create your first event
            </Link>
          </EmptyState>
        )
      )}
      {events && events.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e) => (
            <EventCard key={e._id} event={e} />
          ))}
        </div>
      )}
    </div>
  );
}
