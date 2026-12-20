import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ResetPasswordPage } from './ResetPassword';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  updateUser: vi.fn(),
  clearPasswordRecovery: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { updateUser: mocks.updateUser } },
}));

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({
      user: { id: 'user-id' },
      loading: false,
      passwordRecovery: true,
      clearPasswordRecovery: mocks.clearPasswordRecovery,
    });
  });
  afterEach(cleanup);

  it('updates the password only when the confirmation matches', async () => {
    mocks.updateUser.mockResolvedValue({ error: null });
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-secure-password' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'different-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
    expect((await screen.findByRole('alert')).textContent).toContain('The passwords do not match.');
    expect(mocks.updateUser).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-secure-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(mocks.updateUser).toHaveBeenCalledWith({ password: 'new-secure-password' });
      expect(mocks.clearPasswordRecovery).toHaveBeenCalledOnce();
    });
  });
});
