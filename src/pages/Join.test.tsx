import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { JoinPage } from './Join';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/supabase', () => ({
  getAuthRedirectUrl: vi.fn(() => 'https://example.com/'),
  supabase: { auth: { resend: vi.fn(), signOut: vi.fn() } },
}));
vi.mock('../lib/db', () => ({ claimMembership: vi.fn() }));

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
});
