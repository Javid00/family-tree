import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '../types';
import { PersonPanel } from './PersonPanel';

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock('../context/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../lib/db', () => ({
  validatePerson: vi.fn(() => null),
  validatePhoto: vi.fn(),
  createPerson: vi.fn(),
  uploadPhoto: vi.fn(),
  addLink: vi.fn(),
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
    mocks.useAuth.mockReturnValue({ user: { id: 'tree-member' }, admin: false });
  });
  afterEach(cleanup);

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
    expect(screen.queryByRole('button', { name: 'Delete person' })).toBeNull();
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
});
