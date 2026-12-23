import { describe, expect, it } from 'vitest';
import {
  createFamilyGraph, familyFocusViewport, immediateFamilyIds, layoutFamily, PERSON_NODE_HEIGHT,
  PERSON_NODE_WIDTH, visibleFamilyIds,
} from './familyLayout';
import type { Person } from '../types';

function person(id: string, parentIds: string[] = [], partnerIds: string[] = []): Person {
  return { id, name: id, parentIds, partnerIds, createdBy: 'user' };
}

describe('family tree layout', () => {
  it('uses recorded relationships, deduplicates people, and positions generations and multiple partners', () => {
    const graph = createFamilyGraph([
      person('grandparent'), person('parent', ['grandparent'], ['partner-a', 'partner-b']),
      person('partner-a'), person('partner-b'), person('sibling', ['grandparent']),
      person('child', ['parent', 'partner-a', 'parent', 'missing']),
      person('child', ['parent', 'partner-a', 'parent', 'missing']), person('unrelated'),
    ]);
    const positions = layoutFamily(graph);

    expect(positions.size).toBe(7);
    expect(graph.parents.get('child')).toEqual(new Set(['parent', 'partner-a']));
    expect(graph.partners.get('partner-a')).toEqual(new Set(['parent']));
    expect(positions.get('grandparent')!.y).toBeLessThan(positions.get('parent')!.y);
    expect(positions.get('parent')!.y).toBe(positions.get('partner-a')!.y);
    expect(positions.get('parent')!.y).toBe(positions.get('partner-b')!.y);
    expect(positions.get('child')!.y).toBeGreaterThan(positions.get('parent')!.y);
    expect(immediateFamilyIds(graph, 'parent')).toEqual(new Set([
      'grandparent', 'sibling', 'child', 'partner-a', 'partner-b',
    ]));
  });

  it('collapses descendants without hiding disconnected people and reveals a searched descendant and its ancestors', () => {
    const graph = createFamilyGraph([
      person('a'), person('b'), person('child', ['a', 'b']),
      person('grandchild', ['child']), person('other'),
    ]);
    expect(visibleFamilyIds(graph, new Set(['a']), null)).toEqual(new Set(['a', 'b', 'other']));
    expect(visibleFamilyIds(graph, new Set(['a']), 'grandchild'))
      .toEqual(new Set(['a', 'b', 'child', 'grandchild', 'other']));
    expect(visibleFamilyIds(graph, new Set(), null)).toEqual(new Set(graph.byId.keys()));
  });

  it('orders multiple partners towards their shared children to reduce crossing branches', () => {
    const graph = createFamilyGraph([
      person('central', [], ['first', 'second']), person('first'), person('second'),
      person('first-child', ['central', 'first']), person('second-child', ['central', 'second']),
    ]);
    const positions = layoutFamily(graph);
    const partnersOrder = positions.get('first')!.x - positions.get('second')!.x;
    const childrenOrder = positions.get('first-child')!.x - positions.get('second-child')!.x;
    expect(partnersOrder * childrenOrder).toBeGreaterThan(0);
    const centerX = positions.get('central')!.x;
    expect(centerX).toBeGreaterThan(Math.min(positions.get('first')!.x, positions.get('second')!.x));
    expect(centerX).toBeLessThan(Math.max(positions.get('first')!.x, positions.get('second')!.x));
  });

  it('terminates on cyclic parent records', () => {
    const graph = createFamilyGraph([person('a', ['b']), person('b', ['a']), person('other')]);
    expect(visibleFamilyIds(graph, new Set(['a']), 'a')).toEqual(new Set(['a', 'b', 'other']));
  });

  it('fits immediate relatives around the selected person without moving them off center', () => {
    const positions = new Map([
      ['selected', { x: 100, y: 300 }],
      ['parent', { x: 0, y: 44 }],
      ['partner', { x: 296, y: 300 }],
      ['child', { x: 150, y: 556 }],
    ]);
    const width = 390;
    const height = 300;
    const viewport = familyFocusViewport(positions, 'selected', ['parent', 'partner', 'child'], width, height)!;
    const { zoom } = viewport;
    const centerX = 100 + PERSON_NODE_WIDTH / 2;
    const centerY = 300 + PERSON_NODE_HEIGHT / 2;
    expect(viewport.x + centerX * zoom).toBeCloseTo(width / 2);
    expect(viewport.y + centerY * zoom).toBeCloseTo(height / 2);
    for (const id of ['selected', 'parent', 'partner', 'child']) {
      const position = positions.get(id)!;
      expect(Math.abs(position.x - centerX) * zoom).toBeLessThanOrEqual(width * 0.425);
      expect(Math.abs(position.x + PERSON_NODE_WIDTH - centerX) * zoom).toBeLessThanOrEqual(width * 0.425);
      expect(Math.abs(position.y - centerY) * zoom).toBeLessThanOrEqual(height * 0.425);
      expect(Math.abs(position.y + PERSON_NODE_HEIGHT - centerY) * zoom).toBeLessThanOrEqual(height * 0.425);
    }
    expect(zoom).toBeGreaterThan(0);
    expect(familyFocusViewport(positions, 'selected', [], 390, 300)?.zoom).toBe(1);
    expect(familyFocusViewport(positions, 'selected', [], 0, 300)).toBeNull();
  });

  it('positions hundreds of people without overlapping nodes', () => {
    const records = Array.from({ length: 300 }, (_, i) =>
      person(String(i), i ? [String(Math.floor((i - 1) / 2))] : []));
    const graph = createFamilyGraph(records);
    const positions = layoutFamily(graph);
    const overlaps: string[] = [];
    expect(positions.size).toBe(records.length);
    for (let i = 0; i < records.length; i += 1) {
      const current = positions.get(String(i))!;
      if (i) expect(current.y).toBeGreaterThan(positions.get(String(Math.floor((i - 1) / 2)))!.y);
      for (let j = 0; j < i; j += 1) {
        const other = positions.get(String(j))!;
        if (Math.abs(current.x - other.x) < PERSON_NODE_WIDTH
          && Math.abs(current.y - other.y) < PERSON_NODE_HEIGHT) overlaps.push(`${i}:${j}`);
      }
    }
    expect(overlaps).toEqual([]);
  });
});
