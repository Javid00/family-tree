create or replace function public.remove_link(p_tree_id uuid, p_kind text, p_a uuid, p_b uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_tree_member(p_tree_id) then
    raise exception 'Tree membership required';
  end if;
  if p_a = p_b then raise exception 'A person cannot be linked to themselves'; end if;
  if (select count(*) from public.people where tree_id = p_tree_id and id in (p_a, p_b)) <> 2 then
    raise exception 'Person not found in this tree';
  end if;

  if p_kind = 'parent' then
    if not exists (
      select 1 from public.people
      where id = p_b and tree_id = p_tree_id and p_a = any(parent_ids)
    ) then
      raise exception 'Parent relationship not found';
    end if;
    update public.people
    set parent_ids = array_remove(parent_ids, p_a)
    where id = p_b and tree_id = p_tree_id;
  elsif p_kind = 'partner' then
    if not exists (
      select 1 from public.people
      where tree_id = p_tree_id and (
        (id = p_a and p_b = any(partner_ids))
        or (id = p_b and p_a = any(partner_ids))
      )
    ) then
      raise exception 'Partner relationship not found';
    end if;
    update public.people
    set partner_ids = array_remove(partner_ids, p_b)
    where id = p_a and tree_id = p_tree_id;
    update public.people
    set partner_ids = array_remove(partner_ids, p_a)
    where id = p_b and tree_id = p_tree_id;
  else
    raise exception 'Invalid relationship type';
  end if;
end;
$$;

revoke execute on function public.remove_link(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.remove_link(uuid, text, uuid, uuid) to authenticated;
