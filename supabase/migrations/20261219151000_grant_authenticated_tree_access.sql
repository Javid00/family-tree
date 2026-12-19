grant select on public.trees,
  public.tree_memberships,
  public.tree_creation_requests,
  public.tree_join_requests,
  public.tree_invitations
to authenticated;

grant select, insert on public.people to authenticated;
