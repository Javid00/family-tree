import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Gender, Person } from '../types';
import {
  getCalculatedRelationships, getPotentialSurnameMatches, noParentForSiblingMessage, parentsOf, planSiblingLinks, validateParentLink,
} from '../lib/relationships';
import { validatePerson, validatePhoto, createPerson, uploadPhoto, addLink, removeLink, updatePersonDetails, deletePerson } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import { GenderSelect } from './GenderSelect';
import { DateField } from './DateField';

type Props = {
  person: Person;
  people: Person[];
  treeId: string;
  canManageTree: boolean;
  onPeopleChanged: () => Promise<boolean>;
  onClose: () => void;
};

type DirectRelationship = {
  id: string;
  kind: 'parent' | 'partner';
  a: string;
  b: string;
  role: 'Parent' | 'Child' | 'Partner';
  otherName: string;
};

type FaceBox = { x: number; y: number; width: number; height: number };
type DetectedFace = { boundingBox: FaceBox };
type LocalFaceDetector = { detect(image: ImageBitmap): Promise<DetectedFace[]> };
type FaceDetectorConstructor = new (options?: { maxDetectedFaces?: number; fastMode?: boolean }) => LocalFaceDetector;
type PhotoChoice = { label: string; blob: Blob; previewURL: string };

async function cropFace(image: ImageBitmap, box: FaceBox): Promise<Blob> {
  const side = Math.min(image.width, image.height, Math.max(box.width, box.height) * 2.2);
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const sourceX = Math.max(0, Math.min(image.width - side, centerX - side / 2));
  const sourceY = Math.max(0, Math.min(image.height - side, centerY - side / 2));
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to prepare the selected face crop.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, sourceX, sourceY, side, side, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Unable to create the selected face crop.');
  return blob;
}

