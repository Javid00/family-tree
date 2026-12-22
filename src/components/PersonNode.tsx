import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { Person } from '../types';

type NodeData = {
  person: Person;
  selected: boolean;
  immediate: boolean;
  hasChildren: boolean;
  collapsed: boolean;
  onToggle: (id: string) => void;
};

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
    <article className={`person-node${data.selected ? ' selected' : ''}${data.immediate ? ' immediate' : ''}`} aria-label={person.name}>
      <button type="button" className="person-details-trigger nodrag nopan" aria-label={`Open ${person.name}'s profile`}>
        <div className="node-portrait">
          {person.photoURL ? (
            <img className="node-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
          ) : (
            <div className="node-avatar" aria-hidden="true">{initials(person.name)}</div>
          )}
        </div>
        <strong title={person.name}>{person.name}</strong>
        {personYears && <small>{personYears}</small>}
        {personLocation && <small className="node-location">{personLocation}</small>}
      </button>
      {data.hasChildren && (
        <button
          type="button"
          className="branch-toggle nodrag nopan"
          aria-label={`${data.collapsed ? 'Expand' : 'Collapse'} descendants of ${person.name}`}
          aria-expanded={!data.collapsed}
          title={data.collapsed ? 'Show descendants' : 'Hide descendants, including shared descendants'}
          onClick={(event) => { event.stopPropagation(); data.onToggle(person.id); }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <span aria-hidden="true">{data.collapsed ? '+' : '−'}</span>
        </button>
      )}
    </article>
  );
}

export default memo(PersonNode);
