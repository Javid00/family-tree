import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { claimMembership } from '../lib/db';

export function JoinPage() {
  const { user, member, refresh } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  if (!user) return <Navigate to="/login" replace />;
  if (member) return <Navigate to="/" replace />;

  async function resend() {
    setError('');
    try {
      await sendEmailVerification(user!);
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
      if (!auth.currentUser?.emailVerified) {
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
        <p>Email verification: <strong>{user.emailVerified ? 'verified' : 'not verified'}</strong></p>
        {error && <div role="alert" className="error">{error}</div>}
        {message && <div className="notice">{message}</div>}
        <button type="button" onClick={resend}>Resend verification</button>
        <button type="button" className="primary" onClick={activate}>Activate access</button>
        <button type="button" onClick={() => signOut(auth)}>Sign out</button>
      </section>
    </main>
  );
}
