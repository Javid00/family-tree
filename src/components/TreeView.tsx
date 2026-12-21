import { useEffect, useMemo, useState } from 'react';
import ReactFlow, {
  Background, Controls, MarkerType, ReactFlowProvider, useNodesInitialized,
  type Edge, type Node, type ReactFlowInstance,
} from 'reactflow';
import dagre from 'dagre';
import 'reactflow/dist/style.css';
import type { Person } from '../types';
import { getCalculatedRelationships } from '../lib/relationships';
import {
  GENERATION_GAP,
  GROUP_GAP,
  layoutFocusedPeople,
  PARTNER_GAP,
  PERSON_NODE_HEIGHT,
  PERSON_NODE_WIDTH,
} from '../lib/familyLayout';
import PersonNode from './PersonNode';

type Props = {
  people: Person[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  centerRequest: { id: string; nonce: number } | null;
};

export function TreeView({ people, selectedId, onSelect, centerRequest }: Props) {
  return (
    <ReactFlowProvider>
      <TreeViewContent people={people} selectedId={selectedId} onSelect={onSelect} centerRequest={centerRequest} />
    </ReactFlowProvider>
  );
}

function TreeViewContent({ people, selectedId, onSelect, centerRequest }: Props) {
  const [instance, setInstance] = useState<ReactFlowInstance | null>(null);
  const nodesInitialized = useNodesInitialized();

  const { nodes, edges } = useMemo(() => {
    const graph = new dagre.graphlib.Graph();
    graph.setDefaultEdgeLabel(() => ({}));
    graph.setGraph({ rankdir: 'TB', ranksep: GENERATION_GAP, nodesep: GROUP_GAP });
    const groupParent = new Map(people.map((person) => [person.id, person.id]));
    function findGroup(personId: string): string {
      const parentId = groupParent.get(personId);
      if (!parentId || parentId === personId) return personId;
      const rootId = findGroup(parentId);
      groupParent.set(personId, rootId);
      return rootId;
    }
    function joinPartners(a: string, b: string) {
      const aRoot = findGroup(a);
      const bRoot = findGroup(b);
      if (aRoot !== bRoot) groupParent.set(bRoot, aRoot);
    }
    const peopleById = new Map(people.map((person) => [person.id, person]));
    people.forEach((person) => {
      person.partnerIds.forEach((partnerId) => {
        if (peopleById.has(partnerId)) joinPartners(person.id, partnerId);
      });
    });

    const partnerGroups = new Map<string, Person[]>();
    people.forEach((person) => {
      const rootId = findGroup(person.id);
      const group = partnerGroups.get(rootId) ?? [];
      group.push(person);
      partnerGroups.set(rootId, group);
    });
    partnerGroups.forEach((members) => members.sort((a, b) => {
      if (a.birthDate && b.birthDate) {
        return a.birthDate.localeCompare(b.birthDate)
          || a.name.localeCompare(b.name)
          || a.id.localeCompare(b.id);
      }
      if (a.birthDate) return -1;
      if (b.birthDate) return 1;
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    }));
    const groupIdFor = (personId: string) => `partner-group-${findGroup(personId)}`;
    const groupIdForPerson = new Map(people.map((person) => [person.id, groupIdFor(person.id)]));
    const layoutPartnerGroups = new Map<string, Person[]>(
      [...partnerGroups].map(([rootId, members]) => [`partner-group-${rootId}`, members]),
    );
    const groupWidths = new Map<string, number>();
    partnerGroups.forEach((members, rootId) => {
      const groupId = `partner-group-${rootId}`;
      const width = members.length * PERSON_NODE_WIDTH + Math.max(0, members.length - 1) * PARTNER_GAP;
      groupWidths.set(groupId, width);
      graph.setNode(groupId, { width, height: PERSON_NODE_HEIGHT });
    });
    const layoutEdges = new Set<string>();
    people.forEach((child) => {
      child.parentIds.forEach((parentId) => {
        if (!peopleById.has(parentId)) return;
        const parentGroupId = groupIdFor(parentId);
        const childGroupId = groupIdFor(child.id);
        if (parentGroupId === childGroupId) return;
        const key = `${parentGroupId}->${childGroupId}`;
        if (layoutEdges.has(key)) return;
        layoutEdges.add(key);
        graph.setEdge(parentGroupId, childGroupId);
      });
    });

    const focusedLayout = selectedId && peopleById.has(selectedId)
      ? layoutFocusedPeople(people, layoutPartnerGroups, groupIdForPerson, selectedId)
      : null;
    const displayedPeople = focusedLayout
      ? people.filter((person) => focusedLayout.visiblePersonIds.has(person.id))
      : people;
    const nodes: Node[] = displayedPeople.map((person) => ({
      id: person.id,
      type: 'person',
      position: { x: 0, y: 0 },
      draggable: false,
      data: { person, selected: person.id === selectedId },
    }));
    const edges: Edge[] = [];
    const displayedPersonIds = new Set(displayedPeople.map((person) => person.id));
    const parentEdgeIds = new Set<string>();
    const directPairs = new Set<string>();
    const pairKey = (a: string, b: string) => [a, b].sort().join(':');
    people.forEach((person) => {
      person.parentIds.forEach((parentId) => {
        if (displayedPersonIds.has(parentId) && displayedPersonIds.has(person.id)) {
          const key = `parent-${parentId}-${person.id}`;
          if (parentEdgeIds.has(key)) return;
          parentEdgeIds.add(key);
          edges.push({
            id: key,
            source: parentId,
            target: person.id,
            sourceHandle: 'parent-source-bottom',
            targetHandle: 'parent-target-top',
            type: 'smoothstep',
            style: { stroke: '#4f7055', strokeWidth: 3 },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#4f7055' },
          });
          directPairs.add(pairKey(parentId, person.id));
        }
      });
    });

    const partnerPairs = new Map<string, [string, string]>();
    people.forEach((person) => {
      person.partnerIds.forEach((partnerId) => {
        if (!peopleById.has(partnerId) || person.id === partnerId) return;
        const [a, b] = [person.id, partnerId].sort();
        partnerPairs.set(`${a}:${b}`, [a, b]);
        directPairs.add(pairKey(a, b));
      });
    });

    dagre.layout(graph);
    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    partnerGroups.forEach((members, rootId) => {
      const groupId = `partner-group-${rootId}`;
      const layout = graph.node(groupId);
      const width = groupWidths.get(groupId) ?? PERSON_NODE_WIDTH;
      const left = layout.x - width / 2;
      members.forEach((person, index) => {
        const node = nodesById.get(person.id);
        const focusedPosition = focusedLayout?.positions.get(person.id);
        if (node) node.position = focusedPosition ?? {
          x: left + index * (PERSON_NODE_WIDTH + PARTNER_GAP),
          y: layout.y - PERSON_NODE_HEIGHT / 2,
        };
      });
    });

    partnerPairs.forEach(([a, b]) => {
      const aNode = nodesById.get(a);
      const bNode = nodesById.get(b);
      if (!aNode || !bNode) return;
      const aIsLeft = aNode.position.x < bNode.position.x;
      edges.push({
        id: `partner-${a}-${b}`,
        source: a,
        target: b,
        sourceHandle: aIsLeft ? 'partner-source-right' : 'partner-source-left',
        targetHandle: aIsLeft ? 'partner-target-left' : 'partner-target-right',
        type: 'straight',
        style: { stroke: '#a96d66', strokeWidth: 3, strokeDasharray: '9 5' },
      });
    });

    if (selectedId && peopleById.has(selectedId)) {
      const peopleMap = Object.fromEntries(people.map((person) => [person.id, person]));
      getCalculatedRelationships(peopleMap, selectedId).forEach(({ person }) => {
        if (directPairs.has(pairKey(selectedId, person.id))) return;
        const sourceNode = nodesById.get(selectedId);
        const targetNode = nodesById.get(person.id);
        if (!sourceNode || !targetNode) return;
        const sameLevel = Math.abs(sourceNode.position.y - targetNode.position.y) < 1;
        const sourceIsLeft = sourceNode.position.x < targetNode.position.x;
        const sourceAboveTarget = sourceNode.position.y < targetNode.position.y;
        const sourceHandle = sameLevel
          ? sourceIsLeft ? 'partner-source-right' : 'partner-source-left'
          : sourceAboveTarget ? 'parent-source-bottom' : 'parent-source-top';
        const targetHandle = sameLevel
          ? sourceIsLeft ? 'partner-target-left' : 'partner-target-right'
          : sourceAboveTarget ? 'parent-target-top' : 'parent-target-bottom';
        const key = `calculated-${selectedId}-${person.id}`;
        edges.push({
          id: key,
          source: selectedId,
          target: person.id,
          sourceHandle,
          targetHandle,
          type: 'smoothstep',
          style: { stroke: '#8390a4', strokeWidth: 1.5, strokeDasharray: '3 5' },
        });
      });
    }
    return { nodes, edges };
  }, [people, selectedId]);

  useEffect(() => {
    if (instance && centerRequest && nodesInitialized) {
      const node = nodes.find((item) => item.id === centerRequest.id);
      if (node) {
        instance.setCenter(node.position.x + PERSON_NODE_WIDTH / 2, node.position.y + PERSON_NODE_HEIGHT / 2, { zoom: 1.2, duration: 500 });
      }
    }
  }, [centerRequest, instance, nodes, nodesInitialized]);

  return (
    <div className="tree-canvas" aria-label="Interactive family tree">
      {selectedId && (
        <div className="calculated-edge-legend" role="note">
          The selected person is centered; connected family members are arranged by generation and birth date.
          {edges.some((edge) => edge.id.startsWith('calculated-'))
            && ' Dotted connections show calculated relationships derived from recorded links; they are not saved.'}
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onInit={setInstance}
        onNodeClick={(_, node) => onSelect(node.id)}
        nodeTypes={{ person: PersonNode }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        minZoom={0.2}
        maxZoom={2}
        fitView={!selectedId}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
