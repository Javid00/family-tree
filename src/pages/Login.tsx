import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { FamilyTreeIllustration } from '../components/FamilyTreeIllustration';

export function LoginPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  if (loading) return <div className="loading">Loading…</div>;
  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (mode === 'signup' && password.length < 12) {
        setError('Password must be at least 12 characters.');
        return;
      }
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getAuthRedirectUrl() },
        });
        if (error) throw error;
        if (!data.user) throw new Error('Supabase did not return an account. Please try again.');
        if (data.user.identities?.length === 0) {
          setMessage('This email may already have an account. Try signing in, or request another verification email below.');
        } else {
          setMessage('Signup request accepted. Check your inbox and spam. If no email arrives, use Resend verification below.');
        }
        if (data.session) navigate('/');
        return;
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      navigate('/');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to continue. Check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    if (submitting || !email.trim()) return;
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) throw error;
      setMessage('Verification request submitted. Check your inbox and spam; email delivery is rate-limited.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to request a verification email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page auth-page-family">
      <div className="auth-layout">
        <section className="auth-story">
          <p className="family-eyebrow">ROOTED IN YOUR STORY</p>
          <h2>Every branch begins with a story.</h2>
          <p>Bring generations together and keep the people, memories, and connections that make your family yours.</p>
          <FamilyTreeIllustration className="auth-family-art" />
        </section>
        <form className="card auth-card" onSubmit={submit}>
          <div className="auth-card-heading">
            <p className="family-eyebrow">{mode === 'signin' ? 'WELCOME BACK' : 'GROW YOUR FAMILY TREE'}</p>
            <h1>Family Tree</h1>
            <p>One place for your family’s story.</p>
          </div>
          <div className="segmented" aria-label="Account mode">
            <button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => setMode('signin')}>Sign in</button>
            <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Create account</button>
          </div>
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'signup' ? 12 : 1} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>
          {error && <div role="alert" className="error">{error}</div>}
          {message && <div role="status" aria-live="polite" className="notice">{message}</div>}
          <button className="primary" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
          {mode === 'signup' && (
            <button type="button" onClick={() => void resendVerification()} disabled={submitting || !email.trim()}>
              Resend verification email
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
