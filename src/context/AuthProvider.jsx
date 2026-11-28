import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/apiClient.js';
import { authService } from '../services/authService.js';
import { AuthContext } from './AuthContext.js';
import { SESSION_KEY, restoreSession } from '../utils/auth.js';

export default function AuthProvider({ children, service = authService, client = apiClient }) {
  const [session, setSession] = useState(() => {
    try { const restored = restoreSession(window.sessionStorage); return restored ? { ...restored, controller: new AbortController() } : null; }
    catch { return null; }
  });
  const [message, setMessage] = useState('');
  const current = useRef(session);
  const generation = useRef(0);
  const logout = useCallback((reason = '') => {
    generation.current++;
    current.current?.controller.abort();
    current.current = null;
    try { window.sessionStorage.removeItem(SESSION_KEY); } catch { /* In-memory logout still applies. */ }
    setSession(null);
    setMessage(reason);
  }, []);
  useEffect(() => {
    client.setAccessTokenProvider(() => current.current?.expiresAt > Date.now() ? current.current.token : null);
    client.setUnauthorizedHandler(() => logout('Your session is no longer valid. Please sign in again.'));
    return () => { client.setAccessTokenProvider(() => null); client.setUnauthorizedHandler(null); };
  }, [client, logout]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => logout('Your session expired. Please sign in again.'), Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [session, logout]);
  async function login(values, options) {
    const attempt = generation.current;
    const next = { ...await service.login(values, options), controller: new AbortController() };
    if (attempt !== generation.current || options?.signal?.aborted) return;
    // Session-scoped persistence: no password storage or long-lived refresh token.
    try { window.sessionStorage.setItem(SESSION_KEY, next.token); } catch { /* Keep the session in memory. */ }
    current.current = next;
    setMessage('');
    setSession(next);
    return next;
  }
  return <AuthContext.Provider value={{ session, user: session?.user ?? null, signal: session?.controller.signal, message, login, logout,
    register: service.register, forgotPassword: service.forgotPassword, resetPassword: service.resetPassword }}>{children}</AuthContext.Provider>;
}
