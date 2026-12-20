import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type AuthValue = {
  user: User | null;
  loading: boolean;
  member: boolean;
  admin: boolean;
  passwordRecovery: boolean;
  refresh: () => Promise<void>;
  clearPasswordRecovery: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  async function readClaims(currentUser: User) {
    setMember(currentUser.app_metadata?.member === true);
    setAdmin(currentUser.app_metadata?.admin === true);
  }

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      if (currentUser) await readClaims(currentUser);
      else {
        setMember(false);
        setAdmin(false);
      }
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') setPasswordRecovery(false);
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) await readClaims(currentUser);
      else {
        setMember(false);
        setAdmin(false);
      }
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function refresh() {
    await supabase.auth.refreshSession();
    const { data } = await supabase.auth.getUser();
    const currentUser = data.user;
    if (currentUser) {
      setUser(currentUser);
      await readClaims(currentUser);
    } else {
      setUser(null);
      setMember(false);
      setAdmin(false);
    }
  }

  function clearPasswordRecovery() {
    setPasswordRecovery(false);
  }

  return (
    <AuthContext.Provider value={{ user, loading, member, admin, passwordRecovery, refresh, clearPasswordRecovery }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
