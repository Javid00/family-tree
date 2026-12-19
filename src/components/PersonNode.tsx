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

function PersonNode({ data }: NodeProps<NodeData>) {
  const { person } = data;
  return (
    <article className={`person-node ${data.selected ? 'selected' : ''}`} aria-label={person.name}>
      <Handle type="target" position={Position.Top} />
      {person.photoURL ? (
        <img className="node-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
      ) : (
        <div className="node-avatar" aria-hidden="true">{initials(person.name)}</div>
      )}
      <strong>{person.name}</strong>
      {years(person) && <small>{years(person)}</small>}
      <Handle type="source" position={Position.Bottom} />
    </article>
  );
}

export default memo(PersonNode);
