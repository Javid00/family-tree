import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
});
