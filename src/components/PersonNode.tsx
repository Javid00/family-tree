import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import type { Person } from '../types';

type NodeData = { person: Person; selected: boolean };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

function years(person: Person) {
  const birth = person.birthDate?.slice(0, 4);
  const death = person.deathDate?.slice(0, 4);
  if (!birth && !death) return '';
  return `${birth || '?'}–${death || ''}`;
}

function location(person: Person) {
  return [person.city, person.country].filter(Boolean).join(', ');
}

function PersonNode({ data }: NodeProps<NodeData>) {
  const { person } = data;
  const personYears = years(person);
  const personLocation = location(person);
  return (
    <article className={`person-node ${data.selected ? 'selected' : ''}`} aria-label={person.name}>
      <div className="node-portrait">
        <Handle id="parent-source-top" className="node-edge-handle" type="source" position={Position.Top} />
        <Handle id="parent-target-top" className="node-edge-handle" type="target" position={Position.Top} />
        <Handle id="parent-source-bottom" className="node-edge-handle" type="source" position={Position.Bottom} />
        <Handle id="parent-target-bottom" className="node-edge-handle" type="target" position={Position.Bottom} />
        <Handle id="partner-source-left" className="node-edge-handle" type="source" position={Position.Left} />
        <Handle id="partner-target-left" className="node-edge-handle" type="target" position={Position.Left} />
        <Handle id="partner-source-right" className="node-edge-handle" type="source" position={Position.Right} />
        <Handle id="partner-target-right" className="node-edge-handle" type="target" position={Position.Right} />
        {person.photoURL ? (
          <img className="node-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
        ) : (
          <div className="node-avatar" aria-hidden="true">{initials(person.name)}</div>
        )}
      </div>
      <strong>{person.name}</strong>
      {personYears && <small>{personYears}</small>}
      {personLocation && <small className="node-location">{personLocation}</small>}
    </article>
  );
}

export default memo(PersonNode);
