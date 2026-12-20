import { useEffect, useMemo, useState } from 'react';
import ReactFlow, {
  Background, Controls, MarkerType, ReactFlowProvider, useNodesInitialized,
  type Edge, type Node, type ReactFlowInstance,
} from 'reactflow';
import dagre from 'dagre';
import 'reactflow/dist/style.css';
import type { Person } from '../types';
import { getCalculatedRelationships } from '../lib/relationships';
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
    graph.setGraph({ rankdir: 'TB', ranksep: 100, nodesep: 60 });
    const nodes: Node[] = people.map((person) => ({
      id: person.id,
      type: 'person',
      position: { x: 0, y: 0 },
      draggable: false,
      data: { person, selected: person.id === selectedId },
    }));
    nodes.forEach((node) => graph.setNode(node.id, { width: 180, height: 140 }));
    const edges: Edge[] = [];
    const edgeIds = new Set<string>();
    const directPairs = new Set<string>();
    const pairKey = (a: string, b: string) => [a, b].sort().join(':');
    people.forEach((person) => {
      person.parentIds.forEach((parentId) => {
        if (people.some((p) => p.id === parentId)) {
          const key = `parent-${parentId}-${person.id}`;
          if (!edgeIds.has(key)) {
            edgeIds.add(key);
            edges.push({
              id: key,
              source: parentId,
              target: person.id,
              type: 'smoothstep',
              label: 'Parent → child',
              labelStyle: { fill: '#385644', fontSize: 12, fontWeight: 700 },
              labelBgStyle: { fill: '#f5f8f2', fillOpacity: 0.96 },
              labelBgPadding: [6, 4],
              labelBgBorderRadius: 4,
              style: { stroke: '#4f7055', strokeWidth: 3 },
              markerEnd: { type: MarkerType.ArrowClosed, color: '#4f7055' },
            });
            graph.setEdge(parentId, person.id);
            directPairs.add(pairKey(parentId, person.id));
          }
        }
      });
      person.partnerIds.forEach((partnerId) => {
        if (people.some((p) => p.id === partnerId) && person.id < partnerId) {
          const key = `partner-${person.id}-${partnerId}`;
          edgeIds.add(key);
          edges.push({
            id: key,
            source: person.id,
            target: partnerId,
            type: 'straight',
            label: 'Partner',
            labelStyle: { fill: '#784a45', fontSize: 12, fontWeight: 700 },
            labelBgStyle: { fill: '#fff7f4', fillOpacity: 0.96 },
            labelBgPadding: [6, 4],
            labelBgBorderRadius: 4,
            style: { stroke: '#a96d66', strokeWidth: 3, strokeDasharray: '9 5' },
          });
          directPairs.add(pairKey(person.id, partnerId));
        }
      });
    });
    const peopleMap = Object.fromEntries(people.map((person) => [person.id, person]));
    if (selectedId && peopleMap[selectedId]) {
      getCalculatedRelationships(peopleMap, selectedId).forEach(({ person, relationship }) => {
        if (directPairs.has(pairKey(selectedId, person.id))) return;
        const key = `calculated-${selectedId}-${person.id}`;
        edges.push({
          id: key,
          source: selectedId,
          target: person.id,
          type: 'smoothstep',
          label: relationship,
          labelStyle: { fill: '#465779', fontSize: 11, fontWeight: 600 },
          labelBgStyle: { fill: '#f5f7fb', fillOpacity: 0.96 },
          labelBgPadding: [5, 3],
          labelBgBorderRadius: 4,
          style: { stroke: '#8390a4', strokeWidth: 1.5, strokeDasharray: '3 5' },
        });
      });
    }
    dagre.layout(graph);
    nodes.forEach((node) => {
      const layout = graph.node(node.id);
      node.position = { x: layout.x - 90, y: layout.y - 70 };
    });
    return { nodes, edges };
  }, [people, selectedId]);

  useEffect(() => {
    if (instance && centerRequest && nodesInitialized) {
      const node = nodes.find((item) => item.id === centerRequest.id);
      if (node) {
        instance.setCenter(node.position.x + 90, node.position.y + 70, { zoom: 1.2, duration: 500 });
      }
    }
  }, [centerRequest, instance, nodes, nodesInitialized]);

  return (
    <div className="tree-canvas" aria-label="Interactive family tree">
      {edges.some((edge) => edge.id.startsWith('calculated-')) && (
        <div className="calculated-edge-legend" role="note">
          Dotted connections show calculated relationships for the selected person; they are derived from recorded links and are not saved.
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
        fitView
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
