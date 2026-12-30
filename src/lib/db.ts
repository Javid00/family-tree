import { supabase } from './supabase';
import type { Person } from '../types';

export function validatePerson(person: Partial<Person>): string | null {
  if (!person.name || person.name.trim().length < 1 || person.name.trim().length > 100) {
    return 'Name must be 1–100 characters.';
  }
  if (person.firstName !== undefined && !person.firstName.trim()) return 'First name is required.';
  if (person.firstName && person.firstName.trim().length > 100) return 'First name must be at most 100 characters.';
  if (person.lastName && person.lastName.trim().length > 100) return 'Last name must be at most 100 characters.';
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  if (person.birthDate && !isoDate.test(person.birthDate)) return 'Birth date must use YYYY-MM-DD.';
  if (person.deathDate && !isoDate.test(person.deathDate)) return 'Death date must use YYYY-MM-DD.';
  if (person.birthDate && person.deathDate && person.deathDate < person.birthDate) {
    return 'Death date cannot be before birth date.';
  }
  if (person.city && person.city.length > 100) return 'City must be at most 100 characters.';
  if (person.country && person.country.length > 100) return 'Country must be at most 100 characters.';
  if (person.gender && !['female', 'male', 'other'].includes(person.gender)) return 'Invalid gender.';
  if (person.notes && person.notes.length > 1000) return 'Notes must be at most 1000 characters.';
  if ((person.parentIds?.length ?? 0) > 2) return 'A person can have at most two parents.';
  if ((person.partnerIds?.length ?? 0) > 10) return 'A person can have at most ten partners.';
  return null;
}

export async function validatePhoto(file: Blob): Promise<string | null> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Only JPEG, PNG, or WebP photos are allowed.';
  }
  if (file.size >= 2 * 1024 * 1024) return 'Photo must be smaller than 2 MB.';
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const png = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
  const webp = header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46
    && header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50;
  if (!jpeg && !png && !webp) return 'The file contents do not match a supported image.';
  return null;
}

export async function fetchPeople(treeId: string, onError?: (message: string) => void): Promise<Person[]> {
  const { data, error } = await supabase
    .from('people')
    .select('id,name,first_name,last_name,birth_date,death_date,city,country,gender,photo_url,notes,parent_ids,partner_ids,created_by,created_at')
    .eq('tree_id', treeId);
  if (error) throw new Error(error.message);
  if (!data) return [];
  // Only a person's own storage file is ever loaded, never an address supplied by another member.
  const ownPhoto = (row: { id: string; photo_url: string | null }) =>
    ['jpg', 'png', 'webp'].map((extension) => `${treeId}/${row.id}.${extension}`).find((path) => path === row.photo_url);
  const photoURLs = await signPhotos(data.flatMap((row) => ownPhoto(row) ?? []), onError);
  return data.map((row) => {
    const path = ownPhoto(row);
    return {
      id: row.id,
      name: row.name,
      firstName: row.first_name ?? undefined,
      lastName: row.last_name ?? undefined,
      birthDate: row.birth_date ?? undefined,
      deathDate: row.death_date ?? undefined,
      city: row.city ?? undefined,
      country: row.country ?? undefined,
      gender: row.gender ?? undefined,
      photoURL: path ? photoURLs.get(path) : undefined,
      notes: row.notes ?? undefined,
      parentIds: row.parent_ids ?? [],
      partnerIds: row.partner_ids ?? [],
      createdBy: row.created_by,
      createdAt: row.created_at,
    };
  });
}

// Reusing a signed URL lets the browser use its cached copy of the photo.
const signedPhotos = new Map<string, { url: string; reuseUntil: number }>();

async function signPhotos(paths: string[], onError?: (message: string) => void): Promise<Map<string, string>> {
  const now = Date.now();
  const missing = paths.filter((path) => (signedPhotos.get(path)?.reuseUntil ?? 0) <= now);
  if (missing.length) {
    const { data, error } = await supabase.storage.from('photos').createSignedUrls(missing, 60 * 60);
    if (error) onError?.(error.message);
    for (const item of data ?? []) {
      if (item.error || !item.path || !item.signedUrl) onError?.(item.error ?? 'Unable to load a photo.');
      else signedPhotos.set(item.path, { url: item.signedUrl, reuseUntil: now + 50 * 60 * 1000 });
    }
  }
  return new Map(paths.flatMap((path) => {
    const signed = signedPhotos.get(path);
    return signed && signed.reuseUntil > now ? [[path, signed.url] as const] : [];
  }));
}

