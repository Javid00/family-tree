import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  Controls, ReactFlowProvider, useNodesInitialized,
  type Node, type ReactFlowInstance,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { Person } from '../types';
import {
  createFamilyGraph, familyFocusViewport, immediateFamilyIds, layoutFamily, PERSON_NODE_HEIGHT,
  PERSON_NODE_WIDTH, visibleFamilyIds,
} from '../lib/familyLayout';
import PersonNode from './PersonNode';
import TreeArtwork, { type ArtworkBranch, type ArtworkTip } from './TreeArtwork';

const nodeTypes = { person: PersonNode, treeArtwork: TreeArtwork };
const PORTRAIT_CENTER_Y = 34;
const BRANCH_TRANSITION_MS = 200;

type Props = {
  people: Person[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  centerRequest: { id: string; nonce: number } | null;
};

export function TreeView(props: Props) {
  return <ReactFlowProvider><TreeViewContent {...props} /></ReactFlowProvider>;
}

function TreeViewContent({ people, selectedId, onSelect, centerRequest }: Props) {
  const [instance, setInstance] = useState<ReactFlowInstance | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [renderedIds, setRenderedIds] = useState<Set<string>>(() => new Set(people.map(({ id }) => id)));
  const [resetPending, setResetPending] = useState(false);
  const [navigationIds, setNavigationIds] = useState<string[] | null>(null);
  const nodesInitialized = useNodesInitialized();
  const canvasRef = useRef<HTMLDivElement>(null);
  const lastCenterRequest = useRef<Props['centerRequest']>(null);
  const lastRevealRequest = useRef<Props['centerRequest']>(null);
  const graph = useMemo(() => createFamilyGraph(people), [people]);
  const positions = useMemo(() => layoutFamily(graph), [graph]);
  const visibleIds = useMemo(() => visibleFamilyIds(graph, collapsed, selectedId), [graph, collapsed, selectedId]);
  const immediateIds = useMemo(() => immediateFamilyIds(graph, selectedId), [graph, selectedId]);

  useEffect(() => {
    setRenderedIds((current) => new Set([...current, ...visibleIds]));
    const timer = window.setTimeout(() => setRenderedIds(new Set(visibleIds)), BRANCH_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [visibleIds]);

  const toggleBranch = useCallback((id: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const { nodes, hasBranches } = useMemo(() => {
    const displayedPeople = graph.people.filter(({ id }) => renderedIds.has(id));
    const nodes: Node[] = displayedPeople.map((person) => ({
      id: person.id,
      type: 'person',
      position: positions.get(person.id)!,
      draggable: false,
      focusable: false,
      data: {
        person,
        selected: person.id === selectedId,
        immediate: immediateIds.has(person.id),
        hasChildren: Boolean(graph.children.get(person.id)?.size),
        collapsed: collapsed.has(person.id),
        onToggle: toggleBranch,
      },
      style: {
        opacity: visibleIds.has(person.id) ? 1 : 0,
        pointerEvents: visibleIds.has(person.id) ? 'auto' : 'none',
        transition: `opacity ${BRANCH_TRANSITION_MS}ms ease`,
      },
    }));

    let hasBranches = false;
    if (nodes.length) {
      const minX = Math.min(...nodes.map((node) => node.position.x)) - 100;
      const minY = Math.min(...nodes.map((node) => node.position.y)) - 100;
      const maxX = Math.max(...nodes.map((node) => node.position.x + PERSON_NODE_WIDTH)) + 100;
      const maxY = Math.max(...nodes.map((node) => node.position.y + PERSON_NODE_HEIGHT)) + 160;
      const tips = nodes.map((node) => ({
        id: node.id,
        x: node.position.x + PERSON_NODE_WIDTH / 2 - minX,
        y: node.position.y + PORTRAIT_CENTER_Y - minY,
      }));
      const tipsById = new Map(tips.map((tip) => [tip.id, tip]));
      const branches: ArtworkBranch[] = [];
      const seenBranches = new Set<string>();
      const usedIds = new Set(tipsById.keys());
      function junctionId(base: string): string {
        let id = base;
        while (usedIds.has(id)) id += ':junction';
        usedIds.add(id);
        return id;
      }
      function addBranch(
        kind: ArtworkBranch['kind'], source: ArtworkTip, target: ArtworkTip,
        highlighted: boolean, fading: boolean,
      ) {
        if (source.id === target.id) return;
        const key = JSON.stringify([kind, source.id, target.id]);
        if (seenBranches.has(key)) return;
        seenBranches.add(key);
        branches.push({ kind, source, target, highlighted, fading });
      }
      const families = new Map<string, { parents: ArtworkTip[]; children: ArtworkTip[] }>();
      for (const person of displayedPeople) {
        const child = tipsById.get(person.id)!;
        const parentIds = [...graph.parents.get(person.id)!].filter((id) => tipsById.has(id)).sort();
        if (parentIds.length) {
          const key = JSON.stringify(parentIds);
          const family = families.get(key) ?? {
            parents: parentIds.map((id) => tipsById.get(id)!),
            children: [],
          };
          family.children.push(child);
          families.set(key, family);
        }
        for (const partnerId of graph.partners.get(person.id)!) {
          const [sourceId, targetId] = [person.id, partnerId].sort();
          const source = tipsById.get(sourceId);
          const target = tipsById.get(targetId);
          if (source && target) addBranch('partner', source, target,
            selectedId === sourceId || selectedId === targetId,
            !visibleIds.has(sourceId) || !visibleIds.has(targetId));
        }
      }
      families.forEach(({ parents, children }, key) => {
        const [first, second] = parents;
        const selectedParent = parents.some(({ id }) => id === selectedId);
        const selectedChild = children.some(({ id }) => id === selectedId);
        if (parents.length === 2 && first.y === second.y
          && children.every((child) => child.y === children[0].y && child.y > first.y)) {
          const upper: ArtworkTip = {
            id: junctionId(`parent-junction-upper:${key}`),
            x: (first.x + second.x) / 2,
            y: first.y + (children[0].y - first.y) * 0.4,
          };
          const lower: ArtworkTip = {
            id: junctionId(`parent-junction-lower:${key}`),
            x: upper.x,
            y: first.y + (children[0].y - first.y) * 0.6,
          };
          parents.forEach((parent) => addBranch('parent', parent, upper,
            parent.id === selectedId || selectedChild, !visibleIds.has(parent.id)));
          addBranch('parent', upper, lower, selectedParent || selectedChild,
            !parents.some(({ id }) => visibleIds.has(id)) || !children.some(({ id }) => visibleIds.has(id)));
          children.forEach((child) => addBranch('parent', lower, child,
            selectedParent || child.id === selectedId, !visibleIds.has(child.id)));
        } else {
          parents.forEach((parent) => children.forEach((child) => addBranch('parent', parent, child,
            parent.id === selectedId || child.id === selectedId,
            !visibleIds.has(parent.id) || !visibleIds.has(child.id))));
        }
      });
      hasBranches = branches.length > 0;
      let artworkId = 'tree-artwork';
      while (graph.byId.has(artworkId)) artworkId += '-background';
      nodes.unshift({
        id: artworkId,
        type: 'treeArtwork',
        position: { x: minX, y: minY },
        data: { width: maxX - minX, height: maxY - minY, branches, hasSelection: Boolean(selectedId && graph.byId.has(selectedId)) },
        selectable: false,
        focusable: false,
        draggable: false,
        connectable: false,
        zIndex: -1,
        style: { width: maxX - minX, height: maxY - minY, pointerEvents: 'none' },
      });
    }
    return { nodes, hasBranches };
  }, [graph, positions, renderedIds, visibleIds, selectedId, immediateIds, collapsed, toggleBranch]);

  const centerPerson = useCallback((id: string, zoom?: number) => {
    const position = positions.get(id);
    if (instance && position && visibleIds.has(id)) {
      void instance.setCenter(position.x + PERSON_NODE_WIDTH / 2, position.y + PERSON_NODE_HEIGHT / 2,
        { zoom: zoom ?? Math.max(0.8, instance.getZoom()), duration: 350 });
    }
  }, [instance, positions, visibleIds]);

  useEffect(() => {
    if (!instance || !centerRequest || centerRequest === lastCenterRequest.current || !nodesInitialized) return;
    const mobile = window.matchMedia('(max-width: 700px)').matches;
    const relatives = mobile ? immediateFamilyIds(graph, centerRequest.id) : new Set<string>();
    if (mobile && centerRequest !== lastRevealRequest.current) {
      lastRevealRequest.current = centerRequest;
      const next = new Set(collapsed);
      const queue = [centerRequest.id, ...relatives];
      const visited = new Set<string>();
      for (let i = 0; i < queue.length; i += 1) {
        const id = queue[i];
        if (visited.has(id)) continue;
        visited.add(id);
        for (const parent of graph.parents.get(id) ?? []) {
          next.delete(parent);
          queue.push(parent);
        }
      }
      if (next.size !== collapsed.size) {
        setCollapsed(next);
        return;
      }
    }
    if (!renderedIds.has(centerRequest.id) || !visibleIds.has(centerRequest.id)
      || [...relatives].some((id) => !renderedIds.has(id) || !visibleIds.has(id))) return;
    const bounds = canvasRef.current?.querySelector('.react-flow')?.getBoundingClientRect();
    const viewport = mobile && bounds
      ? familyFocusViewport(positions, centerRequest.id, relatives, bounds.width, bounds.height)
      : null;
    if (viewport) {
      void instance.setViewport(viewport, { duration: 350 });
    } else {
      centerPerson(centerRequest.id, Math.max(0.8, instance.getZoom()));
    }
    lastCenterRequest.current = centerRequest;
  }, [centerRequest, centerPerson, collapsed, graph, instance, nodesInitialized, positions, renderedIds, visibleIds]);

  const fitPeople = useCallback((ids: Iterable<string>) => {
    const fitNodes = [...ids].filter((id) => visibleIds.has(id)).map((id) => ({ id }));
    if (instance && fitNodes.length) {
      void instance.fitView({ nodes: fitNodes, padding: 0.25, maxZoom: 1.15, duration: 350 });
    }
  }, [instance, visibleIds]);

  useEffect(() => {
    if (resetPending && nodesInitialized && graph.people.every(({ id }) => renderedIds.has(id))) {
      fitPeople(graph.byId.keys());
      setResetPending(false);
    }
  }, [resetPending, nodesInitialized, graph, renderedIds, fitPeople]);

  useEffect(() => {
    if (navigationIds && nodesInitialized
      && navigationIds.every((id) => visibleIds.has(id) && renderedIds.has(id))) {
      fitPeople(navigationIds);
      setNavigationIds(null);
    }
  }, [navigationIds, nodesInitialized, renderedIds, visibleIds, fitPeople]);

  function showChildren(id: string) {
    const children = [...(graph.children.get(id) ?? [])];
    setCollapsed((current) => {
      const next = new Set(current);
      const ancestors = [id, ...children.flatMap((childId) => [...(graph.parents.get(childId) ?? [])])];
      const visited = new Set<string>();
      for (let i = 0; i < ancestors.length; i += 1) {
        const ancestor = ancestors[i];
        if (visited.has(ancestor)) continue;
        visited.add(ancestor);
        next.delete(ancestor);
        ancestors.push(...(graph.parents.get(ancestor) ?? []));
      }
      return next;
    });
    setNavigationIds([id, ...children]);
  }

  const selectedParents = selectedId ? graph.parents.get(selectedId) : undefined;
  const selectedChildren = selectedId ? graph.children.get(selectedId) : undefined;

  return (
    <div ref={canvasRef} className="tree-canvas" role="region" aria-label="Interactive family tree" tabIndex={-1}>
      {hasBranches && (
        <div className="tree-branch-legend" aria-label="Branch key">
          <span><i className="branch-key branch-key--parent" aria-hidden="true" />Parent and child</span>
          <span><i className="branch-key branch-key--partner" aria-hidden="true" />Partners</span>
          <span>Faint tree branches are decorative</span>
        </div>
      )}
      <div className="tree-toolbar" aria-label="Tree navigation">
        <button type="button" disabled={!selectedId} onClick={() => selectedId && centerPerson(selectedId)}>Center selected</button>
        <button type="button" disabled={!selectedParents?.size} onClick={() => selectedId && fitPeople([selectedId, ...selectedParents ?? []])}>Parents</button>
        <button type="button" disabled={!selectedChildren?.size} onClick={() => selectedId && showChildren(selectedId)}>Children</button>
        <button type="button" onClick={() => fitPeople(visibleIds)}>Fit visible</button>
        <button type="button" onClick={() => { setNavigationIds(null); setCollapsed(new Set()); setResetPending(true); }}>Reset view</button>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        onInit={setInstance}
        onNodeClick={(_, node) => { if (node.type === 'person') onSelect(node.id); }}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        minZoom={0.005}
        maxZoom={2}
        fitView
      >
        <Controls showFitView={false} showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
