import dagre from 'dagre';
import type { Person } from '../types';

export const PERSON_NODE_WIDTH = 168;
export const PERSON_NODE_HEIGHT = 146;
export const PARTNER_GAP = 28;
export const GROUP_GAP = 72;
export const GENERATION_GAP = 110;

export type FamilyGraph = {
  people: Person[];
  byId: Map<string, Person>;
  parents: Map<string, Set<string>>;
  children: Map<string, Set<string>>;
  partners: Map<string, Set<string>>;
};

export function createFamilyGraph(people: Person[]): FamilyGraph {
  const byId = new Map(people.map((person) => [person.id, person]));
  const uniquePeople = [...byId.values()];
  const parents = new Map(uniquePeople.map(({ id }) => [id, new Set<string>()]));
  const children = new Map(uniquePeople.map(({ id }) => [id, new Set<string>()]));
  const partners = new Map(uniquePeople.map(({ id }) => [id, new Set<string>()]));

  for (const person of uniquePeople) {
    for (const parentId of person.parentIds) {
      if (parentId === person.id || !byId.has(parentId)) continue;
      parents.get(person.id)!.add(parentId);
      children.get(parentId)!.add(person.id);
    }
    for (const partnerId of person.partnerIds) {
      if (partnerId === person.id || !byId.has(partnerId)) continue;
      partners.get(person.id)!.add(partnerId);
      partners.get(partnerId)!.add(person.id);
    }
  }
  return { people: uniquePeople, byId, parents, children, partners };
}

function comparePeople(a: Person, b: Person): number {
  if (a.birthDate && b.birthDate) {
    return a.birthDate.localeCompare(b.birthDate) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  }
  if (a.birthDate) return -1;
  if (b.birthDate) return 1;
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

export function layoutFamily(graph: FamilyGraph): Map<string, { x: number; y: number }> {
  const layout = new dagre.graphlib.Graph();
  layout.setDefaultEdgeLabel(() => ({}));
  layout.setGraph({ rankdir: 'TB', ranksep: GENERATION_GAP, nodesep: GROUP_GAP });
  const groups = new Map<string, Person[]>();
  const groupOf = new Map<string, string>();

  for (const person of graph.people) {
    if (groupOf.has(person.id)) continue;
    const queue = [person.id];
    const members: Person[] = [];
    groupOf.set(person.id, person.id);
    for (let i = 0; i < queue.length; i += 1) {
      const id = queue[i];
      members.push(graph.byId.get(id)!);
      for (const partnerId of graph.partners.get(id)!) {
        if (!groupOf.has(partnerId)) {
          groupOf.set(partnerId, person.id);
          queue.push(partnerId);
        }
      }
    }
    const remaining = new Set(members.map(({ id }) => id));
    const ordered: Person[] = [];
    const comparePartners = (a: Person, b: Person) =>
      graph.partners.get(a.id)!.size - graph.partners.get(b.id)!.size || comparePeople(a, b);
    let next: Person | undefined = [...members].sort(comparePartners)[0];
    while (next) {
      ordered.push(next);
      remaining.delete(next.id);
      const candidates: string[] = [...graph.partners.get(next.id)!].filter((id) => remaining.has(id));
      next = (candidates.length ? candidates : [...remaining])
        .map((id) => graph.byId.get(id)!).sort(comparePartners)[0];
    }
    groups.set(person.id, ordered);
    layout.setNode(person.id, {
      width: members.length * PERSON_NODE_WIDTH + (members.length - 1) * PARTNER_GAP,
      height: PERSON_NODE_HEIGHT,
    });
  }

  for (const person of graph.people) {
    for (const parentId of graph.parents.get(person.id)!) {
      const parentGroup = groupOf.get(parentId)!;
      const childGroup = groupOf.get(person.id)!;
      if (parentGroup !== childGroup) layout.setEdge(parentGroup, childGroup);
    }
  }
  dagre.layout(layout);

  const positions = new Map<string, { x: number; y: number }>();
  for (const [id, members] of groups) {
    const group = layout.node(id);
    const childCenter = (person: Person) => {
      const childGroups = [...graph.children.get(person.id)!]
        .map((childId) => groupOf.get(childId)!)
        .filter((childGroup) => childGroup !== id);
      return childGroups.length
        ? childGroups.reduce((sum, childGroup) => sum + layout.node(childGroup).x, 0) / childGroups.length
        : group.x;
    };
    members.sort((a, b) => childCenter(a) - childCenter(b));
    const left = group.x - group.width / 2;
    members.forEach((person, index) => positions.set(person.id, {
      x: left + index * (PERSON_NODE_WIDTH + PARTNER_GAP),
      y: group.y - PERSON_NODE_HEIGHT / 2,
    }));
  }
  return positions;
}

export function visibleFamilyIds(
  graph: FamilyGraph,
  collapsed: ReadonlySet<string>,
  selectedId: string | null,
): Set<string> {
  const hidden = new Set<string>();
  const queue = [...collapsed].flatMap((id) => [...(graph.children.get(id) ?? [])]);
  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i];
    if (hidden.has(id)) continue;
    hidden.add(id);
    queue.push(...(graph.children.get(id) ?? []));
  }

  // Keep the selected person's ancestry accessible even when search selects a hidden descendant.
  const protectedIds = new Set<string>();
  const ancestors = selectedId && graph.byId.has(selectedId) ? [selectedId] : [];
  for (let i = 0; i < ancestors.length; i += 1) {
    const id = ancestors[i];
    if (protectedIds.has(id)) continue;
    protectedIds.add(id);
    ancestors.push(...(graph.parents.get(id) ?? []));
  }
  protectedIds.forEach((id) => hidden.delete(id));
  return new Set(graph.people.map(({ id }) => id).filter((id) => !hidden.has(id)));
}

export function immediateFamilyIds(graph: FamilyGraph, selectedId: string | null): Set<string> {
  const result = new Set<string>();
  if (!selectedId || !graph.byId.has(selectedId)) return result;
  const parents = graph.parents.get(selectedId)!;
  for (const id of parents) {
    result.add(id);
    graph.children.get(id)!.forEach((siblingId) => result.add(siblingId));
  }
  graph.children.get(selectedId)!.forEach((id) => result.add(id));
  graph.partners.get(selectedId)!.forEach((id) => result.add(id));
  result.delete(selectedId);
  return result;
}

export function familyFocusViewport(
  positions: ReadonlyMap<string, { x: number; y: number }>,
  selectedId: string,
  relativeIds: Iterable<string>,
  width: number,
  height: number,
): { x: number; y: number; zoom: number } | null {
  const selected = positions.get(selectedId);
  if (!selected || width <= 0 || height <= 0) return null;
  const centerX = selected.x + PERSON_NODE_WIDTH / 2;
  const centerY = selected.y + PERSON_NODE_HEIGHT / 2;
  let halfWidth = PERSON_NODE_WIDTH / 2;
  let halfHeight = PERSON_NODE_HEIGHT / 2;
  for (const id of relativeIds) {
    const position = positions.get(id);
    if (!position) continue;
    halfWidth = Math.max(halfWidth, Math.abs(position.x - centerX), Math.abs(position.x + PERSON_NODE_WIDTH - centerX));
    halfHeight = Math.max(halfHeight, Math.abs(position.y - centerY), Math.abs(position.y + PERSON_NODE_HEIGHT - centerY));
  }
  const zoom = Math.min(1, width * 0.85 / (2 * halfWidth), height * 0.85 / (2 * halfHeight));
  return { x: width / 2 - centerX * zoom, y: height / 2 - centerY * zoom, zoom };
}
