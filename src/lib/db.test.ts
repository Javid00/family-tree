import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { validatePerson } from './db';

describe('person validation', () => {
  it('allows valid location details', () => {
    expect(validatePerson({ name: 'Sam', city: 'Auckland', country: 'New Zealand' })).toBeNull();
  });

  it('limits city and country lengths', () => {
    expect(validatePerson({ name: 'Sam', city: 'x'.repeat(101) })).toBe('City must be at most 100 characters.');
    expect(validatePerson({ name: 'Sam', country: 'x'.repeat(101) })).toBe('Country must be at most 100 characters.');
  });
});
