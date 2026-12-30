import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '../types';
import { PersonPanel } from './PersonPanel';

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), createPerson: vi.fn(), addLink: vi.fn() }));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/db', () => ({
  validatePerson: vi.fn(() => null),
  validatePhoto: vi.fn(),
  createPerson: mocks.createPerson,
  uploadPhoto: vi.fn(),
  addLink: mocks.addLink,
  removeLink: vi.fn(),
  updatePersonDetails: vi.fn(),
  deletePerson: vi.fn(),
}));

const person: Person = {
  id: 'person-id',
  name: 'Taylor Relative',
  firstName: 'Taylor',
  lastName: 'Relative',
  parentIds: [],
  partnerIds: [],
  createdBy: 'another-user',
};

describe('PersonPanel member profile permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: 'tree-member' }, admin: false });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lets a non-admin tree member edit another member’s person profile without granting deletion', () => {
    render(
      <PersonPanel
        person={person}
        people={[person]}
        treeId="tree-id"
        canManageTree={false}
        onPeopleChanged={async () => true}
        onClose={() => undefined}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit person' }));
    expect(screen.getByLabelText('First name')).toBeTruthy();
    expect((screen.getByLabelText('Gender') as HTMLSelectElement).required).toBe(false);
    expect(screen.queryByRole('button', { name: 'Delete person' })).toBeNull();
  });

  it('requires and saves gender when creating a relative', async () => {
    mocks.createPerson.mockResolvedValue({ ...person, id: 'new-person', name: 'Alex Relative', gender: 'other' });
    mocks.addLink.mockResolvedValue(undefined);
    render(<PersonPanel
      person={person}
      people={[person]}
      treeId="tree-id"
      canManageTree={false}
      onPeopleChanged={async () => true}
      onClose={() => undefined}
    />);
    fireEvent.change(screen.getByRole('combobox', { name: /Relationship of/ }), { target: { value: 'partner' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Create a new person' }));
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Alex' } });
    const gender = screen.getByLabelText('Gender') as HTMLSelectElement;
    expect(gender.required).toBe(true);
    fireEvent.submit(gender.closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toContain('Gender is required.');
    expect(mocks.createPerson).not.toHaveBeenCalled();

    fireEvent.change(gender, { target: { value: 'other' } });
    fireEvent.submit(gender.closest('form')!);
    await waitFor(() => expect(mocks.createPerson).toHaveBeenCalledWith('tree-id', expect.objectContaining({
      firstName: 'Alex', gender: 'other',
    })));
    await waitFor(() => expect(mocks.addLink).toHaveBeenCalledWith({
      treeId: 'tree-id', kind: 'partner', a: 'person-id', b: 'new-person',
    }));
    await waitFor(() => expect(gender.value).toBe(''));
  });

  it('adds a sibling by sharing both parents', async () => {
    mocks.addLink.mockResolvedValue(undefined);
    const mother: Person = { ...person, id: 'mother', name: 'Mother' };
    const father: Person = { ...person, id: 'father', name: 'Father' };
    const sibling: Person = { ...person, id: 'sibling', name: 'Sam' };
    const child: Person = { ...person, parentIds: ['mother', 'father'] };
    render(<PersonPanel person={child} people={[child, mother, father, sibling]} treeId="tree-id"
      canManageTree={false} onPeopleChanged={async () => true} onClose={() => undefined} />);
    fireEvent.change(screen.getByRole('combobox', { name: /Relationship of/ }), { target: { value: 'sibling' } });
    fireEvent.change(screen.getByLabelText('Existing person'), { target: { value: 'sibling' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add relationship' }));
    await screen.findByText('Relationship added.');
    expect(mocks.addLink.mock.calls.map(([link]) => link)).toEqual([
      { treeId: 'tree-id', kind: 'parent', a: 'mother', b: 'sibling' },
      { treeId: 'tree-id', kind: 'parent', a: 'father', b: 'sibling' },
    ]);
  });

  it('asks for a parent before creating a new sibling', async () => {
    render(<PersonPanel person={person} people={[person]} treeId="tree-id"
      canManageTree={false} onPeopleChanged={async () => true} onClose={() => undefined} />);
    fireEvent.change(screen.getByRole('combobox', { name: /Relationship of/ }), { target: { value: 'sibling' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Create a new person' }));
    fireEvent.change(screen.getByLabelText('Gender'), { target: { value: 'female' } });
    fireEvent.submit(screen.getByLabelText('Gender').closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toContain('Add a parent for Taylor Relative first.');
    expect(mocks.createPerson).not.toHaveBeenCalled();
  });

  it('updates calculated relationship labels when a relative’s gender changes', () => {
    const parent: Person = { ...person, id: 'parent-id', name: 'Parent', gender: 'female' };
    const child: Person = { ...person, parentIds: [parent.id] };
    const props = {
      person: child,
      treeId: 'tree-id',
      canManageTree: false,
      onPeopleChanged: async () => true,
      onClose: () => undefined,
    };
    const { rerender } = render(<PersonPanel {...props} people={[child, parent]} />);
    const relatives = screen.getByRole('region', { name: 'Calculated family relationships' });
    expect(within(relatives).getByText('Mother')).toBeTruthy();

    rerender(<PersonPanel {...props} people={[child, { ...parent, gender: 'male' }]} />);
    expect(within(relatives).getByText('Father')).toBeTruthy();
  });

  it('focuses the mobile details sheet and restores focus when it closes', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const props = {
      person,
      people: [person],
      treeId: 'tree-id',
      canManageTree: false,
      onPeopleChanged: async () => true,
      onClose: () => undefined,
    };
    const { rerender, unmount } = render(<PersonPanel {...props} />);
    const panel = screen.getByRole('complementary', { name: `Details for ${person.name}` });
    expect(document.activeElement).toBe(panel);

    panel.scrollTop = 100;
    rerender(<PersonPanel {...props} person={{ ...person, id: 'other', name: 'Another person' }} />);
    expect(panel.scrollTop).toBe(0);
    unmount();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    trigger.remove();
  });

  it('returns mobile focus to the tree workspace after closing a profile opened from a person', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const tree = document.createElement('div');
    tree.className = 'tree-canvas';
    tree.tabIndex = -1;
    const trigger = document.createElement('button');
    tree.appendChild(trigger);
    document.body.appendChild(tree);
    trigger.focus();
    const { unmount } = render(<PersonPanel
      person={person}
      people={[person]}
      treeId="tree-id"
      canManageTree={false}
      onPeopleChanged={async () => true}
      onClose={() => undefined}
    />);
    unmount();
    await waitFor(() => expect(document.activeElement).toBe(tree));
    tree.remove();
  });

  it('brings the newly selected details below the pinned mobile tree', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    vi.stubGlobal('scrollBy', vi.fn());
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('tree-canvas')
        ? new DOMRect(0, 0, 375, 400)
        : new DOMRect(0, 120, 375, 600);
    });
    const props = {
      person,
      people: [person],
      treeId: 'tree-id',
      canManageTree: false,
      onPeopleChanged: async () => true,
      onClose: () => undefined,
    };
    const { rerender } = render(<div><div className="tree-canvas" /><PersonPanel {...props} /></div>);
    expect(window.scrollBy).toHaveBeenLastCalledWith({ top: -280, behavior: 'auto' });
    rerender(<div><div className="tree-canvas" /><PersonPanel {...props} person={{ ...person, id: 'other' }} /></div>);
    expect(window.scrollBy).toHaveBeenCalledTimes(2);
    rect.mockRestore();
  });
});
