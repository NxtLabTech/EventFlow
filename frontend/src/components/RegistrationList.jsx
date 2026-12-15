import EmptyState from './EmptyState.jsx';

export default function RegistrationList({ registrations }) {
  if (registrations.length === 0) {
    return <EmptyState title="No registrations yet" />;
  }

  return (
    <div>
      <ul className="space-y-3 sm:hidden" aria-label="Registered participants">
        {registrations.map((r) => (
          <li key={r._id} className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <dl className="space-y-2 text-sm">
              <div className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Name</dt>
                <dd className="mt-0.5 break-words font-medium text-slate-900">{r.name}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Email</dt>
                <dd className="mt-0.5 break-all text-slate-700">{r.email}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Registered</dt>
                <dd className="mt-0.5 break-words text-slate-600">{new Date(r.registeredAt).toLocaleString()}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-xs sm:block">
        <table className="min-w-full text-left text-sm">
          <caption className="sr-only">Registered participants</caption>
          <thead className="border-b border-slate-200/80 bg-slate-50/60 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th scope="col" className="px-5 py-3">Name</th>
              <th scope="col" className="px-5 py-3">Email</th>
              <th scope="col" className="px-5 py-3">Registered</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {registrations.map((r) => (
              <tr key={r._id}>
                <td className="break-words px-5 py-3.5 font-medium text-slate-900">{r.name}</td>
                <td className="break-all px-5 py-3.5 text-slate-600">{r.email}</td>
                <td className="break-words px-5 py-3.5 text-slate-500">{new Date(r.registeredAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
