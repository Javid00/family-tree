export type Person = {
  id: string;
  name: string;
  birthDate?: string;
  deathDate?: string;
  gender?: 'female' | 'male' | 'other';
  photoURL?: string;
  notes?: string;
  parentIds: string[];
  partnerIds: string[];
  createdBy: string;
  createdAt?: unknown;
};
