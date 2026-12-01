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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const event = useFetch(() => api.getEvent(id), [id]);
  const regs = useFetch(() => api.listRegistrations(id), [id]);

  if (event.loading) return <Loading />;
  if (event.error?.status === 404) return <NotFound message="Event not found" />;
  if (event.error) return <ErrorMessage message={event.error.message} onRetry={event.reload} />;

  const e = event.data;
  const isFull = e.registrationCount >= e.capacity;

  async function handleConfirmDelete() {
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.deleteEvent(id);
      navigate('/events', { state: { message: 'Event deleted successfully.' } });
    } catch (err) {
      setDeleteError(err.message);
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  function handleRegistered() {
    event.reload();
    regs.reload();
  }

  return (
    <div className="space-y-8">
      <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{e.title}</h1>
          <div className="flex gap-2">
            <Link to={`/events/${id}/edit`} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
              Edit
            </Link>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setConfirmingDelete(true);
              }}
              className="rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </div>
        {confirmingDelete && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-4"
          >
            <p id="delete-confirm-title" className="text-sm font-medium text-red-900">
              Are you sure you want to delete this event?
            </p>
            <p className="mt-1 text-xs text-red-700">
              Deleting &ldquo;{e.title}&rdquo; will permanently remove the event and all its registrations.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {deleteError && <div className="mt-3"><ErrorMessage message={deleteError} /></div>}
        <p className="mt-3 text-slate-600">{e.description || 'No description provided.'}</p>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="inline font-medium">Date: </dt><dd className="inline">{formatDate(e.date)}</dd></div>
          <div><dt className="inline font-medium">Time: </dt><dd className="inline">{e.time}</dd></div>
          <div><dt className="inline font-medium">Location: </dt><dd className="inline">{e.location}</dd></div>
          <div><dt className="inline font-medium">Organizer: </dt><dd className="inline">{e.organizer}</dd></div>
          <div>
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
