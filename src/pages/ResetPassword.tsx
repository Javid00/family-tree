import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FamilyTreeIllustration } from '../components/FamilyTreeIllustration';
import { supabase } from '../lib/supabase';

export function ResetPasswordPage() {
  const { user, loading, passwordRecovery, clearPasswordRecovery } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      clearPasswordRecovery();
      navigate('/', { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update your password. Request a new reset link and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="loading">Loading…</div>;

  return (
    <main className="auth-page auth-page-family">
      <div className="auth-layout">
        <section className="auth-story">
          <p className="family-eyebrow">ROOTED IN YOUR STORY</p>
          <h2>Every branch begins with a story.</h2>
          <p>Choose a new password to get back to your family’s story.</p>
          <FamilyTreeIllustration className="auth-family-art" />
        </section>
        <section className="card auth-card">
          {user && passwordRecovery ? (
            <form onSubmit={submit}>
              <div className="auth-card-heading">
                <p className="family-eyebrow">ACCOUNT RECOVERY</p>
                <h1>Choose a new password</h1>
                <p>Use at least 12 characters.</p>
              </div>
              <label>
                New password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
              {error && <div role="alert" className="error">{error}</div>}
              <button className="primary" type="submit" disabled={submitting}>
                {submitting ? 'Updating…' : 'Update password'}
              </button>
            </form>
          ) : (
            <div className="auth-card-heading">
              <p className="family-eyebrow">ACCOUNT RECOVERY</p>
              <h1>Reset link unavailable</h1>
              <p>This link may have expired or already been used. Request a new password reset link to continue.</p>
              <Link to="/login">Return to sign in</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
