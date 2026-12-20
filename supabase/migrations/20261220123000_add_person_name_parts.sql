alter table public.people
  add column if not exists first_name text default '',
  add column if not exists last_name text default '';

update public.people
set
  first_name = split_part(normalized_name, ' ', 1),
  last_name = regexp_replace(normalized_name, '^[^ ]+[ ]*', '')
from (
  select id, regexp_replace(btrim(coalesce(name, '')), '[[:space:]]+', ' ', 'g') as normalized_name
  from public.people
) normalized_people
where public.people.id = normalized_people.id
  and (
    public.people.first_name is null
    or public.people.first_name = ''
    or public.people.last_name is null
  );

alter table public.people
  alter column first_name set default '',
  alter column first_name set not null,
  alter column last_name set default '',
  alter column last_name set not null;

grant update (first_name, last_name) on table public.people to authenticated;
