import { describe, expect, it } from 'vitest';
import { layoutFocusedPeople } from './familyLayout';
import type { Person } from '../types';

const people: Person[] = [
  {
    id: 'selected',
    name: 'Selected Person',
    birthDate: '1980-01-01',
    parentIds: ['older-parent', 'younger-parent'],
    partnerIds: ['partner'],
    createdBy: 'user',
  },
  {
    id: 'older-parent',
    name: 'Older Parent',
    birthDate: '1950-01-01',
    parentIds: [],
    partnerIds: [],
    createdBy: 'user',
  },
  {
    id: 'younger-parent',
    name: 'Younger Parent',
    birthDate: '1955-01-01',
    parentIds: [],
    partnerIds: [],
    createdBy: 'user',
  },
  {
    id: 'partner',
    name: 'Partner',
    birthDate: '1982-01-01',
    parentIds: [],
    partnerIds: ['selected'],
    createdBy: 'user',
  },
  {
    id: 'sibling',
    name: 'Sibling',
    birthDate: '1978-01-01',
    parentIds: ['older-parent', 'younger-parent'],
    partnerIds: [],
    createdBy: 'user',
  },
  {
    id: 'child',
    name: 'Child',
    birthDate: '2005-01-01',
    parentIds: ['selected'],
    partnerIds: [],
    createdBy: 'user',
  },
  {
    id: 'unrelated',
    name: 'Unrelated Person',
    birthDate: '1990-01-01',
    parentIds: [],
    partnerIds: [],
    createdBy: 'user',
  },
];

function groupIdFor(personId: string): string {
  return `group-${personId === 'partner' ? 'selected' : personId}`;
}

const partnerGroups = new Map([
  ['group-selected', [people[0], people[3]]],
  ['group-older-parent', [people[1]]],
  ['group-younger-parent', [people[2]]],
  ['group-sibling', [people[4]]],
  ['group-child', [people[5]]],
  ['group-unrelated', [people[6]]],
]);
const groupIdForPerson = new Map(people.map((person) => [person.id, groupIdFor(person.id)]));

describe('layoutFocusedPeople', () => {
  it('centers the selected person and places relatives by generation and age', () => {
    const { positions, visiblePersonIds } = layoutFocusedPeople(
      people,
      partnerGroups,
      groupIdForPerson,
      'selected',
    );
    const selected = positions.get('selected');
    const partner = positions.get('partner');
    const olderParent = positions.get('older-parent');
    const youngerParent = positions.get('younger-parent');
    const sibling = positions.get('sibling');
    const child = positions.get('child');

    expect(selected).toEqual({ x: -78, y: -62 });
    expect(partner?.y).toBe(selected?.y);
    expect(olderParent?.y).toBeLessThan(selected?.y ?? 0);
    expect(olderParent?.x).toBeLessThan(youngerParent?.x ?? 0);
    expect(sibling?.y).toBe(selected?.y);
    expect(sibling?.x).toBeLessThan(selected?.x ?? 0);
    expect(child?.y).toBeGreaterThan(selected?.y ?? 0);
    expect(visiblePersonIds.has('unrelated')).toBe(false);
  });
});
