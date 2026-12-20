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
      <Handle type="target" position={Position.Top} />
      {person.photoURL ? (
        <img className="node-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
      ) : (
        <div className="node-avatar" aria-hidden="true">{initials(person.name)}</div>
      )}
      <strong>{person.name}</strong>
      {personYears && <small>{personYears}</small>}
      {personLocation && <small className="node-location">{personLocation}</small>}
      <Handle type="source" position={Position.Bottom} />
    </article>
  );
}

export default memo(PersonNode);
