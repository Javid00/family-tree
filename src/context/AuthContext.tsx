import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, reload, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';

type AuthValue = {
  user: User | null;
  loading: boolean;
  member: boolean;
  admin: boolean;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState(false);
  const [admin, setAdmin] = useState(false);

  async function readClaims(currentUser: User) {
    const result = await currentUser.getIdTokenResult();
    setMember(result.claims.member === true);
    setAdmin(result.claims.admin === true);
  }

  useEffect(() => onAuthStateChanged(auth, async (currentUser) => {
    setUser(currentUser);
    if (currentUser) await readClaims(currentUser);
    else {
      setMember(false);
      setAdmin(false);
    }
    setLoading(false);
  }), []);

  async function refresh() {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    await readClaims(auth.currentUser);
  }

  return <AuthContext.Provider value={{ user, loading, member, admin, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
