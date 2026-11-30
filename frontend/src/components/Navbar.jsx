import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const linkClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-indigo-700 text-white' : 'text-indigo-100 hover:bg-indigo-500'
  }`;

export default function Navbar() {
  const { organizer, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/events');
  }

  return (
    <header className="bg-indigo-600 shadow">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <span className="text-lg font-bold text-white">EventFlow</span>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <NavLink to="/" end className={linkClass}>
            Dashboard
          </NavLink>
          <NavLink to="/events" end className={linkClass}>
            Events
          </NavLink>
          {organizer ? (
            <>
              <NavLink to="/events/new" className={linkClass}>
                New Event
              </NavLink>
              <span className="hidden px-2 text-sm text-indigo-100 sm:inline" title={organizer.email}>
                {organizer.name}
              </span>
              <button onClick={handleLogout} className="rounded-md px-3 py-2 text-sm font-medium text-indigo-100 hover:bg-indigo-500">
                Log out
              </button>
            </>
          ) : (
            <NavLink to="/login" className={linkClass}>
              Organizer login
            </NavLink>
          )}
        </div>
      </nav>
    </header>
  );
}
