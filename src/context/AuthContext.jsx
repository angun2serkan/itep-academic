import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { auth as authApi, usage as usageApi } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [anonUsage, setAnonUsage] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [{ user }, status] = await Promise.all([
        authApi.me(),
        usageApi.status().catch(() => null),
      ]);
      setUser(user);
      setAnonUsage(!user && status?.mode === 'anon' ? status : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const res = await authApi.login(email, password);
    setUser(res.user);
    setAnonUsage(null);
    return res;
  }, []);

  const signup = useCallback(async (email, password) => {
    const res = await authApi.signup(email, password);
    if (res?.user) {
      setUser(res.user);
      setAnonUsage(null);
    }
    return res;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    await refresh();
  }, [refresh]);

  const setCredits = useCallback((credits) => {
    setUser((prev) => (prev ? { ...prev, credits } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, anonUsage, login, signup, logout, refresh, setCredits }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
