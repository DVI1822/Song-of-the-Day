-- ---------------------------------------------------------------------------
-- Find friends from your phone's contacts
--
-- The app reads your contacts on the phone and turns every email and phone
-- number into a one-way fingerprint (SHA-256) before anything leaves the
-- phone. Only fingerprints come here; they are compared and then forgotten.
-- Nobody's contacts are ever stored.
--
--   email  -> sha256('e:' || lower(trimmed email))
--   phone  -> sha256('p:' || last 9 digits)      (so +1 512 555 0134,
--             512-555-0134 and 1 (512) 555-0134 all match)
--
-- Accounts are email, so everyone can be found by their email. Anyone can
-- also add a phone number in Settings so friends find them by number; only
-- its fingerprint and last two digits are kept. And anyone can turn being
-- found off altogether.
-- ---------------------------------------------------------------------------

create table if not exists public.contact_keys (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone_hash text check (phone_hash ~ '^[0-9a-f]{64}$'),
  phone_hint text check (char_length(phone_hint) <= 8), -- last two digits, to show in Settings
  findable boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists contact_keys_phone_hash on public.contact_keys (phone_hash);

alter table public.contact_keys enable row level security;

-- your own row only
drop policy if exists "own contact keys" on public.contact_keys;
create policy "own contact keys" on public.contact_keys
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.contact_keys to authenticated;

-- How many fingerprints each person has checked today, so nobody can run the
-- whole phone book through it.
create table if not exists public.contact_lookups (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);

alter table public.contact_lookups enable row level security;
-- no policies: only the function below touches it

-- Which of these fingerprints belong to someone here. Returns each match
-- once per fingerprint it matched, so the phone can say which contact it is.
create or replace function public.people_from_contacts(email_hashes text[], phone_hashes text[])
returns table (
  id uuid,
  username text,
  display_name text,
  first_name text,
  last_name text,
  avatar_url text,
  matched text
)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  asked integer := coalesce(array_length(email_hashes, 1), 0) + coalesce(array_length(phone_hashes, 1), 0);
  used integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = 'P0001';
  end if;
  if asked > 2000 then
    raise exception 'Too many at once' using errcode = 'P0001';
  end if;

  insert into public.contact_lookups as l (user_id, day, n)
    values (me, current_date, asked)
    on conflict (user_id, day) do update set n = l.n + excluded.n
    returning l.n into used;
  if used > 20000 then
    raise exception 'That''s enough for today' using errcode = 'P0001';
  end if;

  return query
    with keys as (
      select u.id as uid, encode(pg_catalog.sha256(convert_to('e:' || lower(btrim(u.email)), 'UTF8')), 'hex') as h
      from auth.users u
      where u.email is not null
      union all
      select k.user_id, k.phone_hash
      from public.contact_keys k
      where k.phone_hash is not null
    )
    select p.id, p.username, p.display_name, p.first_name, p.last_name, p.avatar_url, f.h
    from keys f
    join public.profiles p on p.id = f.uid
    left join public.contact_keys k on k.user_id = p.id
    where (f.h = any (coalesce(email_hashes, '{}')) or f.h = any (coalesce(phone_hashes, '{}')))
      and p.id <> me
      and coalesce(k.findable, true)
      and p.id not in (select public.hidden_people());
end;
$$;

revoke all on function public.people_from_contacts(text[], text[]) from public, anon;
grant execute on function public.people_from_contacts(text[], text[]) to authenticated;

-- The old Android-only matcher took plain emails. Contacts now only ever
-- arrive as fingerprints, so it goes.
drop function if exists public.people_by_email(text[]);
