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

function ordinal(value: number): string {
  const word = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][value];
  if (word) return word;
  const remainder = value % 100;
  const suffix = remainder >= 11 && remainder <= 13 ? 'th'
    : value % 10 === 1 ? 'st'
      : value % 10 === 2 ? 'nd'
        : value % 10 === 3 ? 'rd' : 'th';
  return `${value}${suffix}`;
}

function generationName(depth: number, ancestor: boolean): string {
  if (depth <= 1) return ancestor ? 'Parent' : 'Child';
  if (depth === 2) return ancestor ? 'Grandparent' : 'Grandchild';
  return `Great-${'great-'.repeat(depth - 3)}grand${ancestor ? 'parent' : 'child'}`;
}

function cousinLabel(fromDepth: number, toDepth: number): string {
  if (Math.min(fromDepth, toDepth) === 1) {
    if (toDepth < fromDepth) {
      const greats = fromDepth - 2;
      return greats ? `Great-${'great-'.repeat(greats - 1)}aunt/uncle` : 'Aunt/uncle';
    }
    const greats = toDepth - 2;
    return greats ? `Great-${'great-'.repeat(greats - 1)}niece/nephew` : 'Niece/nephew';
  }

  const degree = Math.min(fromDepth, toDepth) - 1;
  const removed = Math.abs(fromDepth - toDepth);
  const removal = removed === 1 ? 'once' : removed === 2 ? 'twice' : `${removed} times`;
  return `${ordinal(degree)} cousin${removed ? ` ${removal} removed` : ''}`;
}

const genderedTerms: Record<string, { female: string; male: string }> = {
  parent: { female: 'mother', male: 'father' },
  child: { female: 'daughter', male: 'son' },
  grandparent: { female: 'grandmother', male: 'grandfather' },
  grandchild: { female: 'granddaughter', male: 'grandson' },
  sibling: { female: 'sister', male: 'brother' },
  'aunt/uncle': { female: 'aunt', male: 'uncle' },
  'niece/nephew': { female: 'niece', male: 'nephew' },
};

function genderedRelationship(relationship: string, gender: Person['gender']): string {
  if (gender !== 'female' && gender !== 'male') return relationship;
  const result = relationship.replace(/\b(?:grandparent|grandchild|parent|child|sibling|aunt\/uncle|niece\/nephew)\b/gi, (match) => {
    const term = genderedTerms[match.toLowerCase()][gender];
    return match[0] === match[0].toUpperCase() ? `${term[0].toUpperCase()}${term.slice(1)}` : term;
  });
  return result.replace(/^Step-(mother|father|daughter|son|sister|brother)$/, 'Step$1');
}

function createRelationshipResolver(map: PeopleMap): (fromId: string, toId: string) => string | null {
  const ancestorCache = new Map<string, Map<string, number>>();
  const childCache = new Map<string, Person[]>();
  const partnerCache = new Map<string, Person[]>();
  const siblingCache = new Map<string, Person[]>();

  function ancestorsOf(id: string): Map<string, number> {
    const cached = ancestorCache.get(id);
    if (cached) return cached;

    const distances = new Map<string, number>([[id, 0]]);
    const queue = [id];
    for (let index = 0; index < queue.length; index++) {
      const currentId = queue[index];
      const nextDistance = (distances.get(currentId) ?? 0) + 1;
      for (const parentId of map[currentId]?.parentIds ?? []) {
        if (!map[parentId]) continue;
        const previous = distances.get(parentId);
        if (previous !== undefined && previous <= nextDistance) continue;
        distances.set(parentId, nextDistance);
        queue.push(parentId);
      }
    }
    ancestorCache.set(id, distances);
    return distances;
  }

  function children(id: string): Person[] {
    if (!childCache.has(id)) childCache.set(id, childrenOf(map, id));
    return childCache.get(id) ?? [];
  }

  function partners(id: string): Person[] {
    if (!partnerCache.has(id)) partnerCache.set(id, partnersOf(map, id));
    return partnerCache.get(id) ?? [];
  }

  function siblings(id: string): Person[] {
    if (!siblingCache.has(id)) siblingCache.set(id, siblingsOf(map, id));
    return siblingCache.get(id) ?? [];
  }

  function bloodRelationship(fromId: string, toId: string): string | null {
    const from = map[fromId];
    const to = map[toId];
    if (!from || !to || fromId === toId) return null;

    if (from.parentIds.includes(toId)) return 'Parent';
    if (to.parentIds.includes(fromId)) return 'Child';

    const fromParents = dedupeIds(from.parentIds).filter((parentId) => Boolean(map[parentId]));
    const toParents = dedupeIds(to.parentIds).filter((parentId) => Boolean(map[parentId]));
    const sharedParents = fromParents.filter((parentId) => toParents.includes(parentId));
    if (sharedParents.length) {
      const differentParents = fromParents.some((id) => !toParents.includes(id))
        && toParents.some((id) => !fromParents.includes(id));
      return sharedParents.length === 1 && differentParents ? 'Half-sibling' : 'Sibling';
    }

    const fromAncestors = ancestorsOf(fromId);
    const toAncestors = ancestorsOf(toId);
    const targetIsAncestor = fromAncestors.get(toId);
    if (targetIsAncestor !== undefined && targetIsAncestor > 0) {
      return generationName(targetIsAncestor, true);
    }
    const targetIsDescendant = toAncestors.get(fromId);
    if (targetIsDescendant !== undefined && targetIsDescendant > 0) {
      return generationName(targetIsDescendant, false);
    }

    const commonAncestors = [...fromAncestors.entries()]
      .filter(([ancestorId]) => ancestorId !== fromId && ancestorId !== toId && toAncestors.has(ancestorId))
      .sort(([leftId, leftDepth], [rightId, rightDepth]) => {
        const leftOtherDepth = toAncestors.get(leftId) ?? 0;
        const rightOtherDepth = toAncestors.get(rightId) ?? 0;
        return leftDepth + leftOtherDepth - rightDepth - rightOtherDepth
          || Math.max(leftDepth, leftOtherDepth) - Math.max(rightDepth, rightOtherDepth);
      });

    if (!commonAncestors.length) return null;
    const [ancestorId, fromDepth] = commonAncestors[0];
    const toDepth = toAncestors.get(ancestorId);
    if (toDepth === undefined) return null;
    return cousinLabel(fromDepth, toDepth);
  }

  function stepRelationship(fromId: string, toId: string): string | null {
    const from = map[fromId];
    if (!from || !map[toId]) return null;
    const ownSiblingIds = new Set(siblings(fromId).map((person) => person.id));
    const stepSiblingIds = new Set<string>();

    for (const parent of parentsOf(map, fromId)) {
      for (const stepParent of partners(parent.id)) {
        if (stepParent.id === toId) return 'Step-parent';
        if (siblings(stepParent.id).some((person) => person.id === toId)) return 'Step-aunt/uncle';
        for (const child of children(stepParent.id)) {
          if (ownSiblingIds.has(child.id)) continue;
          stepSiblingIds.add(child.id);
          if (child.id === toId) return 'Step-sibling';
        }
        const distance = ancestorsOf(stepParent.id).get(toId);
        if (distance !== undefined && distance > 0) {
          return `Step-${generationName(distance + 1, true).toLowerCase()}`;
        }
      }
    }
    if ([...stepSiblingIds].some((siblingId) => children(siblingId).some((person) => person.id === toId))) {
      return 'Step-niece/nephew';
    }

    for (const partner of partners(fromId)) {
      const distance = ancestorsOf(toId).get(partner.id);
      if (distance !== undefined && distance > 0) {
        return `Step-${generationName(distance, false).toLowerCase()}`;
      }
    }

    return null;
  }

  function inLawRelationship(fromId: string, toId: string): string | null {
    function label(relationship: string): string {
      return relationship.toLowerCase().includes('cousin')
        ? `${relationship} by marriage`
        : `${relationship}-in-law`;
    }

    for (const partner of partners(fromId)) {
      const relationship = bloodRelationship(partner.id, toId);
      if (relationship) return label(relationship);
    }
    for (const partner of partners(toId)) {
      const relationship = bloodRelationship(fromId, partner.id);
      if (relationship) return label(relationship);
    }
    return null;
  }

  return (fromId, toId) => {
    const relationship = bloodRelationship(fromId, toId)
      ?? (partners(fromId).some((partner) => partner.id === toId) ? 'Partner' : null)
      ?? stepRelationship(fromId, toId)
      ?? inLawRelationship(fromId, toId);
    return relationship ? genderedRelationship(relationship, map[toId]?.gender) : null;
  };
}

