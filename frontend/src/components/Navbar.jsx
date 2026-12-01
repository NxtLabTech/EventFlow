import { NavLink } from 'react-router-dom';

const linkClass = ({ isActive }) =>
  `inline-flex items-center rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${
    isActive ? 'bg-indigo-700 text-white' : 'text-indigo-100 hover:bg-indigo-500'
  }`;

export default function Navbar() {
  return (
    <header className="bg-indigo-600 shadow">
      <nav aria-label="Primary" className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <span className="text-lg font-bold text-white">EventFlow</span>
        <div className="flex flex-wrap items-center gap-1">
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
      </nav>
    </header>
  );
}
