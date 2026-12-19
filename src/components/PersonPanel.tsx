import { useState, type FormEvent } from 'react';
import type { Person } from '../types';
import { getRelatives, validateParentLink } from '../lib/relationships';
import { validatePerson, createPerson, uploadPhoto, addLink, deletePerson } from '../lib/db';
import { useAuth } from '../context/AuthContext';

type Props = { person: Person; people: Person[]; treeId: string; canManageTree: boolean; onClose: () => void };

type RelKey = 'parents' | 'children' | 'siblings' | 'partners' | 'grandparents' | 'grandchildren' | 'auntsUncles' | 'niecesNephews' | 'cousins' | 'inLaws';

export function PersonPanel({ person, people, treeId, canManageTree, onClose }: Props) {
  const { user, admin } = useAuth();
  const canManagePerson = person.createdBy === user?.id || admin || canManageTree;
  const map = Object.fromEntries(people.map((item) => [item.id, item]));
  const relatives = getRelatives(map, person.id);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState<'parent' | 'child' | 'partner'>('partner');
  const [existingId, setExistingId] = useState('');
  const [newPerson, setNewPerson] = useState(false);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');

  function initials() {
    return person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      await uploadPhoto(treeId, person.id, file);
      setMessage('Photo updated.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to upload photo.');
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    let created: Person | null = null;
    try {
      let otherId = existingId;
      if (newPerson) {
        const validation = validatePerson({ name, birthDate, deathDate, parentIds: [], partnerIds: [] });
        if (validation) throw new Error(validation);
        created = await createPerson(treeId, {
          name: name.trim(),
          birthDate: birthDate || undefined,
          deathDate: deathDate || undefined,
        });
        otherId = created.id;
      }
      if (!otherId) throw new Error('Choose an existing person or enter a name.');
      if (otherId === person.id) throw new Error('A person cannot be linked to themselves.');

      const nextMap = created ? { ...map, [created.id]: created } : map;
      if (kind === 'parent') {
        const issue = validateParentLink(nextMap, otherId, person.id);
        if (issue) throw new Error(issue);
        await addLink({ treeId, kind: 'parent', a: otherId, b: person.id });
      } else if (kind === 'child') {
        const issue = validateParentLink(nextMap, person.id, otherId);
        if (issue) throw new Error(issue);
        await addLink({ treeId, kind: 'parent', a: person.id, b: otherId });
      } else {
        if (person.partnerIds.includes(otherId) || nextMap[otherId]?.partnerIds.includes(person.id)) {
          throw new Error('This partner link already exists.');
        }
        if (person.parentIds.includes(otherId) || nextMap[otherId]?.parentIds.includes(person.id)) {
          throw new Error('Parent and child cannot be partners.');
        }
        if (person.partnerIds.length >= 10 || (nextMap[otherId]?.partnerIds.length ?? 0) >= 10) {
          throw new Error('A person can have at most ten partners.');
        }
        await addLink({ treeId, kind: 'partner', a: person.id, b: otherId });
      }
      setMessage('Relationship added.');
      setName('');
      setBirthDate('');
      setDeathDate('');
      setExistingId('');
    } catch (caught) {
      if (created) {
        try {
          await deletePerson({ treeId, id: created.id });
        } catch {
          // The original link error is more useful to the user.
        }
      }
      setError(caught instanceof Error ? caught.message : 'Unable to add relationship.');
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${person.name}?`)) return;
    setError('');
    try {
      await deletePerson({ treeId, id: person.id });
      onClose();
    } catch {
      setError('Unable to delete person.');
    }
  }

  const derivedLabels: Record<RelKey, string> = {
    parents: 'Parents', children: 'Children', siblings: 'Siblings', partners: 'Partners',
    grandparents: 'Grandparents (derived)', grandchildren: 'Grandchildren (derived)',
    auntsUncles: 'Aunts / uncles (derived)', niecesNephews: 'Nieces / nephews (derived)',
    cousins: 'Cousins (derived)', inLaws: 'In-laws (derived)',
  };
  const relKeys: RelKey[] = ['parents', 'children', 'siblings', 'partners', 'grandparents', 'grandchildren', 'auntsUncles', 'niecesNephews', 'cousins', 'inLaws'];

  return (
    <aside className="person-panel" aria-label={`Details for ${person.name}`}>
      <div className="panel-heading">
        <h2>{person.name}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close details">×</button>
      </div>
      {person.photoURL ? (
        <img className="panel-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
      ) : (
        <div className="panel-avatar" aria-hidden="true">{initials()}</div>
      )}
      <dl className="person-dates">
        {person.birthDate && <><dt>Born</dt><dd>{person.birthDate}</dd></>}
        {person.deathDate && <><dt>Died</dt><dd>{person.deathDate}</dd></>}
        {person.gender && <><dt>Gender</dt><dd>{person.gender}</dd></>}
      </dl>
      {person.notes && <p className="notes">{person.notes}</p>}
      {canManagePerson && (
        <label className="upload-label">Upload photo
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void handlePhoto(event.target.files?.[0])} />
        </label>
      )}

      <div className="relative-list">
        {relKeys.map((key) => (
          <div key={key}>
            <strong>{derivedLabels[key]}</strong>
            <span>{relatives[key].length ? relatives[key].map((relative) => relative.name).join(', ') : 'None'}</span>
          </div>
        ))}
      </div>

      <form className="add-relative" onSubmit={handleAdd}>
        <h3>Add a relative</h3>
        <label>Relationship
          <select value={kind} onChange={(event) => setKind(event.target.value as 'parent' | 'child' | 'partner')}>
            <option value="parent">Parent</option>
            <option value="child">Child</option>
            <option value="partner">Partner</option>
          </select>
        </label>
        <label><input type="checkbox" checked={newPerson} onChange={(event) => setNewPerson(event.target.checked)} /> Create a new person</label>
        {newPerson ? (
          <>
            <label>Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} /></label>
            <label>Birth date<input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
            <label>Death date<input type="date" value={deathDate} onChange={(event) => setDeathDate(event.target.value)} /></label>
          </>
        ) : (
          <label>Existing person
            <select value={existingId} onChange={(event) => setExistingId(event.target.value)}>
              <option value="">Choose a person</option>
              {people.filter((item) => item.id !== person.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
        {error && <div role="alert" className="error">{error}</div>}
        {message && <div className="notice">{message}</div>}
        <button className="primary" type="submit">Add relationship</button>
      </form>
      {canManagePerson && (
        <button type="button" className="danger" onClick={handleDelete}>Delete person</button>
      )}
    </aside>
  );
}
