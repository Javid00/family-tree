import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './Login';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  resend: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/supabase', () => ({
  getAuthRedirectUrl: vi.fn(() => 'https://family.example/'),
  supabase: {
    auth: {
      signUp: mocks.signUp,
      signInWithPassword: mocks.signInWithPassword,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      resend: mocks.resend,
    },
  },
}));

describe('LoginPage signup flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: null, loading: false });
  });
  afterEach(cleanup);

  it('explains existing accounts and supports requesting another verification email', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: { identities: [] }, session: null },
      error: null,
    });
    mocks.resend.mockResolvedValue({ data: {}, error: null });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'family@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'twelve-characters' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('may already have an account');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    await waitFor(() => {
      expect(mocks.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'family@example.com',
        options: { emailRedirectTo: 'https://family.example/' },
      });
      expect(screen.getByRole('status').textContent).toContain('Verification request submitted');
    });
  });

  it('sends a password reset email to the app redirect and avoids account enumeration', async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'family@example.com' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith('family@example.com', {
        redirectTo: 'https://family.example/',
      });
      expect(screen.getByRole('status').textContent).toContain('If an account exists');
    });
  });
});
