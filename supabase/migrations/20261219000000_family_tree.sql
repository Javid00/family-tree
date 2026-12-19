create extension if not exists "pgcrypto";

create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  birth_date date,
  death_date date,
  gender text check (gender in ('female', 'male', 'other')),
  photo_url text,
  notes text check (notes is null or char_length(notes) <= 1000),
  parent_ids uuid[] not null default '{}'::uuid[],
  partner_ids uuid[] not null default '{}'::uuid[],
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint death_after_birth check (death_date is null or birth_date is null or death_date >= birth_date),
  constraint max_two_parents check (cardinality(parent_ids) <= 2),
  constraint max_ten_partners check (cardinality(partner_ids) <= 10)
);

create table public.invites (
  email text primary key check (email = lower(email)),
  admin boolean not null default false,
  used_by uuid references auth.users(id),
  used_at timestamptz
);

create index people_created_by_idx on public.people(created_by);
alter table public.people enable row level security;
alter table public.invites enable row level security;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'member')::boolean, false);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'admin')::boolean, false);
$$;

create policy "members read people"
on public.people for select to authenticated
using (public.is_member());

create policy "members create empty people"
on public.people for insert to authenticated
with check (
  public.is_member()
  and created_by = auth.uid()
  and cardinality(parent_ids) = 0
  and cardinality(partner_ids) = 0
);

create policy "creator or admin update person profile"
on public.people for update to authenticated
using (public.is_member() and (created_by = auth.uid() or public.is_admin()))
with check (public.is_member() and (created_by = auth.uid() or public.is_admin()));

create policy "no direct person deletes"
on public.people for delete to authenticated
using (false);

create policy "nobody reads invites"
on public.invites for select to authenticated using (false);

create or replace function public.add_link(p_kind text, p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare
  a public.people%rowtype;
  b public.people%rowtype;
  current_id uuid := p_a;
  visited uuid[] := '{}'::uuid[];
  next_id uuid;
  steps integer := 0;
begin
  if not public.is_member() then raise exception 'Membership required'; end if;
  if p_kind not in ('parent', 'partner') then raise exception 'Invalid link'; end if;
  if p_a = p_b then raise exception 'A person cannot be linked to themselves'; end if;
  select * into a from public.people where id = p_a for update;
  select * into b from public.people where id = p_b for update;
  if a.id is null or b.id is null then raise exception 'Person not found'; end if;

  if p_kind = 'partner' then
    if p_b = any(a.partner_ids) or p_a = any(b.partner_ids) then raise exception 'Partner link already exists'; end if;
    if p_b = any(a.parent_ids) or p_a = any(b.parent_ids) then raise exception 'Parent and child cannot be partners'; end if;
    if cardinality(a.partner_ids) >= 10 or cardinality(b.partner_ids) >= 10 then raise exception 'A person can have at most ten partners'; end if;
    update public.people set partner_ids = array_append(partner_ids, p_b) where id = p_a;
    update public.people set partner_ids = array_append(partner_ids, p_a) where id = p_b;
    return;
  end if;

  if p_a = any(b.partner_ids) and p_b = any(a.partner_ids) then
    raise exception 'Partner and parent links cannot conflict';
  end if;
  if p_a = any(b.parent_ids) then raise exception 'Parent link already exists'; end if;
  if cardinality(b.parent_ids) >= 2 then raise exception 'A person can have at most two parents'; end if;
  if a.birth_date is not null and b.birth_date is not null and a.birth_date > b.birth_date then
    raise exception 'A parent cannot be born after their child';
  end if;

  loop
    if steps >= 1000 then raise exception 'Relationship cycle limit reached'; end if;
    if current_id = p_b then raise exception 'This link would create a cycle'; end if;
    if current_id = any(visited) then raise exception 'This link would create a cycle'; end if;
    visited := array_append(visited, current_id);
    select parent_ids[1] into next_id from public.people where id = current_id;
    exit when next_id is null;
    current_id := next_id;
    steps := steps + 1;
  end loop;

  update public.people set parent_ids = array_append(parent_ids, p_a) where id = p_b;
end;
$$;

grant execute on function public.add_link(text, uuid, uuid) to authenticated;

create or replace function public.delete_person(p_id uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare
  target public.people%rowtype;
begin
  if not public.is_member() then raise exception 'Membership required'; end if;
  select * into target from public.people where id = p_id for update;
  if target.id is null then raise exception 'Person not found'; end if;
  if target.created_by <> auth.uid() and not public.is_admin() then raise exception 'Only the creator or an admin can delete'; end if;
  update public.people set parent_ids = array_remove(parent_ids, p_id), partner_ids = array_remove(partner_ids, p_id);
  delete from public.people where id = p_id;
end;
$$;

grant execute on function public.delete_person(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "members read photos"
on storage.objects for select to authenticated
using (bucket_id = 'photos' and public.is_member());

create policy "creator or admin write photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'photos'
  and public.is_member()
  and (
    public.is_admin()
    or exists (
      select 1 from public.people
      where id::text = split_part(name, '.', 1)
      and created_by = auth.uid()
    )
  )
);

create policy "creator or admin update photos"
on storage.objects for update to authenticated
using (
  bucket_id = 'photos'
  and public.is_member()
  and (
    public.is_admin()
    or exists (
      select 1 from public.people
      where id::text = split_part(name, '.', 1)
      and created_by = auth.uid()
    )
  )
);

create policy "creator or admin delete photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'photos'
  and public.is_member()
  and (
    public.is_admin()
    or exists (
      select 1 from public.people
      where id::text = split_part(name, '.', 1)
      and created_by = auth.uid()
    )
  )
);
