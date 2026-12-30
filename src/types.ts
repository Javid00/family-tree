export type Gender = 'female' | 'male' | 'other';

export type Person = {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  deathDate?: string;
  city?: string;
  country?: string;
  gender?: Gender;
  photoURL?: string;
  notes?: string;
  parentIds: string[];
  partnerIds: string[];
  createdBy: string;
  createdAt?: unknown;
};

export type TreeSummary = {
  id: string;
  name: string;
  role: 'owner' | 'admin' | 'member';
};

export type TreeMember = { user_id: string; email: string; role: TreeSummary['role'] };

export type HistoryEntry = {
  id: number;
  actor_email: string | null;
  action: 'created' | 'updated' | 'deleted' | 'photo replaced';
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

export type TreeInvitation = {
  id: string;
  tree_id: string;
  role: 'admin' | 'member';
  tree_name: string;
};

export type TreeAccessRequest = {
  id: string;
  tree_id: string;
  user_id: string;
  name?: string;
  status: 'pending' | 'approved' | 'rejected';
};
