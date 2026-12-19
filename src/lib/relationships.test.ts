import { describe, expect, it } from 'vitest';
import type { Person } from '../types';
import { getRelatives, validateParentLink } from './relationships';

const p = (id: string, parentIds: string[] = [], partnerIds: string[] = []): Person =>
  ({ id, name: id, parentIds, partnerIds, createdBy: 'test' });

describe('relationship derivation', () => {
  const map: Record<string, Person> = {
    gp: p('gp'), alice: p('alice', ['gp']), uncle: p('uncle', ['gp']),
    bob: p('bob', ['alice']), carol: p('carol', ['alice']),
    cuz: p('cuz', ['uncle']), dave: p('dave', ['bob']), erin: p('erin', ['carol']),
    sam: p('sam', [], ['alice']), orphan: p('orphan'), dangling: p('dangling', ['missing']),
  };

  it('derives siblings', () => {
    expect(getRelatives(map, 'bob').siblings.map((x) => x.id)).toEqual(['carol']);
  });
  it('derives grandparents and grandchildren', () => {
    expect(getRelatives(map, 'dave').grandparents.map((x) => x.id)).toEqual(['alice']);
    expect(getRelatives(map, 'alice').grandchildren.map((x) => x.id).sort()).toEqual(['dave', 'erin']);
  });
  it('derives aunts, cousins, and nieces/nephews', () => {
    expect(getRelatives(map, 'bob').auntsUncles.map((x) => x.id)).toEqual(['uncle']);
    expect(getRelatives(map, 'bob').cousins.map((x) => x.id)).toEqual(['cuz']);
    expect(getRelatives(map, 'dave').cousins.map((x) => x.id)).toEqual(['erin']);
    expect(getRelatives(map, 'uncle').niecesNephews.map((x) => x.id).sort()).toEqual(['bob', 'carol']);
  });
  it('derives symmetric partners', () => {
    expect(getRelatives(map, 'sam').partners.map((x) => x.id)).toEqual(['alice']);
  });
  it('handles orphan and dangling ids', () => {
    expect(getRelatives(map, 'orphan').siblings).toEqual([]);
    expect(getRelatives(map, 'dangling').parents).toEqual([]);
  });
  it('blocks cycles and self-parenting', () => {
    expect(validateParentLink(map, 'dave', 'gp')).not.toBeNull();
    expect(validateParentLink(map, 'gp', 'gp')).not.toBeNull();
  });
  it('allows sam as a parent of bob', () => {
    expect(validateParentLink(map, 'sam', 'bob')).toBeNull();
  });
});
