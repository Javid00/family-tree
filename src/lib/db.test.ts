import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: { auth: { getUser: mocks.getUser }, from: mocks.from },
}));

import { createPerson, validatePerson } from './db';

describe('person validation', () => {
  it('allows valid location details', () => {
    expect(validatePerson({ name: 'Sam', city: 'Auckland', country: 'New Zealand' })).toBeNull();
  });

  describe('person creation', () => {
    beforeEach(() => {
      vi.resetAllMocks();
      mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mocks.from.mockReturnValue({ insert: mocks.insert });
      mocks.insert.mockReturnValue({ select: mocks.select });
      mocks.select.mockReturnValue({ single: mocks.single });
    });

    it('rejects a missing gender before contacting the database', async () => {
      // @ts-expect-error Exercise runtime validation for callers outside TypeScript.
      await expect(createPerson('tree-1', { name: 'Sam' })).rejects.toThrow('Gender is required.');
      expect(mocks.getUser).not.toHaveBeenCalled();
    });

    it.each(['female', 'male', 'other'] as const)('saves the selected gender %s', async (gender) => {
      mocks.single.mockResolvedValue({
        data: { id: 'person-1', name: 'Sam', gender, created_by: 'user-1' },
        error: null,
      });
      const created = await createPerson('tree-1', { name: 'Sam', gender });
      expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ tree_id: 'tree-1', gender }));
      expect(created.gender).toBe(gender);
    });
  });

  it('validates split names', () => {
    expect(validatePerson({ name: 'Sam Smith', firstName: 'Sam', lastName: 'Smith' })).toBeNull();
    expect(validatePerson({ name: 'Smith', firstName: ' ' })).toBe('First name is required.');
    expect(validatePerson({ name: 'Sam', firstName: 'x'.repeat(101) })).toBe('First name must be at most 100 characters.');
  });

  it('limits city and country lengths', () => {
    expect(validatePerson({ name: 'Sam', city: 'x'.repeat(101) })).toBe('City must be at most 100 characters.');
    expect(validatePerson({ name: 'Sam', country: 'x'.repeat(101) })).toBe('Country must be at most 100 characters.');
  });
});
