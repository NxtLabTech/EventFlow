import { Link, useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import useFetch from '../hooks/useFetch.js';
import { api } from '../api/client.js';
import Loading from '../components/Loading.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import RegistrationForm from '../components/RegistrationForm.jsx';
import RegistrationList from '../components/RegistrationList.jsx';
import NotFound from './NotFound.jsx';
import { formatDate } from '../utils/format.js';

export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [deleteError, setDeleteError] = useState(null);

  const event = useFetch(() => api.getEvent(id), [id]);
  const regs = useFetch(() => api.listRegistrations(id), [id]);

  if (event.loading) return <Loading />;
  if (event.error?.status === 404) return <NotFound message="Event not found" />;
  if (event.error) return <ErrorMessage message={event.error.message} onRetry={event.reload} />;

  const e = event.data;
  const isFull = e.registrationCount >= e.capacity;

  async function handleDelete() {
    if (!window.confirm(`Delete "${e.title}" and all its registrations?`)) return;
    try {
      await api.deleteEvent(id);
      navigate('/events');
    } catch (err) {
      setDeleteError(err.message);
    }
  }

  function handleRegistered() {
    event.reload();
    regs.reload();
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="min-w-0 break-words text-xl font-bold sm:text-2xl">{e.title}</h1>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Link
              to={`/events/${id}/edit`}
              className="inline-flex flex-1 items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 sm:flex-none sm:py-1.5"
            >
              Edit
            </Link>
            <button
              onClick={handleDelete}
              className="inline-flex flex-1 items-center justify-center rounded-md border border-red-300 px-3 py-2 text-sm text-red-600 hover:bg-red-50 sm:flex-none sm:py-1.5"
            >
              Delete
            </button>
          </div>
        </div>
        {deleteError && <div className="mt-3"><ErrorMessage message={deleteError} /></div>}
        <p className="mt-3 break-words text-slate-600">{e.description || 'No description provided.'}</p>
        <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div className="min-w-0 break-words"><dt className="inline font-medium">Date: </dt><dd className="inline">{formatDate(e.date)}</dd></div>
          <div className="min-w-0 break-words"><dt className="inline font-medium">Time: </dt><dd className="inline">{e.time}</dd></div>
          <div className="min-w-0 break-words"><dt className="inline font-medium">Location: </dt><dd className="inline">{e.location}</dd></div>
          <div className="min-w-0 break-words"><dt className="inline font-medium">Organizer: </dt><dd className="inline">{e.organizer}</dd></div>
          <div className="min-w-0 break-words">
            <dt className="inline font-medium">Registrations: </dt>
            <dd className="inline">{e.registrationCount} / {e.capacity}{isFull && ' (full)'}</dd>
          </div>
        </dl>
      </section>

      <RegistrationForm eventId={id} disabled={isFull} onRegistered={handleRegistered} />
      {isFull && <p className="text-sm text-amber-700">This event is full. Registration is closed.</p>}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Registered participants</h2>
        {regs.loading && <Loading />}
        {regs.error && <ErrorMessage message={regs.error.message} onRetry={regs.reload} />}
        {regs.data && <RegistrationList registrations={regs.data} />}
      </section>
    </div>
  );
}
