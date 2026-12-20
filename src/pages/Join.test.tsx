import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { JoinPage } from './Join';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  claimMembership: vi.fn(),
  getUser: vi.fn(),
  resend: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/supabase', () => ({
  getAuthRedirectUrl: vi.fn(() => 'https://example.com/'),
  supabase: { auth: { getUser: mocks.getUser, resend: mocks.resend, signOut: vi.fn() } },
}));
vi.mock('../lib/db', () => ({ claimMembership: mocks.claimMembership }));

function renderJoinPage() {
  return render(
    <MemoryRouter initialEntries={['/join']}>
      <Routes>
        <Route path="/join" element={<JoinPage />} />
        <Route path="/login" element={<div>Login route</div>} />
        <Route path="/" element={<div>Home route</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('JoinPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('waits for auth restoration before redirecting', () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      admin: false,
      loading: true,
      refresh: vi.fn(),
    });

    renderJoinPage();

    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('Login route')).toBeNull();
  });

  it('keeps activation available to a member who is not a platform admin', () => {
    mocks.useAuth.mockReturnValue({
      user: { email: 'member@example.com', email_confirmed_at: '2026-01-01' },
      member: true,
      admin: false,
      loading: false,
      refresh: vi.fn(),
    });

    renderJoinPage();

    expect(screen.getByRole('button', { name: 'Activate access' })).toBeTruthy();
  });

  it('surfaces verification resend failures instead of reporting success', async () => {
    mocks.useAuth.mockReturnValue({
      user: { email: 'member@example.com', email_confirmed_at: null },
      member: false,
      admin: false,
      loading: false,
      refresh: vi.fn(),
    });
    mocks.resend.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error('Email rate limit exceeded'),
    });

    renderJoinPage();
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Email rate limit exceeded');
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows progress and the activation failure', async () => {
    mocks.useAuth.mockReturnValue({
      user: { email: 'member@example.com', email_confirmed_at: '2026-01-01' },
      member: true,
      admin: false,
      loading: false,
      refresh: vi.fn(),
    });
    mocks.getUser.mockResolvedValue({
      data: { user: { email_confirmed_at: '2026-01-01' } },
      error: null,
    });
    let rejectClaim: (error: Error) => void = () => {};
    mocks.claimMembership.mockImplementation(() => new Promise((_, reject) => {
      rejectClaim = reject;
    }));

    renderJoinPage();
    const button = screen.getByRole('button', { name: 'Activate access' });
    fireEvent.click(button);
    await waitFor(() => {
      expect(mocks.claimMembership).toHaveBeenCalled();
    });

    expect(screen.getByRole('status').textContent).toBe('Activating access…');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    rejectClaim(new Error('No matching invite'));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('No matching invite');
    });
  });
});
