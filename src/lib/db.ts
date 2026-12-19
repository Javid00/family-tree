import {
  addDoc, collection, onSnapshot, serverTimestamp, updateDoc, doc,
  type DocumentData, type SnapshotOptions,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { db, storage, functions, auth } from './firebase';
import type { Person } from '../types';

export type PhotoValidation = string | null;

export function validatePerson(person: Partial<Person>): string | null {
  if (!person.name || person.name.trim().length < 1 || person.name.trim().length > 100) return 'Name must be 1–100 characters.';
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  if (person.birthDate && !isoDate.test(person.birthDate)) return 'Birth date must use YYYY-MM-DD.';
  if (person.deathDate && !isoDate.test(person.deathDate)) return 'Death date must use YYYY-MM-DD.';
  if (person.birthDate && person.deathDate && person.deathDate < person.birthDate) return 'Death date cannot be before birth date.';
  if (person.gender && !['female', 'male', 'other'].includes(person.gender)) return 'Invalid gender.';
  if (person.notes && person.notes.length > 1000) return 'Notes must be at most 1000 characters.';
  if ((person.parentIds?.length ?? 0) > 2) return 'A person can have at most two parents.';
  if ((person.partnerIds?.length ?? 0) > 10) return 'A person can have at most ten partners.';
  return null;
}

export async function validatePhoto(file: File): Promise<PhotoValidation> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Only JPEG, PNG, or WebP photos are allowed.';
  if (file.size >= 2 * 1024 * 1024) return 'Photo must be smaller than 2 MB.';
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const png = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
  const webp = header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46
    && header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50;
  if (!jpeg && !png && !webp) return 'The file contents do not match a supported image.';
  return null;
}

export function subscribePeople(callback: (people: Person[]) => void): () => void {
  return onSnapshot(collection(db, 'people'), (snapshot) => {
    const people = snapshot.docs.map((snapshotDoc) => {
      const data = snapshotDoc.data() as Omit<Person, 'id'>;
      return { ...data, id: snapshotDoc.id };
    });
    callback(people);
  });
}

export async function createPerson(input: Omit<Person, 'id' | 'createdBy' | 'createdAt' | 'parentIds' | 'partnerIds'>): Promise<Person> {
  const validation = validatePerson({ ...input, parentIds: [], partnerIds: [] });
  if (validation) throw new Error(validation);
  if (!auth.currentUser) throw new Error('Sign in is required.');
  const refDoc = await addDoc(collection(db, 'people'), {
    ...input,
    parentIds: [],
    partnerIds: [],
    createdBy: auth.currentUser.uid,
    createdAt: serverTimestamp(),
  });
  return {
    ...input,
    id: refDoc.id,
    parentIds: [],
    partnerIds: [],
    createdBy: auth.currentUser.uid,
  };
}

export async function uploadPhoto(personId: string, file: File): Promise<string> {
  const error = await validatePhoto(file);
  if (error) throw new Error(error);
  const photoRef = ref(storage, `photos/${personId}`);
  await uploadBytes(photoRef, file, { contentType: file.type });
  const photoURL = await getDownloadURL(photoRef);
  await updateDoc(doc(db, 'people', personId), { photoURL });
  return photoURL;
}

export async function addLink(input: { kind: 'parent' | 'partner'; a: string; b: string }): Promise<void> {
  await httpsCallable(functions, 'addLink')(input);
}

export async function deletePerson(input: { id: string }): Promise<void> {
  await httpsCallable(functions, 'deletePerson')(input);
}

export async function claimMembership(): Promise<void> {
  await httpsCallable(functions, 'claimMembership')({});
}
