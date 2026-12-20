import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { validatePerson } from './db';

describe('person validation', () => {
  it('allows valid location details', () => {
    expect(validatePerson({ name: 'Sam', city: 'Auckland', country: 'New Zealand' })).toBeNull();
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