export function subscribePeople(treeId: string, callback: (people: Person[]) => void, onError?: (message: string) => void): () => void {
  let active = true;
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function load() {
    const current = ++latest;
    try {
      const people = await fetchPeople(treeId, onError);
      if (active && current === latest) callback(people);
    } catch (caught) {
      if (active) onError?.(caught instanceof Error ? caught.message : 'Unable to load people.');
    }
  }

  // One action can change several rows, so reload once after the burst of events.
  function scheduleLoad() {
    clearTimeout(timer);
    timer = setTimeout(() => void load(), 300);
  }

  void load();
  const channel = supabase.channel(`people-${treeId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'people', filter: `tree_id=eq.${treeId}` }, scheduleLoad)
    .subscribe();

  return () => {
    active = false;
    clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}

export async function createPerson(
  treeId: string,
  input: Omit<Person, 'id' | 'createdBy' | 'createdAt' | 'parentIds' | 'partnerIds' | 'gender'> & { gender: NonNullable<Person['gender']> },
): Promise<Person> {
  const [fallbackFirstName, ...fallbackLastName] = input.name.trim().split(/\s+/);
  const firstName = input.firstName?.trim() ?? fallbackFirstName;
  const lastName = input.lastName?.trim() ?? fallbackLastName.join(' ');
  const name = [firstName, lastName].filter(Boolean).join(' ');
  const validation = validatePerson({ ...input, name, firstName, lastName, parentIds: [], partnerIds: [] });
  if (validation) throw new Error(validation);
  if (!input.gender) throw new Error('Gender is required.');
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error('Sign in is required.');

  const { data, error } = await supabase
    .from('people')
    .insert({
      tree_id: treeId,
      name,
      first_name: firstName,
      last_name: lastName,
      birth_date: input.birthDate || null,
      death_date: input.deathDate || null,
      city: input.city?.trim() || null,
      country: input.country?.trim() || null,
      gender: input.gender,
      photo_url: null,
      notes: input.notes || null,
      parent_ids: [],
      partner_ids: [],
      created_by: userData.user.id,
    })
    .select('id,name,first_name,last_name,birth_date,death_date,city,country,gender,photo_url,notes,parent_ids,partner_ids,created_by,created_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to create person.');
  return {
    id: data.id,
    name: data.name,
    firstName: data.first_name ?? undefined,
    lastName: data.last_name ?? undefined,
    birthDate: data.birth_date ?? undefined,
    deathDate: data.death_date ?? undefined,
    city: data.city ?? undefined,
    country: data.country ?? undefined,
    gender: data.gender ?? undefined,
    notes: data.notes ?? undefined,
    parentIds: [],
    partnerIds: [],
    createdBy: data.created_by,
    createdAt: data.created_at,
  };
}

export async function updatePersonDetails(
  treeId: string,
  personId: string,
  input: Pick<Person, 'name' | 'firstName' | 'lastName' | 'birthDate' | 'deathDate' | 'city' | 'country' | 'gender' | 'notes'>,
): Promise<void> {
  const validation = validatePerson({ ...input, parentIds: [], partnerIds: [] });
  if (validation) throw new Error(validation);

  const { error } = await supabase
    .from('people')
    .update({
      name: input.name.trim(),
      first_name: input.firstName?.trim() ?? '',
      last_name: input.lastName?.trim() ?? '',
      birth_date: input.birthDate || null,
      death_date: input.deathDate || null,
      city: input.city?.trim() || null,
      country: input.country?.trim() || null,
      gender: input.gender || null,
      notes: input.notes?.trim() || null,
    })
    .eq('id', personId)
    .eq('tree_id', treeId);
  if (error) throw new Error(error.message);
}

const MAX_PHOTO_SIDE = 640;

async function shrinkPhoto(file: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  const image = await createImageBitmap(file);
  try {
    const scale = MAX_PHOTO_SIDE / Math.max(image.width, image.height);
    if (scale >= 1) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ?? file;
  } finally {
    image.close();
  }
}

export async function uploadPhoto(treeId: string, personId: string, original: Blob): Promise<string> {
  const error = await validatePhoto(original);
  if (error) throw new Error(error);
  const file = await shrinkPhoto(original);
  const contentType = file.type || 'image/jpeg';
  const path = `${treeId}/${personId}.${contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg'}`;
  const { error: uploadError } = await supabase.storage.from('photos').upload(path, file, {
    contentType,
    upsert: true,
  });
  if (uploadError) throw new Error(uploadError.message);
  signedPhotos.delete(path);
  const { error: updateError } = await supabase
    .from('people')
    .update({ photo_url: path })
    .eq('id', personId)
    .eq('tree_id', treeId);
  if (updateError) throw new Error(updateError.message);
  const { data: signed, error: signedError } = await supabase.storage.from('photos').createSignedUrl(path, 60 * 60);
  if (signedError || !signed) throw new Error(signedError?.message || 'Unable to create photo URL.');
  return signed.signedUrl;
}

export async function addLink(input: { treeId: string; kind: 'parent' | 'partner'; a: string; b: string }): Promise<void> {
  const { error } = await supabase.functions.invoke('add-link', { body: input });
  if (error) throw new Error(error.message);
}

export async function removeLink(input: { treeId: string; kind: 'parent' | 'partner'; a: string; b: string }): Promise<void> {
  const { error } = await supabase.rpc('remove_link', {
    p_tree_id: input.treeId,
    p_kind: input.kind,
    p_a: input.a,
    p_b: input.b,
  });
  if (error) throw new Error(error.message);
}

export async function deletePerson(input: { treeId: string; id: string }): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-person', { body: input });
  if (error) throw new Error(error.message);
}

export async function claimMembership(): Promise<void> {
  const { error } = await supabase.functions.invoke('claim-membership', { body: {} });
  if (error) {
    const context = 'context' in error ? error.context : undefined;
    if (context instanceof Response) {
      const message = (await context.clone().text()).trim();
      throw new Error(message || `Activation failed (${context.status}).`);
    }
    throw new Error(error.message);
  }
  const { error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError) throw new Error(`Access was claimed, but session refresh failed: ${refreshError.message}`);
}
