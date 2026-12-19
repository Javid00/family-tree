import type { Person } from '../types';

export type PeopleMap = Record<string, Person>;

export function dedupeIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function parentsOf(map: PeopleMap, id: string): Person[] {
  const person = map[id];
  if (!person) return [];
  return dedupeIds(person.parentIds).map((parentId) => map[parentId]).filter((p): p is Person => Boolean(p));
}

export function childrenOf(map: PeopleMap, id: string): Person[] {
  return Object.values(map).filter((person) => person.parentIds.includes(id));
}

export function partnersOf(map: PeopleMap, id: string): Person[] {
  const person = map[id];
  if (!person) return [];
  const ids = new Set<string>(person.partnerIds);
  for (const candidate of Object.values(map)) {
    if (candidate.partnerIds.includes(id)) ids.add(candidate.id);
  }
  ids.delete(id);
  return [...ids].map((partnerId) => map[partnerId]).filter((p): p is Person => Boolean(p));
}

export function siblingsOf(map: PeopleMap, id: string): Person[] {
  const person = map[id];
  if (!person) return [];
  const parentIds = new Set(person.parentIds.filter((pid) => Boolean(map[pid])));
  if (parentIds.size === 0) return [];
  return Object.values(map).filter((candidate) => {
    if (candidate.id === id) return false;
    return candidate.parentIds.some((pid) => parentIds.has(pid));
  });
}

export function descendantsOf(map: PeopleMap, id: string): Person[] {
  const result: Person[] = [];
  const visited = new Set<string>([id]);
  const queue = [...childrenOf(map, id)];
  while (queue.length) {
    const person = queue.shift();
    if (!person || visited.has(person.id)) continue;
    visited.add(person.id);
    result.push(person);
    queue.push(...childrenOf(map, person.id));
  }
  return result;
}

export function getRelatives(map: PeopleMap, id: string) {
  const person = map[id];
  if (!person) {
    return {
      parents: [], children: [], siblings: [], partners: [], grandparents: [],
      grandchildren: [], auntsUncles: [], niecesNephews: [], cousins: [], inLaws: [],
    };
  }
  const parents = parentsOf(map, id);
  const children = childrenOf(map, id);
  const siblings = siblingsOf(map, id);
  const partners = partnersOf(map, id);

  const grandparents = dedupeIds(parents.flatMap((parent) => parentsOf(map, parent.id).map((p) => p.id)))
    .map((pid) => map[pid]).filter((p): p is Person => Boolean(p));
  const grandchildren = dedupeIds(children.flatMap((child) => childrenOf(map, child.id).map((c) => c.id)))
    .map((pid) => map[pid]).filter((p): p is Person => Boolean(p));
  const auntsUncles = dedupeIds(parents.flatMap((parent) =>
    siblingsOf(map, parent.id).map((p) => p.id),
  ).filter((pid) => pid !== id)).map((pid) => map[pid]).filter((p): p is Person => Boolean(p));
  const niecesNephews = dedupeIds(siblings.flatMap((sibling) =>
    childrenOf(map, sibling.id).map((c) => c.id),
  ).filter((pid) => pid !== id)).map((pid) => map[pid]).filter((p): p is Person => Boolean(p));
  const cousinIds = new Set<string>();
  for (const auntUncle of auntsUncles) {
    for (const cousin of childrenOf(map, auntUncle.id)) cousinIds.add(cousin.id);
  }
  const siblingIds = new Set(siblings.map((p) => p.id));
  const cousins = [...cousinIds].filter((pid) => pid !== id && !siblingIds.has(pid))
    .map((pid) => map[pid]).filter((p): p is Person => Boolean(p));

  const inLawIds = new Set<string>();
  for (const partner of partners) {
    for (const parent of parentsOf(map, partner.id)) inLawIds.add(parent.id);
    for (const sibling of siblingsOf(map, partner.id)) inLawIds.add(sibling.id);
  }
  for (const sibling of siblings) {
    for (const partner of partnersOf(map, sibling.id)) inLawIds.add(partner.id);
  }
  for (const child of children) {
    for (const partner of partnersOf(map, child.id)) inLawIds.add(partner.id);
  }
  const excluded = new Set([id, ...partners.map((p) => p.id), ...siblings.map((p) => p.id)]);
  const inLaws = [...inLawIds].filter((pid) => !excluded.has(pid))
    .map((pid) => map[pid]).filter((p): p is Person => Boolean(p));

  return { parents, children, siblings, partners, grandparents, grandchildren, auntsUncles, niecesNephews, cousins, inLaws };
}

export function validateParentLink(map: PeopleMap, parentId: string, childId: string): string | null {
  if (parentId === childId) return 'A person cannot be their own parent.';
  const parent = map[parentId];
  const child = map[childId];
  if (!parent || !child) return 'The selected person does not exist.';
  if (child.parentIds.includes(parentId)) return 'This parent link already exists.';
  if (child.parentIds.length >= 2) return 'A person can have at most two parents.';
  if (parent.birthDate && child.birthDate && parent.birthDate > child.birthDate) {
    return 'A parent cannot be born after their child.';
  }
  const visited = new Set<string>();
  let currentId: string | undefined = parentId;
  let steps = 0;
  while (currentId) {
    if (visited.size >= 1000 || steps >= 1000) return 'The relationship cycle limit was reached.';
    if (visited.has(currentId)) return 'This link would create a cycle.';
    visited.add(currentId);
    if (currentId === childId) return 'This link would create a cycle.';
    steps++;
    const current: Person | undefined = map[currentId];
    if (!current) break;
    const nextParent: string | undefined = current.parentIds.find((pid: string) => map[pid] !== undefined);
    currentId = nextParent;
  }
  return null;
}
