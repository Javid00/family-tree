import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { FamilyTreeIllustration } from '../components/FamilyTreeIllustration';

export function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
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
        if (data.user) {
          setMessage('Account created. Check your email for a verification link.');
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
    } catch {
      setError('Unable to continue. Check your details and try again.');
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
          {message && <div className="notice">{message}</div>}
          <button className="primary" type="submit">{mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
      </div>
    </main>
  );
}
