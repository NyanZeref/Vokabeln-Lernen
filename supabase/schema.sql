-- Vokabeln lernen – Datenbank-Einrichtung
-- Einmal komplett im Supabase "SQL Editor" ausführen (Run).
-- Jede Tabelle ist durch Row Level Security geschützt:
-- Ein angemeldetes Konto sieht und ändert nur seine eigenen Zeilen.

create table if not exists public.units (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.words (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  unit_id     uuid not null references public.units(id) on delete cascade,
  en          text not null,
  de          text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  unit_names  text,
  mode        text,
  direction   text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz not null default now(),
  total       int not null default 0,
  correct     int not null default 0,
  wrong       int not null default 0,
  finished    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.attempts (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  session_id  uuid references public.sessions(id) on delete cascade,
  word_id     uuid not null references public.words(id) on delete cascade,
  unit_id     uuid references public.units(id) on delete cascade,
  mode        text,
  direction   text,
  correct     boolean not null,
  answer      text,
  created_at  timestamptz not null default now()
);

create table if not exists public.settings (
  owner           uuid primary key default auth.uid() references auth.users on delete cascade,
  child_name      text,
  parent_pin      text,
  typo_tolerance  boolean not null default true,
  created_at      timestamptz not null default now()
);

create index if not exists words_unit_idx     on public.words (unit_id);
create index if not exists attempts_word_idx  on public.attempts (word_id);
create index if not exists attempts_time_idx  on public.attempts (created_at);

alter table public.units    enable row level security;
alter table public.words    enable row level security;
alter table public.sessions enable row level security;
alter table public.attempts enable row level security;
alter table public.settings enable row level security;

drop policy if exists "eigene Daten" on public.units;
drop policy if exists "eigene Daten" on public.words;
drop policy if exists "eigene Daten" on public.sessions;
drop policy if exists "eigene Daten" on public.attempts;
drop policy if exists "eigene Daten" on public.settings;

create policy "eigene Daten" on public.units    for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "eigene Daten" on public.words    for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "eigene Daten" on public.sessions for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "eigene Daten" on public.attempts for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "eigene Daten" on public.settings for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

-- Zugriff für angemeldete Konten freigeben (neue Supabase-Projekte tun das
-- nicht mehr automatisch). Nicht angemeldete Besucher (anon) bekommen nichts.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.units, public.words, public.sessions, public.attempts, public.settings to authenticated;
