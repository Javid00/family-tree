import type { Person } from '../types';

export const PERSON_NODE_WIDTH = 156;
export const PERSON_NODE_HEIGHT = 124;
export const PARTNER_GAP = 28;
export const GENERATION_GAP = 82;
export const GROUP_GAP = 42;

export type PersonPosition = { x: number; y: number };

function comparePeopleByAge(a: Person, b: Person): number {
  if (a.birthDate && b.birthDate) {
    return a.birthDate.localeCompare(b.birthDate)
      || a.name.localeCompare(b.name)
      || a.id.localeCompare(b.id);
  }
  if (a.birthDate) return -1;
  if (b.birthDate) return 1;
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

function groupWidth(members: Person[]): number {
  return members.length * PERSON_NODE_WIDTH
    + Math.max(0, members.length - 1) * PARTNER_GAP;
}

export function layoutFocusedPeople(
  people: Person[],
  partnerGroups: Map<string, Person[]>,
  groupIdForPerson: ReadonlyMap<string, string>,
  selectedId: string,
): { positions: Map<string, PersonPosition>; visiblePersonIds: Set<string> } {
  const selectedGroupId = groupIdForPerson.get(selectedId);
  if (!selectedGroupId || !partnerGroups.has(selectedGroupId)) {
    return { positions: new Map(), visiblePersonIds: new Set() };
  }

  const neighbors = new Map<string, Array<{ groupId: string; levelChange: number }>>();
  function addNeighbor(fromId: string, groupId: string, levelChange: number) {
    const list = neighbors.get(fromId) ?? [];
    if (!list.some((item) => item.groupId === groupId && item.levelChange === levelChange)) {
      list.push({ groupId, levelChange });
      neighbors.set(fromId, list);
    }
  }

  people.forEach((child) => {
    const childGroupId = groupIdForPerson.get(child.id);
    if (!childGroupId) return;
    child.parentIds.forEach((parentId) => {
      const parentGroupId = groupIdForPerson.get(parentId);
      if (!parentGroupId || parentGroupId === childGroupId) return;
      addNeighbor(childGroupId, parentGroupId, -1);
      addNeighbor(parentGroupId, childGroupId, 1);
    });
  });

  const levels = new Map<string, number>([[selectedGroupId, 0]]);
  const queue = [selectedGroupId];
  for (let index = 0; index < queue.length; index++) {
    const currentGroupId = queue[index];
    const currentLevel = levels.get(currentGroupId) ?? 0;
    (neighbors.get(currentGroupId) ?? []).forEach(({ groupId, levelChange }) => {
      if (levels.has(groupId)) return;
      levels.set(groupId, currentLevel + levelChange);
      queue.push(groupId);
    });
  }

  const visiblePersonIds = new Set(
    people
      .filter((person) => {
        const groupId = groupIdForPerson.get(person.id);
        return groupId !== undefined && levels.has(groupId);
      })
      .map((person) => person.id),
  );
  const positions = new Map<string, PersonPosition>();
  const rows = new Map<number, string[]>();
  levels.forEach((level, groupId) => {
    const row = rows.get(level) ?? [];
    row.push(groupId);
    rows.set(level, row);
  });

  function placeGroup(groupId: string, left: number, level: number) {
    const members = [...(partnerGroups.get(groupId) ?? [])].sort(comparePeopleByAge);
    const stride = PERSON_NODE_WIDTH + PARTNER_GAP;
    const top = level * (PERSON_NODE_HEIGHT + GENERATION_GAP) - PERSON_NODE_HEIGHT / 2;
    members.forEach((person, index) => {
      positions.set(person.id, { x: left + index * stride, y: top });
    });
  }

  rows.forEach((groupIds, level) => {
    groupIds.sort((a, b) => {
      const firstA = [...(partnerGroups.get(a) ?? [])].sort(comparePeopleByAge)[0];
      const firstB = [...(partnerGroups.get(b) ?? [])].sort(comparePeopleByAge)[0];
      if (!firstA) return firstB ? 1 : a.localeCompare(b);
      if (!firstB) return -1;
      return comparePeopleByAge(firstA, firstB) || a.localeCompare(b);
    });

    if (level !== 0) {
      const totalWidth = groupIds.reduce(
        (width, groupId) => width + groupWidth(partnerGroups.get(groupId) ?? []),
        0,
      ) + Math.max(0, groupIds.length - 1) * GROUP_GAP;
      let left = -totalWidth / 2;
      groupIds.forEach((groupId) => {
        placeGroup(groupId, left, level);
        left += groupWidth(partnerGroups.get(groupId) ?? []) + GROUP_GAP;
      });
      return;
    }

    const selectedGroupIndex = groupIds.indexOf(selectedGroupId);
    const selectedMembers = [...(partnerGroups.get(selectedGroupId) ?? [])]
      .sort(comparePeopleByAge);
    const selectedMemberIndex = selectedMembers.findIndex((person) => person.id === selectedId);
    const selectedGroupLeft = -selectedMemberIndex * (PERSON_NODE_WIDTH + PARTNER_GAP)
      - PERSON_NODE_WIDTH / 2;
    placeGroup(selectedGroupId, selectedGroupLeft, level);

    let left = selectedGroupLeft;
    for (let index = selectedGroupIndex - 1; index >= 0; index--) {
      const groupId = groupIds[index];
      left -= GROUP_GAP + groupWidth(partnerGroups.get(groupId) ?? []);
      placeGroup(groupId, left, level);
    }

    left = selectedGroupLeft + groupWidth(partnerGroups.get(selectedGroupId) ?? []);
    for (let index = selectedGroupIndex + 1; index < groupIds.length; index++) {
      const groupId = groupIds[index];
      left += GROUP_GAP;
      placeGroup(groupId, left, level);
      left += groupWidth(partnerGroups.get(groupId) ?? []);
    }
  });

  return { positions, visiblePersonIds };
}
