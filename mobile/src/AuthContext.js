import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, saveToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const reloadProfile = useCallback(async () => {
    const result = await api('/api/auth/profile');
    setUser(result.user);
    return result.user;
  }, []);

  useEffect(() => {
    let mounted = true;
    api('/api/auth/profile')
      .then(result => { if (mounted) setUser(result.user); })
      .catch(() => { if (mounted) { setUser(null); saveToken(null); } })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const result = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    await saveToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async payload => {
    const result = await api('/api/auth/register', { method: 'POST', body: payload });
    await saveToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* Clear the local session even if offline. */ }
    await saveToken(null);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, signIn, register, signOut, reloadProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
