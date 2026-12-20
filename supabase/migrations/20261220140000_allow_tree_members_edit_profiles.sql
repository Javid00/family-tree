drop policy if exists "tree creator or admin update profile" on public.people;
drop policy if exists "tree members update person profiles" on public.people;

create policy "tree members update person profiles"
on public.people for update to authenticated
using (
  tree_id is not null and public.is_tree_member(tree_id)
)
with check (
  tree_id is not null and public.is_tree_member(tree_id)
);

revoke update on public.people from authenticated;
grant update (
  name, first_name, last_name, birth_date, death_date, city, country, gender, photo_url, notes
) on public.people to authenticated;

create or replace function public.can_edit_tree_photo(object_name text)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.people p
    where p.tree_id::text = split_part(object_name, '/', 1)
      and p.id::text = split_part(split_part(object_name, '/', 2), '.', 1)
      and public.is_tree_member(p.tree_id)
  );
$$;

revoke execute on function public.can_edit_tree_photo(text) from public, anon;
grant execute on function public.can_edit_tree_photo(text) to authenticated;

drop policy if exists "creator or tree admin upload photos" on storage.objects;
drop policy if exists "creator or tree admin update photos" on storage.objects;

create policy "tree members upload photos"
on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and public.can_edit_tree_photo(name));

create policy "tree members update photos"
on storage.objects for update to authenticated
using (bucket_id = 'photos' and public.can_edit_tree_photo(name))
with check (bucket_id = 'photos' and public.can_edit_tree_photo(name));
