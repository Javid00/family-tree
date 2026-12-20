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
  const [activating, setActivating] = useState(false);
  const [resending, setResending] = useState(false);
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin) return <Navigate to="/" replace />;

  async function resend() {
    if (resending) return;
    setError('');
    setMessage('');
    setResending(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: user!.email!,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (resendError) throw resendError;
      setMessage('Verification request submitted. Check your inbox and spam; delivery may be rate-limited.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  }

  async function activate() {
    if (activating) return;
    setError('');
    setMessage('');
    setActivating(true);
    try {
      await refresh();
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!data.user?.email_confirmed_at) {
        setError('Verify your email first.');
        return;
      }
      await claimMembership();
      await refresh();
      const { data: refreshed, error: refreshedUserError } = await supabase.auth.getUser();
      if (refreshedUserError) throw refreshedUserError;
      if (refreshed.user?.app_metadata?.admin !== true) {
        setError('Access was claimed, but this invitation did not grant platform-admin access. The project owner must check the invite.');
        return;
      }
      navigate('/');
    } catch (caught) {
      setError(caught instanceof Error ? `Activation failed: ${caught.message}` : 'Activation failed. Please try again.');
    } finally {
      setActivating(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="card auth-card">
        <h1>Activate access</h1>
        <p>Signed in as {user.email}</p>
        <p>Email verification: <strong>{user.email_confirmed_at ? 'verified' : 'not verified'}</strong></p>
        {error && <div role="alert" className="error">{error}</div>}
        {message && <div role="status" aria-live="polite" className="notice">{message}</div>}
        <button type="button" onClick={() => void resend()} disabled={resending}>
          {resending ? 'Sending…' : 'Resend verification'}
        </button>
        {activating && <div role="status" aria-live="polite">Activating access…</div>}
        <button type="button" className="primary" onClick={activate} disabled={activating}>
          {activating ? 'Activating…' : 'Activate access'}
        </button>
        <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </section>
    </main>
  );
}