export function getRelationshipLabel(map: PeopleMap, fromId: string, toId: string): string | null {
  return createRelationshipResolver(map)(fromId, toId);
}

export function getCalculatedRelationships(map: PeopleMap, fromId: string): Array<{ person: Person; relationship: string }> {
  const resolve = createRelationshipResolver(map);
  return Object.values(map)
    .flatMap((person) => {
      if (person.id === fromId) return [];
      const relationship = resolve(fromId, person.id);
      return relationship ? [{ person, relationship }] : [];
    })
    .sort((a, b) => a.relationship.localeCompare(b.relationship) || a.person.name.localeCompare(b.person.name));
}

export function getPotentialSurnameMatches(map: PeopleMap, fromId: string): Person[] {
  const person = map[fromId];
  const surname = person?.lastName?.trim().toLocaleLowerCase();
  if (!surname) return [];
  const resolve = createRelationshipResolver(map);
  return Object.values(map)
    .filter((candidate) =>
      candidate.id !== fromId
      && candidate.lastName?.trim().toLocaleLowerCase() === surname
      && !resolve(fromId, candidate.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function noParentForSiblingMessage(name: string): string {
  return `Add a parent for ${name} first. Siblings are recorded through shared parents.`;
}

// Siblings have no link of their own: the one without parents receives the other's parents.
export function planSiblingLinks(map: PeopleMap, personId: string, otherId: string): { childId: string; parentIds: string[] } {
  const person = map[personId];
  const other = map[otherId];
  if (personId === otherId) throw new Error('A person cannot be linked to themselves.');
  if (!person || !other) throw new Error('The selected person does not exist.');
  if (siblingsOf(map, personId).some((sibling) => sibling.id === otherId)) {
    throw new Error('These people are already siblings.');
  }
  const personParents = parentsOf(map, personId).map((parent) => parent.id);
  const otherParents = parentsOf(map, otherId).map((parent) => parent.id);
  if (!personParents.length && !otherParents.length) throw new Error(noParentForSiblingMessage(person.name));
  if (personParents.length && otherParents.length) {
    throw new Error('These people have different parents recorded. Correct their parents first.');
  }
  const childId = personParents.length ? otherId : personId;
  const parentIds = personParents.length ? personParents : otherParents;
  let next = map;
  for (const parentId of parentIds) {
    const issue = validateParentLink(next, parentId, childId);
    if (issue) throw new Error(issue);
    if (map[childId].partnerIds.includes(parentId) || map[parentId].partnerIds.includes(childId)) {
      throw new Error('Partner and parent links cannot conflict.');
    }
    next = { ...next, [childId]: { ...next[childId], parentIds: [...next[childId].parentIds, parentId] } };
  }
  return { childId, parentIds };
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
