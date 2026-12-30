begin;

-- 1. Member removal
create or replace function public.list_tree_members(p_tree_id uuid)
returns table (user_id uuid, email text, role text)
language sql stable security definer set search_path = public, auth as $$
  select m.user_id, u.email::text, m.role
  from public.tree_memberships m
  join auth.users u on u.id = m.user_id
  where m.tree_id = p_tree_id and public.is_tree_admin(p_tree_id)
  order by u.email;
$$;

create or replace function public.remove_tree_member(p_tree_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare target_role text;
        target_email text;
begin
  if not public.is_tree_admin(p_tree_id) then raise exception 'Tree owner or admin required'; end if;
  if p_user_id = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  select m.role into target_role from public.tree_memberships m
  where m.tree_id = p_tree_id and m.user_id = p_user_id for update;
  if target_role is null then raise exception 'Member not found'; end if;
  if target_role = 'owner' then raise exception 'The tree owner cannot be removed'; end if;
  if target_role = 'admin' and not public.is_platform_admin() and not exists (
    select 1 from public.tree_memberships m
    where m.tree_id = p_tree_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'Only the tree owner can remove an admin';
  end if;

  select lower(u.email) into target_email from auth.users u where u.id = p_user_id;
  delete from public.tree_memberships where tree_id = p_tree_id and user_id = p_user_id;
  -- An accepted invitation could otherwise be replayed to rejoin.
  delete from public.tree_invitations
  where tree_id = p_tree_id and (email = target_email or accepted_by = p_user_id);
  delete from public.tree_join_requests where tree_id = p_tree_id and user_id = p_user_id;
end;
$$;

create or replace function public.cancel_tree_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from public.tree_invitations i
  where i.id = p_invitation_id and i.accepted_by is null and public.is_tree_admin(i.tree_id);
  if not found then raise exception 'Pending invitation not found'; end if;
end;
$$;

revoke all on function public.list_tree_members(uuid) from public, anon;
revoke all on function public.remove_tree_member(uuid, uuid) from public, anon;
revoke all on function public.cancel_tree_invitation(uuid) from public, anon;
grant execute on function public.list_tree_members(uuid) to authenticated;
grant execute on function public.remove_tree_member(uuid, uuid) to authenticated;
grant execute on function public.cancel_tree_invitation(uuid) to authenticated;

-- 2. Edit history, visible to tree owners and admins only
create table if not exists public.people_history (
  id bigint generated always as identity primary key,
  tree_id uuid not null,
  person_id uuid not null,
  actor_email text,
  action text not null check (action in ('created', 'updated', 'deleted', 'photo replaced')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists people_history_tree_idx on public.people_history(tree_id, id desc);

alter table public.people_history enable row level security;
revoke all on public.people_history from anon, authenticated;
grant select on public.people_history to authenticated;
drop policy if exists "tree admins read history" on public.people_history;
create policy "tree admins read history"
on public.people_history for select to authenticated
using (public.is_tree_admin(tree_id));

create or replace function public.record_people_history()
returns trigger language plpgsql security definer set search_path = public, auth as $$
declare before_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        after_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        current_row jsonb := coalesce(after_row, before_row);
begin
  if current_row ->> 'tree_id' is null then return null; end if;
  if tg_op = 'UPDATE' and before_row = after_row and tg_argv[0] is null then return null; end if;
  insert into public.people_history(tree_id, person_id, actor_email, action, old_data, new_data)
  values (
    (current_row ->> 'tree_id')::uuid,
    (current_row ->> 'id')::uuid,
    auth.jwt() ->> 'email',
    coalesce(tg_argv[0], case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end),
    before_row,
    after_row
  );
  return null;
end;
$$;
revoke all on function public.record_people_history() from public, anon, authenticated;

drop trigger if exists people_history_changes on public.people;
create trigger people_history_changes
after insert or update or delete on public.people
for each row execute function public.record_people_history();

-- A new photo saved under the same file name leaves the row unchanged.
drop trigger if exists people_history_photo on public.people;
create trigger people_history_photo
after update of photo_url on public.people
for each row when (old.photo_url is not distinct from new.photo_url and new.photo_url is not null)
execute function public.record_people_history('photo replaced');

-- 3. Photos must be this person's own file in private storage
update public.people set photo_url = null
where tree_id is not null and photo_url is not null
  and photo_url !~ ('^' || tree_id::text || '/' || id::text || '\.(jpg|png|webp)$');

alter table public.people drop constraint if exists people_photo_is_own_file;
alter table public.people add constraint people_photo_is_own_file check (
  photo_url is null or tree_id is null
  or photo_url ~ ('^' || tree_id::text || '/' || id::text || '\.(jpg|png|webp)$')
);

-- Live updates
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'people'
    )
  then
    alter publication supabase_realtime add table public.people;
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
