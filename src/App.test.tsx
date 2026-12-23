import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import App from './App';

const mocks = vi.hoisted(() => ({
  createPerson: vi.fn(),
  auth: { user: { id: 'user-1', email: 'person@example.test' }, admin: false, loading: false, passwordRecovery: false },
}));

vi.mock('./context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => mocks.auth,
}));
vi.mock('./lib/supabase', () => ({ supabase: { auth: { signOut: vi.fn() } }, getAuthRedirectUrl: vi.fn() }));
vi.mock('./lib/db', () => ({
  createPerson: mocks.createPerson,
  fetchPeople: vi.fn(),
  subscribePeople: vi.fn(() => () => undefined),
  validatePerson: vi.fn(() => null),
}));
vi.mock('./lib/trees', () => ({
  acceptTreeInvitation: vi.fn(),
  createTreeRequest: vi.fn(),
  inviteTreeMember: vi.fn(),
  listAvailableTrees: vi.fn(async () => []),
  listMyCreationRequests: vi.fn(async () => []),
  listMyInvitations: vi.fn(async () => []),
  listMyJoinRequests: vi.fn(async () => []),
  listMyTrees: vi.fn(async () => [{ id: 'tree-1', name: 'Family', role: 'owner' }]),
  listPendingCreationRequests: vi.fn(async () => []),
  listPendingJoinRequests: vi.fn(async () => []),
  requestTreeAccess: vi.fn(),
  reviewCreationRequest: vi.fn(),
  reviewJoinRequest: vi.fn(),
}));
vi.mock('./components/TreeView', () => ({ TreeView: () => null }));
vi.mock('./components/PersonPanel', () => ({ PersonPanel: () => null }));

describe('first person creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '#/';
    mocks.createPerson.mockResolvedValue({ id: 'person-1' });
  });
  afterEach(cleanup);

  it('requires and saves gender when adding the first person', async () => {
    render(<App />);
    const treeTab = screen.getByRole('button', { name: 'Tree' });
    await waitFor(() => expect((treeTab as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(treeTab);
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Alex' } });
    const gender = screen.getByLabelText('Gender') as HTMLSelectElement;
    expect(gender.required).toBe(true);

    fireEvent.submit(gender.closest('form')!);
    expect(screen.getByRole('alert').textContent).toContain('Gender is required.');
    expect(mocks.createPerson).not.toHaveBeenCalled();

    fireEvent.change(gender, { target: { value: 'female' } });
    fireEvent.submit(gender.closest('form')!);
    await waitFor(() => expect(mocks.createPerson).toHaveBeenCalledWith('tree-1', expect.objectContaining({
      firstName: 'Alex', gender: 'female',
    })));
    await waitFor(() => expect(gender.value).toBe(''));
  });
});
