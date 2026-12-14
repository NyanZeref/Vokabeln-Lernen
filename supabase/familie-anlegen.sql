-- Familie einrichten oder erweitern.
-- Vorher alle Konten unter Authentication → Users → Add user anlegen.
-- Dann unten die E-Mail-Adressen eintragen und im SQL Editor ausführen.
--
-- * Beliebig viele Eltern- und Kinderkonten pro Familie.
-- * Gehört eines der Konten schon zu einer Familie, kommen die anderen dazu
--   (z. B. später den Vater ergänzen: Mutter + Vater eintragen).
-- * Gehören Konten zu verschiedenen Familien, bricht das Skript ab und ändert nichts.

do $$
declare
  eltern text[] := array['ELTERN@BEISPIEL.DE'];   -- ← Elternkonten, durch Komma getrennt
  kinder text[] := array['KIND@BEISPIEL.DE'];     -- ← Kinderkonten, durch Komma getrennt

  alle text[];
  e text;
  uid uuid;
  ids uuid[] := '{}';
  fams uuid[];
  fam uuid;
begin
  select array_agg(lower(trim(x))) into eltern from unnest(eltern) x;
  select array_agg(lower(trim(x))) into kinder from unnest(kinder) x;
  alle := eltern || kinder;

  foreach e in array alle loop
    select id into uid from auth.users where lower(email) = e;
    if uid is null then raise exception 'Konto % nicht gefunden – E-Mail prüfen', e; end if;
    ids := ids || uid;
  end loop;
  if exists (select 1 from unnest(eltern) a join unnest(kinder) b on a = b) then
    raise exception 'Ein Konto kann nicht gleichzeitig Eltern- und Kinderkonto sein';
  end if;

  select array_agg(distinct family_id) into fams from public.family_members where user_id = any(ids);
  if coalesce(array_length(fams, 1), 0) > 1 then
    raise exception 'Diese Konten gehören schon zu verschiedenen Familien – bitte melden';
  end if;
  fam := coalesce(fams[1], gen_random_uuid());

  insert into public.family_members (user_id, family_id, role)
    select u.id, fam, case when lower(u.email) = any(eltern) then 'parent' else 'child' end
    from auth.users u where u.id = any(ids)
    on conflict (user_id) do update set family_id = excluded.family_id, role = excluded.role;

  -- Bereits vorhandene Daten dieser Konten der Familie zuordnen.
  update public.units    set family_id = fam where family_id is null and owner = any(ids);
  update public.words    set family_id = fam where family_id is null and owner = any(ids);
  update public.sessions set family_id = fam where family_id is null and owner = any(ids);
  update public.attempts set family_id = fam where family_id is null and owner = any(ids);

  raise notice 'Fertig: % Elternkonto/-konten und % Kinderkonto/-konten in Familie %.',
    array_length(eltern, 1), array_length(kinder, 1), fam;
end $$;

-- Kontrolle: Wer gehört zu welcher Familie?
select u.email, m.role, m.family_id
from public.family_members m join auth.users u on u.id = m.user_id
order by m.family_id, m.role, u.email;
