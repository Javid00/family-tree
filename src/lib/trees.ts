import { supabase } from './supabase';
import type { HistoryEntry, TreeAccessRequest, TreeInvitation, TreeMember, TreeSummary } from '../types';

async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Sign in is required.');
  return data.user;
}

export async function listMyTrees(platformAdmin: boolean): Promise<TreeSummary[]> {
  const user = await currentUser();
  if (platformAdmin) {
    const { data, error } = await supabase.from('trees').select('id,name').order('name');
    if (error) throw new Error(error.message);
    return (data ?? []).map((tree) => ({ ...tree, role: 'admin' as const }));
  }
  const { data: memberships, error: membershipError } = await supabase
    .from('tree_memberships')
    .select('tree_id,role')
    .eq('user_id', user.id);
  if (membershipError) throw new Error(membershipError.message);
  const ids = (memberships ?? []).map((membership) => membership.tree_id);
  if (ids.length === 0) return [];
  const { data: trees, error: treesError } = await supabase.from('trees').select('id,name').in('id', ids).order('name');
  if (treesError) throw new Error(treesError.message);
  const roles = new Map((memberships ?? []).map((membership) => [membership.tree_id, membership.role]));
  return (trees ?? []).map((tree) => ({
    ...tree,
    role: (roles.get(tree.id) ?? 'member') as TreeSummary['role'],
  }));
}

export async function listAvailableTrees(): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase.rpc('list_available_trees');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listMyInvitations(): Promise<TreeInvitation[]> {
  const { data, error } = await supabase.rpc('list_my_tree_invitations');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row: { id: string; tree_id: string; role: string; tree_name: string }) => ({
    id: row.id,
    tree_id: row.tree_id,
    role: row.role as TreeInvitation['role'],
    tree_name: row.tree_name,
  }));
}

export async function listMyCreationRequests(): Promise<TreeAccessRequest[]> {
  const user = await currentUser();
  const { data, error } = await supabase
    .from('tree_creation_requests')
    .select('id,name,status')
    .eq('requested_by', user.id)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((request: { id: string; name: string; status: string }) => ({
    id: request.id,
    tree_id: '',
    user_id: user.id,
    name: request.name,
    status: request.status as TreeAccessRequest['status'],
  }));
}

export async function listPendingCreationRequests(): Promise<TreeAccessRequest[]> {
  const { data, error } = await supabase
    .from('tree_creation_requests')
    .select('id,name,requested_by,requester_email,status')
    .eq('status', 'pending')
    .order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((request: {
    id: string;
    name: string;
    requested_by: string;
    requester_email: string;
    status: string;
  }) => ({
    id: request.id,
    tree_id: '',
    user_id: request.requested_by,
    name: `${request.name} — ${request.requester_email}`,
    status: request.status as TreeAccessRequest['status'],
  }));
}

export async function listMyJoinRequests(): Promise<TreeAccessRequest[]> {
  const { data, error } = await supabase.rpc('list_my_tree_join_requests');
  if (error) throw new Error(error.message);
  return (data ?? []).map((request: { id: string; tree_id: string; user_id: string; status: string; tree_name: string }) => ({
    id: request.id,
    tree_id: request.tree_id,
    user_id: request.user_id,
    name: request.tree_name,
    status: request.status as TreeAccessRequest['status'],
  }));
}

export async function listPendingJoinRequests(treeId: string): Promise<TreeAccessRequest[]> {
  const { data, error } = await supabase
    .from('tree_join_requests')
    .select('id,tree_id,user_id,status,email')
    .eq('tree_id', treeId)
    .eq('status', 'pending')
    .order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((request) => ({
    id: request.id,
    tree_id: request.tree_id,
    user_id: request.user_id,
    name: request.email,
    status: request.status,
  }));
}

export async function createTreeRequest(name: string): Promise<void> {
  const { error } = await supabase.rpc('create_tree_request', { p_name: name });
  if (error) throw new Error(error.message);
}

export async function reviewCreationRequest(requestId: string, approve: boolean): Promise<void> {
  const { error } = await supabase.rpc('review_tree_request', { p_request_id: requestId, p_approve: approve });
  if (error) throw new Error(error.message);
}

export async function renameTree(treeId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc('rename_tree', { p_tree_id: treeId, p_name: name });
  if (error) throw new Error(error.message);
}

export async function listTreeMembers(treeId: string): Promise<TreeMember[]> {
  const { data, error } = await supabase.rpc('list_tree_members', { p_tree_id: treeId });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function removeTreeMember(treeId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_tree_member', { p_tree_id: treeId, p_user_id: userId });
  if (error) throw new Error(error.message);
}

export async function listPendingInvitations(treeId: string): Promise<Array<{ id: string; email: string; role: string }>> {
  const { data, error } = await supabase
    .from('tree_invitations')
    .select('id,email,role')
    .eq('tree_id', treeId)
    .is('accepted_by', null)
    .order('email');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function cancelTreeInvitation(invitationId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_tree_invitation', { p_invitation_id: invitationId });
  if (error) throw new Error(error.message);
}

export async function listEditHistory(treeId: string): Promise<HistoryEntry[]> {
  const { data, error } = await supabase
    .from('people_history')
    .select('id,actor_email,action,old_data,new_data,created_at')
    .eq('tree_id', treeId)
    .order('id', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function requestTreeAccess(treeId: string): Promise<void> {
  const { error } = await supabase.rpc('request_tree_access', { p_tree_id: treeId });
  if (error) throw new Error(error.message);
}

export async function reviewJoinRequest(requestId: string, approve: boolean): Promise<void> {
  const { error } = await supabase.rpc('review_tree_join_request', { p_request_id: requestId, p_approve: approve });
  if (error) throw new Error(error.message);
}

export async function inviteTreeMember(treeId: string, email: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('invite-tree-member', {
    body: { treeId, email: email.trim().toLowerCase(), role: 'member' },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data?.emailSent === true;
}

export async function acceptTreeInvitation(invitationId: string): Promise<void> {
  const { error } = await supabase.rpc('accept_tree_invitation', { p_invitation_id: invitationId });
  if (error) throw new Error(error.message);
}
