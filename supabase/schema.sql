-- Vokabeln lernen – Datenbank-Einrichtung
-- Einmal komplett im Supabase "SQL Editor" ausführen (Run). Darf jederzeit
-- erneut ausgeführt werden, vorhandene Vokabeln und Ergebnisse bleiben erhalten.
--
-- Rechte (werden von der Datenbank erzwungen, nicht nur von der App):
--   * Konten gehören zu einer Familie (Tabelle family_members), Rolle 'parent' oder 'child'.
--   * Alle Familienmitglieder sehen die Vokabeln und Ergebnisse ihrer Familie, sonst nichts.
--   * Nur Eltern dürfen Bereiche, Vokabeln und Einstellungen anlegen, ändern oder löschen.
--   * Kinder dürfen nur neue Lernergebnisse speichern (nicht ändern oder löschen).
-- Familien werden mit supabase/familie-anlegen.sql eingerichtet.

-- ---------- Familien ----------
create table if not exists public.family_members (
  user_id     uuid primary key references auth.users on delete cascade,
  family_id   uuid not null,
  role        text not null check (role in ('parent', 'child')),
  created_at  timestamptz not null default now()
);

create or replace function public.my_family() returns uuid
  language sql stable security definer set search_path = public
  as $$ select family_id from public.family_members where user_id = auth.uid() $$;

create or replace function public.is_parent() returns boolean
  language sql stable security definer set search_path = public
  as $$ select coalesce((select role = 'parent' from public.family_members where user_id = auth.uid()), false) $$;

revoke execute on function public.my_family() from public, anon;
revoke execute on function public.is_parent() from public, anon;
grant execute on function public.my_family() to authenticated;
grant execute on function public.is_parent() to authenticated;

-- ---------- Daten ----------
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

create table if not exists public.family_settings (
  family_id       uuid primary key default public.my_family(),
  child_name      text,
  typo_tolerance  boolean not null default true,
  created_at      timestamptz not null default now()
);

-- Familien-Spalte an allen Datentabellen (wird automatisch gefüllt).
alter table public.units    add column if not exists family_id uuid;
alter table public.words    add column if not exists family_id uuid;
alter table public.sessions add column if not exists family_id uuid;
alter table public.attempts add column if not exists family_id uuid;
alter table public.units    alter column family_id set default public.my_family();
alter table public.words    alter column family_id set default public.my_family();
alter table public.sessions alter column family_id set default public.my_family();
alter table public.attempts alter column family_id set default public.my_family();

-- Testtermin je Bereich und Wiederholungsregel der Familie:
-- test_repeat 'weekly' | 'biweekly' | 'monthly' | 'none' (leer = jede Woche donnerstags),
-- test_anchor = ein Testtag der Regel (daraus folgen Wochentag, Rhythmus bzw. „3. Donnerstag im Monat“).
alter table public.units           add column if not exists test_date date;
alter table public.family_settings add column if not exists test_repeat text check (test_repeat in ('weekly', 'biweekly', 'monthly', 'none'));
alter table public.family_settings add column if not exists test_anchor date;

-- Alte Einstellungstabelle aus der ersten Version (PIN) wird nicht mehr gebraucht.
drop table if exists public.settings;

create index if not exists units_family_idx    on public.units (family_id);
create index if not exists words_unit_idx      on public.words (unit_id);
create index if not exists words_family_idx    on public.words (family_id);
create index if not exists sessions_family_idx on public.sessions (family_id);
create index if not exists attempts_word_idx   on public.attempts (word_id);
create index if not exists attempts_family_idx on public.attempts (family_id);

-- ---------- Zugriffsregeln ----------
alter table public.family_members  enable row level security;
alter table public.units           enable row level security;
alter table public.words           enable row level security;
alter table public.sessions        enable row level security;
alter table public.attempts        enable row level security;
alter table public.family_settings enable row level security;

-- Alle bisherigen Regeln entfernen, dann neu anlegen.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('family_members', 'units', 'words', 'sessions', 'attempts', 'family_settings')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Eigene Mitgliedschaft lesen (Rolle). Ändern nur per SQL durch den Betreiber.
create policy "eigene Mitgliedschaft lesen" on public.family_members
  for select to authenticated using (user_id = auth.uid());

-- Bereiche, Vokabeln, Einstellungen: Familie liest, Eltern schreiben.
do $$
declare t text;
begin
  foreach t in array array['units', 'words', 'family_settings'] loop
    execute format('create policy "Familie liest" on public.%I for select to authenticated using (family_id = public.my_family())', t);
    execute format('create policy "Eltern legen an" on public.%I for insert to authenticated with check (family_id = public.my_family() and public.is_parent())', t);
    execute format('create policy "Eltern ändern" on public.%I for update to authenticated using (family_id = public.my_family() and public.is_parent()) with check (family_id = public.my_family() and public.is_parent())', t);
    execute format('create policy "Eltern löschen" on public.%I for delete to authenticated using (family_id = public.my_family() and public.is_parent())', t);
  end loop;
end $$;

-- Lerneinheiten: Familie liest, jedes Konto legt eigene an und aktualisiert nur eigene.
create policy "Familie liest" on public.sessions for select to authenticated
  using (family_id = public.my_family());
create policy "eigene anlegen" on public.sessions for insert to authenticated
  with check (family_id = public.my_family() and owner = auth.uid());
create policy "eigene aktualisieren" on public.sessions for update to authenticated
  using (family_id = public.my_family() and owner = auth.uid())
  with check (family_id = public.my_family() and owner = auth.uid());
create policy "Eltern löschen" on public.sessions for delete to authenticated
  using (family_id = public.my_family() and public.is_parent());

-- Einzelne Antworten: nur hinzufügen, nie ändern; löschen nur Eltern.
create policy "Familie liest" on public.attempts for select to authenticated
  using (family_id = public.my_family());
create policy "eigene anlegen" on public.attempts for insert to authenticated
  with check (family_id = public.my_family() and owner = auth.uid());
create policy "Eltern löschen" on public.attempts for delete to authenticated
  using (family_id = public.my_family() and public.is_parent());

-- Tabellenrechte: angemeldete Konten (die Regeln oben grenzen weiter ein),
-- nicht angemeldete Besucher bekommen nichts.
grant usage on schema public to authenticated;
grant select on public.family_members to authenticated;
grant select, insert, update, delete on public.units, public.words, public.sessions, public.family_settings to authenticated;
grant select, insert, delete on public.attempts to authenticated;
revoke update on public.attempts from authenticated;
