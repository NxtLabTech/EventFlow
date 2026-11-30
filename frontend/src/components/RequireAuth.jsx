import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Loading from './Loading.jsx';

// Wraps organizer-only pages. Logged-out visitors are sent to /login and come back afterwards.
// This only hides UI: the API enforces access on its own.
export default function RequireAuth({ children }) {
  const { organizer, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <Loading />;
  if (!organizer) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
