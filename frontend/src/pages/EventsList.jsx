
import { useState } from 'react';
import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch.js';
import { api } from '../api/client.js';
import EventCard from '../components/EventCard.jsx';
import Loading from '../components/Loading.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import EmptyState from '../components/EmptyState.jsx';

const filters = [
  { value: 'all', label: 'All Events' },
  { value: 'upcoming', label: 'Upcoming Events' },
  { value: 'past', label: 'Past Events' },
];

export default function EventsList() {
  const { data: events, loading, error, reload } = useFetch(() => api.listEvents());
  const [filter, setFilter] = useState('all');

  const today = new Date().toISOString().slice(0, 10);

  const filteredEvents = (events ?? []).filter((event) => {
    const eventDate = event.date.slice(0, 10);

    if (filter === 'upcoming') {
      return eventDate >= today;
    }

    if (filter === 'past') {
      return eventDate < today;
    }

    return true;
  });

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Events</h1>
        <Link to="/events/new" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          New Event
        </Link>
      </div>

      <div role="group" aria-label="Filter events" className="mb-6 flex flex-wrap gap-2">
        {filters.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`rounded-md px-4 py-2 text-sm font-medium ${
              filter === value
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <Loading />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}

      {events && events.length === 0 && (
        <EmptyState title="No events yet">
          <Link to="/events/new" className="text-indigo-600 underline">
            Create your first event
          </Link>
        </EmptyState>
      )}

      {events && events.length > 0 && filteredEvents.length === 0 && (
        <EmptyState title={filter === 'upcoming' ? 'No upcoming events' : 'No past events'}>
          No events match the selected filter.
        </EmptyState>
      )}

      {filteredEvents.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredEvents.map((e) => (
            <EventCard key={e._id} event={e} />
          ))}
        </div>
      )}
    </div>
  );
}
