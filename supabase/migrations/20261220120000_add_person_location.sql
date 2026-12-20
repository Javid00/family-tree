alter table public.people
  add column if not exists city text
    check (city is null or char_length(city) <= 100),
  add column if not exists country text
    check (country is null or char_length(country) <= 100);

grant update (city, country) on public.people to authenticated;
