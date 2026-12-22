import { describe, expect, it } from 'vitest';
import type { Person } from '../types';
import {
  getCalculatedRelationships, getPotentialSurnameMatches, getRelationshipLabel, getRelatives, validateParentLink,
} from './relationships';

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

describe('detailed relationship calculation', () => {
  const family: Record<string, Person> = {
    oldest: p('oldest'),
    greatGrandparent: p('greatGrandparent', ['oldest']),
    grandparent: p('grandparent', ['greatGrandparent']),
    parent: p('parent', ['grandparent'], ['stepParent']),
    secondParent: p('secondParent'),
    anotherParent: p('anotherParent'),
    person: p('person', ['parent', 'secondParent'], ['partner']),
    fullSibling: p('fullSibling', ['parent', 'secondParent']),
    halfSibling: p('halfSibling', ['parent', 'anotherParent']),
    uncle: p('uncle', ['grandparent']),
    cousinParent: p('cousinParent', ['uncle']),
    cousin: p('cousin', ['cousinParent']),
    cousinChild: p('cousinChild', ['cousin']),
    partner: p('partner', [], ['person']),
    partnerParent: p('partnerParent', ['partnerGrandparent']),
    partnerGrandparent: p('partnerGrandparent'),
    partnerSibling: p('partnerSibling', ['partnerParent']),
    stepGrandparent: p('stepGrandparent'),
    stepParent: p('stepParent', ['stepGrandparent'], ['parent']),
    stepSibling: p('stepSibling', ['stepParent']),
    stepNiece: p('stepNiece', ['stepSibling']),
    partnerChild: p('partnerChild', ['partner']),
    stepGrandchild: p('stepGrandchild', ['partnerChild']),
    personChild: p('personChild', ['person'], ['childPartner']),
    childPartner: p('childPartner', [], ['personChild']),
  };
  family.partner.parentIds = ['partnerParent'];

  it('calculates ancestors and descendant generations', () => {
    expect(getRelationshipLabel(family, 'person', 'oldest')).toBe('Great-great-grandparent');
    expect(getRelationshipLabel(family, 'person', 'uncle')).toBe('Aunt/uncle');
    expect(getRelationshipLabel(family, 'person', 'cousin')).toBe('First cousin once removed');
    expect(getRelationshipLabel(family, 'person', 'cousinChild')).toBe('First cousin twice removed');
  });

  it('distinguishes full and half siblings', () => {
    expect(getRelationshipLabel(family, 'person', 'fullSibling')).toBe('Sibling');
    expect(getRelationshipLabel(family, 'person', 'halfSibling')).toBe('Half-sibling');
  });

  it('calculates step-family and extended in-law relationships', () => {
    expect(getRelationshipLabel(family, 'person', 'stepParent')).toBe('Step-parent');
    expect(getRelationshipLabel(family, 'person', 'stepGrandparent')).toBe('Step-grandparent');
    expect(getRelationshipLabel(family, 'person', 'stepSibling')).toBe('Step-sibling');
    expect(getRelationshipLabel(family, 'person', 'stepNiece')).toBe('Step-niece/nephew');
    expect(getRelationshipLabel(family, 'person', 'partnerChild')).toBe('Step-child');
    expect(getRelationshipLabel(family, 'person', 'stepGrandchild')).toBe('Step-grandchild');
    expect(getRelationshipLabel(family, 'person', 'partnerParent')).toBe('Parent-in-law');
    expect(getRelationshipLabel(family, 'person', 'partnerGrandparent')).toBe('Grandparent-in-law');
    expect(getRelationshipLabel(family, 'person', 'partnerSibling')).toBe('Sibling-in-law');
    expect(getRelationshipLabel(family, 'person', 'childPartner')).toBe('Child-in-law');
  });

  it('lists every calculated relative with their exact relationship', () => {
    expect(getCalculatedRelationships(family, 'person')).toContainEqual({
      person: family.cousinChild,
      relationship: 'First cousin twice removed',
    });

  });

  it('shows surname matches only as unconfirmed hints, never as calculated relationships', () => {
    const names: Record<string, Person> = {
      person: { ...p('person'), lastName: 'Smith' },
      linked: { ...p('linked', ['person']), lastName: 'Smith' },
      possible: { ...p('possible'), lastName: 'smith' },
      unrelated: { ...p('unrelated'), lastName: 'Jones' },
    };

    expect(getPotentialSurnameMatches(names, 'person').map((match) => match.id)).toEqual(['possible']);
    expect(getRelationshipLabel(names, 'person', 'possible')).toBeNull();
  });

  describe('gender-specific relationship labels', () => {
    const g = (id: string, gender: Person['gender'], parents: string[] = [], partners: string[] = []): Person =>
      ({ ...p(id, parents, partners), gender });
    const family: Record<string, Person> = {
      oldest: g('oldest', 'female'),
      greatGrandparent: g('greatGrandparent', 'male', ['oldest']),
      greatGreatAunt: g('greatGreatAunt', 'female', ['oldest']),
      grandparent: g('grandparent', 'female', ['greatGrandparent']),
      mother: g('mother', 'female', ['grandparent'], ['stepfather']),
      father: g('father', 'male'),
      otherParent: g('otherParent', 'female'),
      person: g('person', 'other', ['mother', 'father'], ['partner']),
      sister: g('sister', 'female', ['mother', 'father']),
      halfBrother: g('halfBrother', 'male', ['mother', 'otherParent']),
      incompleteSibling: g('incompleteSibling', 'female', ['mother']),
      otherSibling: g('otherSibling', 'other', ['mother', 'father']),
      unknownSibling: g('unknownSibling', undefined, ['mother', 'father']),
      aunt: g('aunt', 'female', ['grandparent']),
      uncle: g('uncle', 'male', ['grandparent']),
      cousin: g('cousin', 'female', ['aunt']),
      niece: g('niece', 'female', ['sister']),
      nephew: g('nephew', 'male', ['sister']),
      greatNiece: g('greatNiece', 'female', ['niece']),
      daughter: g('daughter', 'female', ['person'], ['daughterPartner']),
      son: g('son', 'male', ['person'], ['sonPartner']),
      grandchild: g('grandchild', 'female', ['daughter']),
      greatGrandchild: g('greatGrandchild', 'male', ['grandchild']),
      greatGreatGrandchild: g('greatGreatGrandchild', 'female', ['greatGrandchild']),
      daughterPartner: g('daughterPartner', 'male', [], ['daughter']),
      sonPartner: g('sonPartner', 'female', [], ['son']),
      stepGrandparent: g('stepGrandparent', 'female'),
      stepfather: g('stepfather', 'male', ['stepGrandparent'], ['mother']),
      stepSibling: g('stepSibling', 'female', ['stepfather']),
      partnerFather: g('partnerFather', 'male'),
      partnerMother: g('partnerMother', 'female'),
      partner: g('partner', 'female', ['partnerFather', 'partnerMother'], ['person']),
      partnerSibling: g('partnerSibling', 'female', ['partnerFather', 'partnerMother']),
      partnerChild: g('partnerChild', 'male', ['partner']),
      partnerGrandchild: g('partnerGrandchild', 'female', ['partnerChild']),
    };

    it.each([
      ['mother', 'Mother'], ['father', 'Father'], ['grandparent', 'Grandmother'],
      ['oldest', 'Great-great-grandmother'], ['daughter', 'Daughter'], ['son', 'Son'],
      ['grandchild', 'Granddaughter'], ['greatGrandchild', 'Great-grandson'],
      ['greatGreatGrandchild', 'Great-great-granddaughter'], ['sister', 'Sister'],
      ['halfBrother', 'Half-brother'], ['incompleteSibling', 'Sister'],
      ['otherSibling', 'Sibling'], ['unknownSibling', 'Sibling'],
      ['aunt', 'Aunt'], ['uncle', 'Uncle'], ['greatGreatAunt', 'Great-great-aunt'],
      ['niece', 'Niece'], ['nephew', 'Nephew'], ['greatNiece', 'Great-niece'],
      ['cousin', 'First cousin'], ['partner', 'Partner'], ['stepfather', 'Stepfather'],
      ['stepSibling', 'Stepsister'], ['stepGrandparent', 'Step-grandmother'],
      ['partnerChild', 'Stepson'], ['partnerGrandchild', 'Step-granddaughter'],
      ['partnerMother', 'Mother-in-law'], ['partnerFather', 'Father-in-law'],
      ['partnerSibling', 'Sister-in-law'], ['daughterPartner', 'Son-in-law'],
      ['sonPartner', 'Daughter-in-law'],
    ])('uses the relative’s gender for %s', (id, expected) => {
      expect(getRelationshipLabel(family, 'person', id)).toBe(expected);
    });

    it('keeps in-law labels neutral when the relative has no gender', () => {
      const updated = { ...family, daughterPartner: { ...family.daughterPartner, gender: 'other' as const } };
      expect(getRelationshipLabel(updated, 'person', 'daughterPartner')).toBe('Child-in-law');
    });
  });
});
