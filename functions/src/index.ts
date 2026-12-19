import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

initializeApp();
const db = getFirestore();
const auth = getAuth();
const storage = getStorage();

const callOptions = { enforceAppCheck: true, maxInstances: 5 } as const;

function requireMember(request: { auth?: { token: Record<string, unknown> } }) {
  if (!request.auth || request.auth.token.member !== true) throw new HttpsError('permission-denied', 'Membership required.');
}

function requireVerified(request: { auth?: { token: Record<string, unknown>; uid: string } }) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in required.');
  if (request.auth.token.email_verified !== true) throw new HttpsError('failed-precondition', 'Email verification required.');
}

export const claimMembership = onCall(callOptions, async (request) => {
  requireVerified(request);
  const email = (request.auth!.token.email as string | undefined)?.trim().toLowerCase();
  if (!email) throw new HttpsError('permission-denied', 'Unable to activate access.');

  await db.runTransaction(async (transaction) => {
    const inviteRef = db.collection('invites').doc(email);
    const invite = await transaction.get(inviteRef);
    if (!invite.exists) throw new HttpsError('permission-denied', 'Unable to activate access.');
    const data = invite.data()!;
    if (data.usedBy && data.usedBy !== request.auth!.uid) throw new HttpsError('permission-denied', 'Unable to activate access.');
    if (data.usedBy === request.auth!.uid) return;
    transaction.update(inviteRef, { usedBy: request.auth!.uid, usedAt: FieldValue.serverTimestamp() });
  });

  const invite = await db.collection('invites').doc(email).get();
  const admin = invite.data()?.admin === true;
  await auth.setCustomUserClaims(request.auth!.uid, { member: true, admin });
  return { ok: true };
});

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9]{1,64}$/.test(value);
}

export const addLink = onCall(callOptions, async (request) => {
  requireMember(request);
  const data = request.data as { kind?: unknown; a?: unknown; b?: unknown };
  if (data.kind !== 'parent' && data.kind !== 'partner') throw new HttpsError('invalid-argument', 'Invalid link.');
  if (!validId(data.a) || !validId(data.b) || data.a === data.b) {
    throw new HttpsError('invalid-argument', 'Invalid person IDs.');
  }
  const aId: string = data.a;
  const bId: string = data.b;
  await db.runTransaction(async (transaction) => {
    const aRef = db.collection('people').doc(aId);
    const bRef = db.collection('people').doc(bId);
    const [aSnap, bSnap] = await Promise.all([transaction.get(aRef), transaction.get(bRef)]);
    if (!aSnap.exists || !bSnap.exists) throw new HttpsError('not-found', 'Person not found.');
    const a = aSnap.data()!;
    const b = bSnap.data()!;

    if (data.kind === 'partner') {
      if ((a.partnerIds ?? []).includes(bId) || (b.partnerIds ?? []).includes(aId)) {
        throw new HttpsError('already-exists', 'Partner link already exists.');
      }
      if ((a.parentIds ?? []).includes(bId) || (b.parentIds ?? []).includes(aId)) {
        throw new HttpsError('invalid-argument', 'Parent and child cannot be partners.');
      }
      if ((a.partnerIds ?? []).length >= 10 || (b.partnerIds ?? []).length >= 10) {
        throw new HttpsError('resource-exhausted', 'A person can have at most ten partners.');
      }
      transaction.update(aRef, { partnerIds: FieldValue.arrayUnion(bId) });
      transaction.update(bRef, { partnerIds: FieldValue.arrayUnion(aId) });
      return;
    }

    const parentId = aId;
    const childId = bId;
    const childRef = bRef;
    const child = b;
    const parent = a;
    if ((child.parentIds ?? []).includes(parentId)) throw new HttpsError('already-exists', 'Parent link already exists.');
    if ((child.parentIds ?? []).length >= 2) throw new HttpsError('resource-exhausted', 'A person can have at most two parents.');
    if (parent.birthDate && child.birthDate && parent.birthDate > child.birthDate) {
      throw new HttpsError('invalid-argument', 'A parent cannot be born after their child.');
    }

    const visited = new Set<string>();
    let currentId: string | undefined = parentId;
    for (let steps = 0; steps < 1000; steps++) {
      if (!currentId) break;
      if (visited.has(currentId)) throw new HttpsError('invalid-argument', 'This link would create a cycle.');
      visited.add(currentId);
      if (currentId === childId) throw new HttpsError('invalid-argument', 'This link would create a cycle.');
      const current: DocumentSnapshot = await transaction.get(db.collection('people').doc(currentId));
      if (!current.exists) break;
      currentId = (current.data()?.parentIds as string[] | undefined)?.find((pid) => {
        return /^[A-Za-z0-9]{1,64}$/.test(pid);
      });
    }
    if (visited.size >= 1000) throw new HttpsError('invalid-argument', 'Relationship cycle limit reached.');
    transaction.update(childRef, { parentIds: FieldValue.arrayUnion(parentId) });
  });
  return { ok: true };
});

export const deletePerson = onCall(callOptions, async (request) => {
  requireMember(request);
  const id = (request.data as { id?: unknown })?.id;
  if (!validId(id)) throw new HttpsError('invalid-argument', 'Invalid person ID.');
  await db.runTransaction(async (transaction) => {
    const personRef = db.collection('people').doc(id);
    const personSnap = await transaction.get(personRef);
    if (!personSnap.exists) throw new HttpsError('not-found', 'Person not found.');
    const person = personSnap.data()!;
    const creator = person.createdBy;
    if (creator !== request.auth!.uid && request.auth!.token.admin !== true) {
      throw new HttpsError('permission-denied', 'Only the creator or an admin can delete.');
    }
    const people = await transaction.get(db.collection('people'));
    for (const doc of people.docs) {
      if (doc.id === id) continue;
      transaction.update(doc.ref, {
        parentIds: FieldValue.arrayRemove(id),
        partnerIds: FieldValue.arrayRemove(id),
      });
    }
    transaction.delete(personRef);
  });
  try {
    await storage.bucket().file(`photos/${id}`).delete({ ignoreNotFound: true });
  } catch {
    // The person is already deleted; storage cleanup is best effort.
  }
  return { ok: true };
});