export function PersonPanel({ person, people, treeId, canManageTree, onPeopleChanged, onClose }: Props) {
  const { user, admin } = useAuth();
  const canDeletePerson = person.createdBy === user?.id || admin || canManageTree;
  const map = Object.fromEntries(people.map((item) => [item.id, item]));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState<'' | 'parent' | 'child' | 'partner' | 'sibling'>('');
  const [existingId, setExistingId] = useState('');
  const [newPerson, setNewPerson] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newGender, setNewGender] = useState<Gender | ''>('');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [removingRelationship, setRemovingRelationship] = useState<string | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsBirthDate, setDetailsBirthDate] = useState('');
  const [detailsDeathDate, setDetailsDeathDate] = useState('');
  const [detailsFirstName, setDetailsFirstName] = useState('');
  const [detailsLastName, setDetailsLastName] = useState('');
  const [detailsCity, setDetailsCity] = useState('');
  const [detailsCountry, setDetailsCountry] = useState('');
  const [detailsGender, setDetailsGender] = useState<Gender | ''>('');
  const [detailsNotes, setDetailsNotes] = useState('');
  const [photoChoices, setPhotoChoices] = useState<PhotoChoice[]>([]);
  const [photoPreviewURL, setPhotoPreviewURL] = useState('');
  const [manualPhotoFile, setManualPhotoFile] = useState<File | null>(null);
  const [detectingFaces, setDetectingFaces] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 700px)').matches) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && !panel.contains(active)) {
      const tree = active.closest('.tree-canvas');
      previousFocusRef.current = tree instanceof HTMLElement ? tree : active;
    }
    const tree = panel.parentElement?.querySelector<HTMLElement>('.tree-canvas');
    if (tree) window.scrollBy({ top: panel.getBoundingClientRect().top - tree.getBoundingClientRect().height, behavior: 'auto' });
    panel.scrollTop = 0;
    panel.focus({ preventScroll: true });
  }, [person.id]);

  useEffect(() => () => {
    const previous = previousFocusRef.current;
    window.requestAnimationFrame(() => {
      if (previous?.isConnected && document.activeElement === document.body) previous.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    setEditingDetails(false);
    setPhotoChoices([]);
    setPhotoPreviewURL('');
    setManualPhotoFile(null);
    setError('');
    setMessage('');
  }, [person.id]);

  useEffect(() => () => photoChoices.forEach((choice) => URL.revokeObjectURL(choice.previewURL)), [photoChoices]);
  useEffect(() => () => {
    if (photoPreviewURL) URL.revokeObjectURL(photoPreviewURL);
  }, [photoPreviewURL]);

  function initials() {
    return person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    setError('');
    setMessage('');
    setPhotoChoices([]);
    const invalidPhoto = await validatePhoto(file);
    if (invalidPhoto) {
      setError(invalidPhoto);
      return;
    }
    setManualPhotoFile(file);
    setPhotoPreviewURL(URL.createObjectURL(file));
    const Detector = (window as Window & { FaceDetector?: FaceDetectorConstructor }).FaceDetector;
    if (typeof createImageBitmap !== 'function') {
      setPhotoChoices([{ label: 'Use full photo', blob: file, previewURL: URL.createObjectURL(file) }]);
      setMessage('This browser cannot create local face crops. Select “Use full photo” to save the image as-is.');
      return;
    }
    if (!Detector) {
      setPhotoChoices([{ label: 'Use full photo', blob: file, previewURL: URL.createObjectURL(file) }]);
      setMessage('Automatic face detection is unavailable in this browser. Click a face below to crop it, or use the full photo.');
      return;
    }

    setDetectingFaces(true);
    let image: ImageBitmap | null = null;
    try {
      const bitmap = await createImageBitmap(file);
      image = bitmap;
      const faces = await new Detector({ maxDetectedFaces: 10, fastMode: true }).detect(bitmap);
      if (!faces.length) {
        setPhotoChoices([{ label: 'Use full photo', blob: file, previewURL: URL.createObjectURL(file) }]);
        setMessage('No faces were detected. Click a face in the photo below to create a crop.');
        return;
      }
      const choices = await Promise.all(faces.map(async (face, index) => ({
        label: `Detected face ${index + 1}`,
        blob: await cropFace(bitmap, face.boundingBox),
        previewURL: '',
      })));
      setPhotoChoices(choices.map((choice) => ({ ...choice, previewURL: URL.createObjectURL(choice.blob) })));
      setMessage('Choose the face crop for this person. The photo stays in your browser until you select a crop.');
    } catch (caught) {
      setError(caught instanceof Error
        ? `Local face detection failed: ${caught.message}`
        : 'Local face detection failed. You can still select a crop manually.');
      setPhotoChoices([{ label: 'Use full photo', blob: file, previewURL: URL.createObjectURL(file) }]);
      setMessage('Click a face in the photo below to create a crop.');
    } finally {
      image?.close();
      setDetectingFaces(false);
    }
  }

  async function handleManualFacePick(imageElement: HTMLImageElement, clientX: number, clientY: number) {
    if (!manualPhotoFile) return;
    const bounds = imageElement.getBoundingClientRect();
    const x = ((clientX - bounds.left) / bounds.width) * imageElement.naturalWidth;
    const y = ((clientY - bounds.top) / bounds.height) * imageElement.naturalHeight;
    let image: ImageBitmap | null = null;
    try {
      image = await createImageBitmap(manualPhotoFile);
      const faceSide = Math.min(image.width, image.height) * 0.18;
      const crop = await cropFace(image, {
        x: x - faceSide / 2,
        y: y - faceSide / 2,
        width: faceSide,
        height: faceSide,
      });
      setPhotoChoices([{ label: 'Manual face crop', blob: crop, previewURL: URL.createObjectURL(crop) }]);
      setMessage('Crop ready. Select “Use this crop” to save it to this person.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create a manual face crop.');
    } finally {
      image?.close();
    }
  }

  async function handleChoosePhoto(choice: PhotoChoice) {
    setError('');
    setMessage('');
    setUploadingPhoto(true);
    try {
      await uploadPhoto(treeId, person.id, choice.blob);
      const refreshed = await onPeopleChanged();
      setPhotoChoices([]);
      setPhotoPreviewURL('');
      setManualPhotoFile(null);
      setMessage(refreshed ? 'Photo updated.' : 'Photo saved, but the tree could not be refreshed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  function startEditingDetails() {
    const names = person.name.trim().split(/\s+/);
    setDetailsFirstName(person.firstName ?? names[0] ?? '');
    setDetailsLastName(person.lastName ?? names.slice(1).join(' '));
    setDetailsBirthDate(person.birthDate ?? '');
    setDetailsDeathDate(person.deathDate ?? '');
    setDetailsCity(person.city ?? '');
    setDetailsCountry(person.country ?? '');
    setDetailsGender(person.gender ?? '');
    setDetailsNotes(person.notes ?? '');
    setError('');
    setMessage('');
    setEditingDetails(true);
  }

  async function handleSaveDetails(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setSavingDetails(true);
    try {
      const name = [detailsFirstName.trim(), detailsLastName.trim()].filter(Boolean).join(' ');
      const validation = validatePerson({
        name,
        firstName: detailsFirstName,
        lastName: detailsLastName,
        birthDate: detailsBirthDate,
        deathDate: detailsDeathDate,
        city: detailsCity,
        country: detailsCountry,
        gender: detailsGender || undefined,
        notes: detailsNotes,
      });
      if (validation) throw new Error(validation);
      await updatePersonDetails(treeId, person.id, {
        name,
        firstName: detailsFirstName,
        lastName: detailsLastName,
        birthDate: detailsBirthDate || undefined,
        deathDate: detailsDeathDate || undefined,
        city: detailsCity,
        country: detailsCountry,
        gender: detailsGender || undefined,
        notes: detailsNotes,
      });
      const refreshed = await onPeopleChanged();
      setEditingDetails(false);
      setMessage(refreshed ? 'Person details updated.' : 'Details saved, but the tree could not be refreshed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update person details.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    let created: Person | null = null;
    try {
      if (!kind) throw new Error('Choose a relationship.');
      let otherId = existingId;
      if (newPerson) {
        // A new person has no parents, so fail before creating them.
        if (kind === 'sibling' && !parentsOf(map, person.id).length) throw new Error(noParentForSiblingMessage(person.name));
        if (!newGender) throw new Error('Gender is required.');
        const name = [newFirstName.trim(), newLastName.trim()].filter(Boolean).join(' ');
        const validation = validatePerson({
          name, firstName: newFirstName, lastName: newLastName, gender: newGender, birthDate, deathDate, parentIds: [], partnerIds: [],
        });
        if (validation) throw new Error(validation);
        created = await createPerson(treeId, {
          name,
          firstName: newFirstName.trim(),
          lastName: newLastName.trim(),
          gender: newGender,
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
      } else if (kind === 'sibling') {
        const { childId, parentIds } = planSiblingLinks(nextMap, person.id, otherId);
        const added: string[] = [];
        try {
          for (const parentId of parentIds) {
            await addLink({ treeId, kind: 'parent', a: parentId, b: childId });
            added.push(parentId);
          }
        } catch (caught) {
          for (const parentId of added) {
            await removeLink({ treeId, kind: 'parent', a: parentId, b: childId }).catch(() => undefined);
          }
          throw caught;
        }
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
      const refreshed = await onPeopleChanged();
      setMessage(refreshed ? 'Relationship added.' : 'Relationship added, but the tree could not be refreshed.');
      setNewFirstName('');
      setNewLastName('');
      setNewGender('');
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

  async function handleRemoveRelationship(relationship: DirectRelationship) {
    const description = `${relationship.role.toLowerCase()} relationship with ${relationship.otherName}`;
    if (!window.confirm(`Remove the ${description}?`)) return;
    setError('');
    setMessage('');
    setRemovingRelationship(relationship.id);
    try {
      await removeLink({
        treeId,
        kind: relationship.kind,
        a: relationship.a,
        b: relationship.b,
      });
      const refreshed = await onPeopleChanged();
      setMessage(refreshed ? 'Relationship removed.' : 'Relationship removed, but the tree could not be refreshed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to remove relationship.');
    } finally {
      setRemovingRelationship(null);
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

  const directRelationships: DirectRelationship[] = [
    ...person.parentIds.flatMap((id): DirectRelationship[] => {
      const relative = map[id];
      return relative ? [{
        id: `parent-${id}`,
        kind: 'parent',
        a: id,
        b: person.id,
        role: 'Parent',
        otherName: relative.name,
      }] : [];
    }),
    ...people.filter((item) => item.parentIds.includes(person.id)).map((child): DirectRelationship => ({
      id: `child-${child.id}`,
      kind: 'parent',
      a: person.id,
      b: child.id,
      role: 'Child',
      otherName: child.name,
    })),
    ...Array.from(new Set([
      ...person.partnerIds,
      ...people.filter((item) => item.partnerIds.includes(person.id)).map((item) => item.id),
    ])).flatMap((id): DirectRelationship[] => {
      const relative = map[id];
      return relative ? [{
        id: `partner-${id}`,
        kind: 'partner',
        a: person.id,
        b: id,
        role: 'Partner',
        otherName: relative.name,
      }] : [];
    }),
  ];
  const calculatedRelationships = getCalculatedRelationships(map, person.id);
  const potentialSurnameMatches = getPotentialSurnameMatches(map, person.id);

  return (
    <aside ref={panelRef} className="person-panel" aria-label={`Details for ${person.name}`} tabIndex={-1}>
      <div className="panel-heading">
        <h2>{person.name}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close details">×</button>
      </div>
      {person.photoURL ? (
        <img className="panel-photo" src={person.photoURL} alt={`Photo of ${person.name}`} referrerPolicy="no-referrer" />
      ) : (
        <div className="panel-avatar" aria-hidden="true">{initials()}</div>
      )}
      {!editingDetails && (
        <>
          <dl className="person-dates">
            {person.birthDate && <><dt>Born</dt><dd>{person.birthDate}</dd></>}
            {person.deathDate && <><dt>Died</dt><dd>{person.deathDate}</dd></>}
            {(person.city || person.country) && <><dt>Lives in</dt><dd>{[person.city, person.country].filter(Boolean).join(', ')}</dd></>}
            {person.gender && <><dt>Gender</dt><dd>{person.gender}</dd></>}
          </dl>
          <button type="button" onClick={startEditingDetails}>Edit person</button>
        </>
      )}
      {editingDetails && (
        <form className="person-details-form" onSubmit={handleSaveDetails}>
          <h3>Edit person</h3>
          <label>First name<input value={detailsFirstName} onChange={(event) => setDetailsFirstName(event.target.value)} maxLength={100} required /></label>
          <label>Last name<input value={detailsLastName} onChange={(event) => setDetailsLastName(event.target.value)} maxLength={100} /></label>
          <label>Gender
            <GenderSelect value={detailsGender} onChange={setDetailsGender} />
          </label>
          <DateField label="Birth date" value={detailsBirthDate} onChange={setDetailsBirthDate} />
          <DateField label="Death date" value={detailsDeathDate} onChange={setDetailsDeathDate} />
          <label>City where they live<input value={detailsCity} onChange={(event) => setDetailsCity(event.target.value)} maxLength={100} /></label>
          <label>Country where they live<input value={detailsCountry} onChange={(event) => setDetailsCountry(event.target.value)} maxLength={100} /></label>
          <label>Notes<textarea value={detailsNotes} onChange={(event) => setDetailsNotes(event.target.value)} maxLength={1000} rows={4} /></label>
          <div className="photo-editor">
            <label className="upload-label">Choose photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={detectingFaces || uploadingPhoto}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  void handlePhoto(file);
                }}
              />
            </label>
            <p>Face detection and crop selection happen in this browser. Only the photo or crop you select is uploaded.</p>
            {detectingFaces && <p role="status">Detecting faces on this device…</p>}
            {manualPhotoFile && photoPreviewURL && typeof createImageBitmap === 'function' && (
              <div>
                <p>Click the center of a face to create a crop manually.</p>
                <button
                  type="button"
                  className="photo-crop-target"
                  aria-label="Click a face in this photo to crop it"
                  onClick={(event) => {
                    const image = event.currentTarget.querySelector('img');
                    if (image) {
                      const bounds = image.getBoundingClientRect();
                      const x = event.detail === 0 ? bounds.left + bounds.width / 2 : event.clientX;
                      const y = event.detail === 0 ? bounds.top + bounds.height / 2 : event.clientY;
                      void handleManualFacePick(image, x, y);
                    }
                  }}
                >
                  <img src={photoPreviewURL} alt="" />
                </button>
              </div>
            )}
            {!!photoChoices.length && (
              <div className="photo-choices">
                {photoChoices.map((choice, index) => (
                  <div className="photo-choice" key={`${choice.label}-${index}`}>
                    <img src={choice.previewURL} alt={choice.label} />
                    <span>{choice.label}</span>
                    <button type="button" disabled={uploadingPhoto} onClick={() => void handleChoosePhoto(choice)}>
                      {uploadingPhoto ? 'Saving…' : 'Use this crop'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="person-details-actions">
            <button type="button" disabled={savingDetails || uploadingPhoto} onClick={() => setEditingDetails(false)}>Cancel</button>
            <button className="primary" type="submit" disabled={savingDetails}>{savingDetails ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>
      )}
      {!editingDetails && person.notes && <p className="notes">{person.notes}</p>}
      {error && <div role="alert" className="error">{error}</div>}
      {message && <div role="status" className="notice">{message}</div>}
      <section className="relationship-editor" aria-label="Edit relationships">
        <h3>Edit direct relationships</h3>
        {directRelationships.length ? (
          <ul>
            {directRelationships.map((relationship) => (
              <li key={relationship.id}>
                <span><strong>{relationship.role}</strong>: {relationship.otherName}</span>
                <button
                  type="button"
                  disabled={removingRelationship !== null}
                  onClick={() => void handleRemoveRelationship(relationship)}
                >{removingRelationship === relationship.id ? 'Removing…' : 'Remove'}</button>
              </li>
            ))}
          </ul>
        ) : <p>No direct relationships yet.</p>}
        <p>To correct a relationship, remove it here, then add the correct type below.</p>
      </section>
      <section className="calculated-relatives" aria-label="Calculated family relationships">
        <h3>Calculated family relationships</h3>
        <p>Based on parent links and recorded partner links (assumed current).</p>
        {calculatedRelationships.length ? (
          <ul>
            {calculatedRelationships.map(({ person: relative, relationship }) => (
              <li key={relative.id}>
                <span>{relative.name}</span>
                <small>{relationship}</small>
              </li>
            ))}
          </ul>
        ) : <p>No connected family relationships are recorded.</p>}
      </section>
      {!!potentialSurnameMatches.length && (
        <section className="calculated-relatives" aria-label="Possible surname matches">
          <h3>Possible relatives with the same last name</h3>
          <p>These are hints only. A shared last name does not confirm a family relationship.</p>
          <ul>
            {potentialSurnameMatches.map((relative) => (
              <li key={relative.id}>
                <span>{relative.name}</span>
                <small>Possible match</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form className="add-relative" onSubmit={handleAdd}>
        <h3>Add a relative</h3>
        <label>Relationship of {person.name} to the other person
          <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} required>
            <option value="" disabled>Choose a relationship</option>
            <option value="parent">Child of the other person</option>
            <option value="child">Parent of the other person</option>
            <option value="partner">Partner of the other person</option>
            <option value="sibling">Sibling of the other person</option>
          </select>
        </label>
        <label><input type="checkbox" checked={newPerson} onChange={(event) => setNewPerson(event.target.checked)} /> Create a new person</label>
        {newPerson ? (
          <>
            <label>First name<input value={newFirstName} onChange={(event) => setNewFirstName(event.target.value)} maxLength={100} required /></label>
            <label>Last name<input value={newLastName} onChange={(event) => setNewLastName(event.target.value)} maxLength={100} /></label>
            <label>Gender<GenderSelect value={newGender} onChange={setNewGender} required /></label>
            <DateField label="Birth date" value={birthDate} onChange={setBirthDate} />
            <DateField label="Death date" value={deathDate} onChange={setDeathDate} />
          </>
        ) : (
          <label>Existing person
            <select value={existingId} onChange={(event) => setExistingId(event.target.value)}>
              <option value="">Choose a person</option>
              {people.filter((item) => item.id !== person.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
        <button className="primary" type="submit">Add relationship</button>
      </form>
      {canDeletePerson && (
        <button type="button" className="danger" onClick={handleDelete}>Delete person</button>
      )}
    </aside>
  );
}
