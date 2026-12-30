import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import App from './App';

const mocks = vi.hoisted(() => ({
  createPerson: vi.fn(),
  subscribePeople: vi.fn(),
  renameTree: vi.fn(),
  removeTreeMember: vi.fn(),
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
  subscribePeople: mocks.subscribePeople,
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
  renameTree: mocks.renameTree,
  removeTreeMember: mocks.removeTreeMember,
  cancelTreeInvitation: vi.fn(),
  listEditHistory: vi.fn(async () => []),
  listPendingInvitations: vi.fn(async () => []),
  listTreeMembers: vi.fn(async () => [
    { user_id: 'user-1', email: 'person@example.test', role: 'owner' },
    { user_id: 'user-2', email: 'cousin@example.test', role: 'member' },
  ]),
  requestTreeAccess: vi.fn(),
  reviewCreationRequest: vi.fn(),
  reviewJoinRequest: vi.fn(),
}));
vi.mock('./components/TreeView', () => ({
  TreeView: ({ onSelect, centerRequest }: { onSelect: (id: string) => void; centerRequest: { id: string } | null }) => (
    <><button type="button" onClick={() => onSelect('person-1')}>Select person</button><span data-testid="center-request">{centerRequest?.id}</span></>
  ),
}));
vi.mock('./components/PersonPanel', () => ({ PersonPanel: () => null }));

describe('first person creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '#/';
    mocks.createPerson.mockResolvedValue({ id: 'person-1' });
    mocks.subscribePeople.mockImplementation(() => () => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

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

  it('lets an owner rename the selected tree', async () => {
    render(<App />);
    const input = await screen.findByLabelText('Tree name') as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('Family'));
    fireEvent.change(input, { target: { value: '  New name ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rename tree' }));
    await waitFor(() => expect(mocks.renameTree).toHaveBeenCalledWith('tree-1', 'New name'));
    await screen.findByText('Tree renamed.');
  });

  it('lets an owner remove another member after confirming', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove cousin@example.test' }));
    await waitFor(() => expect(mocks.removeTreeMember).toHaveBeenCalledWith('tree-1', 'user-2'));
    expect(screen.queryByRole('button', { name: 'Remove person@example.test' })).toBeNull();
  });

  it('requests a centered view when a person is selected on mobile', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    mocks.subscribePeople.mockImplementation((_treeId, onPeople) => {
      onPeople([{ id: 'person-1', name: 'Alex', parentIds: [], partnerIds: [], createdBy: 'user-1' }]);
      return () => undefined;
    });
    render(<App />);
    const treeTab = screen.getByRole('button', { name: 'Tree' });
    await waitFor(() => expect((treeTab as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(treeTab);
    fireEvent.click(await screen.findByRole('button', { name: 'Select person' }));
    expect(screen.getByTestId('center-request').textContent).toBe('person-1');
  });
});
