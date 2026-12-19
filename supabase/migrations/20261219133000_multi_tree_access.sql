drop function if exists public.add_link(text, uuid, uuid);
drop function if exists public.delete_person(uuid);

create table public.trees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.tree_memberships (
  tree_id uuid not null references public.trees(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (tree_id, user_id)
);

create table public.tree_creation_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references auth.users(id) on delete cascade,
  requester_email text not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.tree_join_requests (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tree_id, user_id)
);

create table public.tree_invitations (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid not null references auth.users(id),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tree_id, email)
);

alter table public.people add column tree_id uuid references public.trees(id) on delete cascade;
create index tree_memberships_user_idx on public.tree_memberships(user_id);
create index tree_join_requests_tree_status_idx on public.tree_join_requests(tree_id, status);
create index tree_invitations_email_idx on public.tree_invitations(email);
create index people_tree_idx on public.people(tree_id);
create unique index tree_creation_requests_one_pending_per_user_idx
  on public.tree_creation_requests(requested_by) where status = 'pending';

revoke insert, update, delete on public.trees, public.tree_memberships,
  public.tree_creation_requests, public.tree_join_requests, public.tree_invitations
  from anon, authenticated;

alter table public.trees enable row level security;
alter table public.tree_memberships enable row level security;
alter table public.tree_creation_requests enable row level security;
alter table public.tree_join_requests enable row level security;
alter table public.tree_invitations enable row level security;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'admin')::boolean, false);
$$;

create or replace function public.is_tree_member(p_tree_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or exists (
      select 1 from public.tree_memberships m
      where m.tree_id = p_tree_id and m.user_id = auth.uid()
    )
  );
$$;

create or replace function public.is_tree_admin(p_tree_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or exists (
      select 1 from public.tree_memberships m
      where m.tree_id = p_tree_id and m.user_id = auth.uid() and m.role in ('owner', 'admin')
    )
  );
$$;

create or replace function public.is_verified_user()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

drop policy if exists "members read people" on public.people;
drop policy if exists "members create empty people" on public.people;
drop policy if exists "creator or admin update person profile" on public.people;
drop policy if exists "no direct person deletes" on public.people;

create policy "tree members read people"
on public.people for select to authenticated
using (tree_id is not null and public.is_tree_member(tree_id));

create policy "tree members create empty people"
on public.people for insert to authenticated
with check (
  tree_id is not null and public.is_tree_member(tree_id)
  and created_by = auth.uid()
  and cardinality(parent_ids) = 0
  and cardinality(partner_ids) = 0
);

create policy "tree creator or admin update profile"
on public.people for update to authenticated
using (
  tree_id is not null and public.is_tree_member(tree_id)
  and (created_by = auth.uid() or public.is_tree_admin(tree_id))
)
with check (
  tree_id is not null and public.is_tree_member(tree_id)
  and (created_by = auth.uid() or public.is_tree_admin(tree_id))
);

revoke update on public.people from authenticated;
grant update (name, birth_date, death_date, gender, photo_url, notes) on public.people to authenticated;

create policy "no direct person deletes"
on public.people for delete to authenticated using (false);

create policy "members see their trees"
on public.trees for select to authenticated
using (public.is_tree_member(id));

create policy "members see memberships in their trees"
on public.tree_memberships for select to authenticated
using (user_id = auth.uid() or public.is_tree_admin(tree_id));

create policy "requesters and platform admins see tree requests"
on public.tree_creation_requests for select to authenticated
using (requested_by = auth.uid() or public.is_platform_admin());

create policy "users and tree admins see join requests"
on public.tree_join_requests for select to authenticated
using (user_id = auth.uid() or public.is_tree_admin(tree_id));

create policy "invitees and tree admins see invitations"
on public.tree_invitations for select to authenticated
using (
  lower(email) = lower(auth.jwt() ->> 'email')
  or public.is_tree_admin(tree_id)
);

create or replace function public.list_available_trees()
returns table (id uuid, name text)
language sql stable security definer set search_path = public, auth as $$
  select t.id, t.name from public.trees t
  where auth.uid() is not null
  and not exists (
    select 1 from public.tree_memberships m where m.tree_id = t.id and m.user_id = auth.uid()
  )
  order by t.name;
