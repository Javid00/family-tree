create or replace function public.rename_tree(p_tree_id uuid, p_name text)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_tree_admin(p_tree_id) then raise exception 'Tree owner or admin required'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
    raise exception 'Tree name must be 1–100 characters';
  end if;
  update public.trees set name = btrim(p_name) where id = p_tree_id;
  if not found then raise exception 'Tree not found'; end if;
end;
$$;
revoke all on function public.rename_tree(uuid, text) from public, anon;
grant execute on function public.rename_tree(uuid, text) to authenticated;

notify pgrst, 'reload schema';
