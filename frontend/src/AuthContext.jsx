import React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, saveToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return null; }
    try {
      const result = await api('/api/auth/profile');
      setUser(result.user);
      return result.user;
    } catch {
      saveToken(null);
      setUser(null);
      return null;
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const signIn = useCallback(async (email, password) => {
    const result = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    saveToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const result = await api('/api/auth/register', { method: 'POST', body: { name, email, password } });
    saveToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    try { if (getToken()) await api('/api/auth/logout', { method: 'POST' }); }
    finally { saveToken(null); setUser(null); }
  }, []);

  const value = useMemo(() => ({ user, ready, signIn, register, signOut, refresh }), [user, ready, signIn, register, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
