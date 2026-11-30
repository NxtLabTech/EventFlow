import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, onUnauthorized, setToken } from '../api/client.js';

// Logged-out defaults, also used when a component renders without <AuthProvider> (e.g. in tests)
export const AuthContext = createContext({
  organizer: null,
  ready: true,
  login: async () => {
    throw new Error('AuthProvider is missing');
  },
  logout: () => {},
});

export function AuthProvider({ children }) {
  const [organizer, setOrganizer] = useState(null);
  // With a stored token we must ask the server whether it is still valid before rendering
  // protected pages; without one we already know the user is logged out.
  const [ready, setReady] = useState(() => !getToken());

  const logout = useCallback(() => {
    setToken(null);
    setOrganizer(null);
  }, []);

  useEffect(() => {
    onUnauthorized(() => setOrganizer(null));
    return () => onUnauthorized(null);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    api
      .me()
      .then((body) => !cancelled && setOrganizer(body.organizer))
      .catch(() => !cancelled && setToken(null))
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const body = await api.login(email, password);
    setToken(body.token);
    setOrganizer(body.organizer);
    return body.organizer;
  }, []);

  const value = useMemo(() => ({ organizer, ready, login, logout }), [organizer, ready, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