$$;
grant execute on function public.list_available_trees() to authenticated;

create or replace function public.create_tree_request(p_name text)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare request_id uuid;
begin
  if auth.uid() is null or not public.is_verified_user() then raise exception 'Verified sign-in required'; end if;
  if char_length(btrim(p_name)) not between 1 and 100 then raise exception 'Tree name must be 1–100 characters'; end if;
  if exists (select 1 from public.tree_creation_requests r where r.requested_by = auth.uid() and r.status = 'pending') then
    raise exception 'You already have a pending tree request';
  end if;
  insert into public.tree_creation_requests(requested_by, requester_email, name)
  values (auth.uid(), lower(auth.jwt() ->> 'email'), btrim(p_name))
  returning id into request_id;
  return request_id;
end;
$$;
grant execute on function public.create_tree_request(text) to authenticated;

create or replace function public.review_tree_request(p_request_id uuid, p_approve boolean)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare request_row public.tree_creation_requests%rowtype;
        new_tree_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'Platform admin required'; end if;
  select * into request_row from public.tree_creation_requests where id = p_request_id for update;
  if request_row.id is null or request_row.status <> 'pending' then raise exception 'Pending request not found'; end if;
  if p_approve then
    insert into public.trees(name, created_by) values (request_row.name, request_row.requested_by) returning id into new_tree_id;
    insert into public.tree_memberships(tree_id, user_id, role) values (new_tree_id, request_row.requested_by, 'owner');
  end if;
  update public.tree_creation_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;
  return new_tree_id;
end;
$$;
grant execute on function public.review_tree_request(uuid, boolean) to authenticated;

