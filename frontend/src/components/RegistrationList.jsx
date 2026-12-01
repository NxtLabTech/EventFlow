import EmptyState from './EmptyState.jsx';

export default function RegistrationList({ registrations }) {
  if (registrations.length === 0) {
    return <EmptyState title="No registrations yet" />;
  }
  return (
    <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
      <table className="min-w-full text-left text-sm">
        <thead className="hidden border-b border-slate-200 text-slate-500 sm:table-header-group">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">Email</th>
            <th className="px-4 py-2 font-medium">Registered</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 sm:divide-y-0">
          {registrations.map((r) => (
            <tr key={r._id} className="block p-4 sm:table-row sm:border-b sm:border-slate-100 sm:p-0 sm:last:border-0">
              <td className="block break-words font-medium text-slate-900 sm:table-cell sm:px-4 sm:py-2 sm:font-normal">{r.name}</td>
              <td className="block break-all text-slate-600 sm:table-cell sm:px-4 sm:py-2 sm:text-inherit">{r.email}</td>
              <td className="block text-xs text-slate-500 sm:table-cell sm:px-4 sm:py-2 sm:text-sm sm:text-inherit">
                {new Date(r.registeredAt).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
