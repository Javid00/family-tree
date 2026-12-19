import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { claimMembership } from '../lib/db';

export function JoinPage() {
  const { user, admin, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin) return <Navigate to="/" replace />;

  async function resend() {
    setError('');
    try {
      await supabase.auth.resend({
        type: 'signup',
        email: user!.email!,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      setMessage('Verification email sent.');
    } catch {
      setError('Unable to resend verification email.');
    }
  }

  async function activate() {
    setError('');
    setMessage('');
    try {
      await refresh();
      const { data } = await supabase.auth.getUser();
      if (!data.user?.email_confirmed_at) {
        setError('Verify your email first.');
        return;
      }
      await claimMembership();
      await refresh();
      navigate('/');
    } catch {
      setError('Activation unavailable. Make sure you were invited and try again.');
    }
  }

  return (
    <main className="auth-page">
      <section className="card auth-card">
        <h1>Activate access</h1>
        <p>Signed in as {user.email}</p>
        <p>Email verification: <strong>{user.email_confirmed_at ? 'verified' : 'not verified'}</strong></p>
        {error && <div role="alert" className="error">{error}</div>}
        {message && <div className="notice">{message}</div>}
        <button type="button" onClick={resend}>Resend verification</button>
        <button type="button" className="primary" onClick={activate}>Activate access</button>
        <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </section>
    </main>
  );
}