create or replace function public.request_tree_access(p_tree_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare request_id uuid;
begin
  if auth.uid() is null or not public.is_verified_user() then raise exception 'Verified sign-in required'; end if;
  if public.is_tree_member(p_tree_id) then raise exception 'Already a member of this tree'; end if;
  insert into public.tree_join_requests(tree_id, user_id, email, status)
  values (p_tree_id, auth.uid(), lower(auth.jwt() ->> 'email'), 'pending')
  on conflict (tree_id, user_id) do update set status = 'pending', reviewed_by = null, reviewed_at = null
  returning id into request_id;
  return request_id;
end;
$$;
grant execute on function public.request_tree_access(uuid) to authenticated;

create or replace function public.invite_tree_member(p_tree_id uuid, p_email text, p_role text default 'member')
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare invitation_id uuid;
        normalized_email text := lower(btrim(p_email));
begin
  if not public.is_tree_admin(p_tree_id) then raise exception 'Tree admin required'; end if;
  if normalized_email = '' or position('@' in normalized_email) < 2 then raise exception 'A valid email is required'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Invalid role'; end if;
  insert into public.tree_invitations(tree_id, email, role, invited_by)
  values (p_tree_id, normalized_email, p_role, auth.uid())
  on conflict (tree_id, email) do update set role = excluded.role, invited_by = auth.uid(), accepted_by = null, accepted_at = null
  returning id into invitation_id;
  return invitation_id;
end;
$$;
grant execute on function public.invite_tree_member(uuid, text, text) to authenticated;

create or replace function public.accept_tree_invitation(p_invitation_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare invite_row public.tree_invitations%rowtype;
begin
  if auth.uid() is null or not public.is_verified_user() then raise exception 'Verified sign-in required'; end if;
  select * into invite_row from public.tree_invitations where id = p_invitation_id for update;
  if invite_row.id is null or invite_row.email <> lower(auth.jwt() ->> 'email') then raise exception 'Invitation not found'; end if;
  if invite_row.accepted_by is not null and invite_row.accepted_by <> auth.uid() then raise exception 'Invitation already used'; end if;
  insert into public.tree_memberships(tree_id, user_id, role)
  values (invite_row.tree_id, auth.uid(), invite_row.role)
  on conflict (tree_id, user_id) do nothing;
  update public.tree_invitations set accepted_by = auth.uid(), accepted_at = now() where id = p_invitation_id;
  return invite_row.tree_id;
end;
$$;
grant execute on function public.accept_tree_invitation(uuid) to authenticated;

create or replace function public.list_my_tree_invitations()
returns table (id uuid, tree_id uuid, role text, tree_name text)
language sql stable security definer set search_path = public, auth as $$
  select i.id, i.tree_id, i.role, t.name
  from public.tree_invitations i
  join public.trees t on t.id = i.tree_id
  where lower(i.email) = lower(auth.jwt() ->> 'email') and i.accepted_by is null
  order by i.created_at desc;
$$;
grant execute on function public.list_my_tree_invitations() to authenticated;

create or replace function public.list_my_tree_join_requests()
returns table (id uuid, tree_id uuid, user_id uuid, status text, tree_name text)
language sql stable security definer set search_path = public, auth as $$
  select r.id, r.tree_id, r.user_id, r.status, t.name
  from public.tree_join_requests r
  join public.trees t on t.id = r.tree_id
  where r.user_id = auth.uid()
  order by r.created_at desc;
$$;
grant execute on function public.list_my_tree_join_requests() to authenticated;

create or replace function public.review_tree_join_request(p_request_id uuid, p_approve boolean)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare request_row public.tree_join_requests%rowtype;
begin
  select * into request_row from public.tree_join_requests where id = p_request_id for update;
  if request_row.id is null or request_row.status <> 'pending' then raise exception 'Pending request not found'; end if;
  if not public.is_tree_admin(request_row.tree_id) then raise exception 'Tree admin required'; end if;
  if p_approve then
    insert into public.tree_memberships(tree_id, user_id, role)
    values (request_row.tree_id, request_row.user_id, 'member')
    on conflict (tree_id, user_id) do nothing;
  end if;
  update public.tree_join_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;
  return request_row.tree_id;
end;
$$;
grant execute on function public.review_tree_join_request(uuid, boolean) to authenticated;

create or replace function public.add_link(p_tree_id uuid, p_kind text, p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  a public.people%rowtype;
  b public.people%rowtype;
  current_id uuid := p_a;
  queue uuid[] := array[p_a];
  visited uuid[] := '{}'::uuid[];
  ancestors uuid[];
  next_id uuid;
  queue_index integer := 1;
begin
  if not public.is_tree_member(p_tree_id) then raise exception 'Tree membership required'; end if;
  if p_kind not in ('parent', 'partner') then raise exception 'Invalid link'; end if;
  if p_a = p_b then raise exception 'A person cannot be linked to themselves'; end if;
  select * into a from public.people where id = p_a and tree_id = p_tree_id for update;
  select * into b from public.people where id = p_b and tree_id = p_tree_id for update;
  if a.id is null or b.id is null then raise exception 'Person not found in this tree'; end if;
  if p_kind = 'partner' then
    if p_b = any(a.partner_ids) or p_a = any(b.partner_ids) then raise exception 'Partner link already exists'; end if;
    if p_b = any(a.parent_ids) or p_a = any(b.parent_ids) then raise exception 'Parent and child cannot be partners'; end if;
    if cardinality(a.partner_ids) >= 10 or cardinality(b.partner_ids) >= 10 then raise exception 'A person can have at most ten partners'; end if;
    update public.people set partner_ids = array_append(partner_ids, p_b) where id = p_a and tree_id = p_tree_id;
    update public.people set partner_ids = array_append(partner_ids, p_a) where id = p_b and tree_id = p_tree_id;
    return;
  end if;
  if p_a = any(b.parent_ids) then raise exception 'Parent link already exists'; end if;
  if p_a = any(b.partner_ids) or p_b = any(a.partner_ids) then
    raise exception 'Partner and parent links cannot conflict';
  end if;
  if cardinality(b.parent_ids) >= 2 then raise exception 'A person can have at most two parents'; end if;
  if a.birth_date is not null and b.birth_date is not null and a.birth_date > b.birth_date then
    raise exception 'A parent cannot be born after their child';
  end if;
  while queue_index <= cardinality(queue) loop
    if cardinality(visited) >= 1000 then raise exception 'Relationship cycle limit reached'; end if;
    current_id := queue[queue_index];
    if current_id = p_b then raise exception 'This link would create a cycle'; end if;
    if not current_id = any(visited) then
      visited := array_append(visited, current_id);
      select parent_ids into ancestors from public.people where id = current_id and tree_id = p_tree_id;
      foreach next_id in array coalesce(ancestors, '{}'::uuid[]) loop
        if next_id = p_b then raise exception 'This link would create a cycle'; end if;
        if not next_id = any(visited) then queue := array_append(queue, next_id); end if;
      end loop;
    end if;
    queue_index := queue_index + 1;
  end loop;
  update public.people set parent_ids = array_append(parent_ids, p_a) where id = p_b and tree_id = p_tree_id;
end;
$$;
grant execute on function public.add_link(uuid, text, uuid, uuid) to authenticated;

create or replace function public.delete_person(p_tree_id uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare target public.people%rowtype;
begin
  if not public.is_tree_member(p_tree_id) then raise exception 'Tree membership required'; end if;
  select * into target from public.people where id = p_id and tree_id = p_tree_id for update;
  if target.id is null then raise exception 'Person not found in this tree'; end if;
  if target.created_by <> auth.uid() and not public.is_tree_admin(p_tree_id) then
    raise exception 'Only the creator or a tree admin can delete';
  end if;
  update public.people set parent_ids = array_remove(parent_ids, p_id), partner_ids = array_remove(partner_ids, p_id)
  where tree_id = p_tree_id and id <> p_id;
  delete from public.people where id = p_id and tree_id = p_tree_id;
end;
$$;
grant execute on function public.delete_person(uuid, uuid) to authenticated;

drop policy if exists "members read photos" on storage.objects;
drop policy if exists "creator or admin write photos" on storage.objects;
drop policy if exists "creator or admin update photos" on storage.objects;
drop policy if exists "creator or admin delete photos" on storage.objects;

create or replace function public.can_manage_tree_photo(object_name text)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.people p
    where p.tree_id::text = split_part(object_name, '/', 1)
      and p.id::text = split_part(split_part(object_name, '/', 2), '.', 1)
      and public.is_tree_member(p.tree_id)
      and (p.created_by = auth.uid() or public.is_tree_admin(p.tree_id))
  );
$$;

create or replace function public.photo_tree_id(object_name text)
returns uuid language sql immutable as $$
  select case
    when split_part(object_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
    else null
  end;
$$;

create policy "tree members read photos"
on storage.objects for select to authenticated
using (bucket_id = 'photos' and public.is_tree_member(public.photo_tree_id(name)));

create policy "creator or tree admin upload photos"
on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and public.can_manage_tree_photo(name));

create policy "creator or tree admin update photos"
on storage.objects for update to authenticated
using (bucket_id = 'photos' and public.can_manage_tree_photo(name))
with check (bucket_id = 'photos' and public.can_manage_tree_photo(name));

create policy "creator or tree admin delete photos"
on storage.objects for delete to authenticated
using (bucket_id = 'photos' and public.can_manage_tree_photo(name));

revoke execute on function public.is_platform_admin() from public, anon;
revoke execute on function public.is_tree_member(uuid) from public, anon;
revoke execute on function public.is_tree_admin(uuid) from public, anon;
revoke execute on function public.is_verified_user() from public, anon;
revoke execute on function public.list_available_trees() from public, anon;
revoke execute on function public.create_tree_request(text) from public, anon;
revoke execute on function public.review_tree_request(uuid, boolean) from public, anon;
revoke execute on function public.request_tree_access(uuid) from public, anon;
revoke execute on function public.invite_tree_member(uuid, text, text) from public, anon;
revoke execute on function public.accept_tree_invitation(uuid) from public, anon;
revoke execute on function public.list_my_tree_invitations() from public, anon;
revoke execute on function public.list_my_tree_join_requests() from public, anon;
revoke execute on function public.review_tree_join_request(uuid, boolean) from public, anon;
revoke execute on function public.add_link(uuid, text, uuid, uuid) from public, anon;
revoke execute on function public.delete_person(uuid, uuid) from public, anon;
revoke execute on function public.can_manage_tree_photo(text) from public, anon;
revoke execute on function public.photo_tree_id(text) from public, anon;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_tree_member(uuid) to authenticated;
grant execute on function public.is_tree_admin(uuid) to authenticated;
grant execute on function public.is_verified_user() to authenticated;
grant execute on function public.can_manage_tree_photo(text) to authenticated;
grant execute on function public.photo_tree_id(text) to authenticated;
