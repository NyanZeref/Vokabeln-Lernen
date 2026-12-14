-- Familie einrichten: Elternkonto und Kinderkonto verbinden.
-- Vorher beide Konten unter Authentication → Users → Add user anlegen.
-- Dann unten die zwei E-Mail-Adressen eintragen und im SQL Editor ausführen.
--
-- Weitere Konten (z. B. zweites Elternteil, Geschwisterkind) später einfach mit
-- denselben Zeilen hinzufügen: Ist das Elternkonto schon in einer Familie,
-- kommt das neue Konto in dieselbe Familie.

do $$
declare
  eltern_email text := 'ELTERN@BEISPIEL.DE';   -- ← E-Mail des Elternkontos
  kind_email   text := 'KIND@BEISPIEL.DE';     -- ← E-Mail des Kinderkontos
  p uuid; k uuid; fam uuid;
begin
  select id into p from auth.users where lower(email) = lower(trim(eltern_email));
  select id into k from auth.users where lower(email) = lower(trim(kind_email));
  if p is null then raise exception 'Elternkonto % nicht gefunden – E-Mail prüfen', eltern_email; end if;
  if k is null then raise exception 'Kinderkonto % nicht gefunden – E-Mail prüfen', kind_email; end if;
  if p = k then raise exception 'Eltern- und Kinderkonto müssen verschiedene Konten sein'; end if;

  select family_id into fam from public.family_members where user_id = p;
  if fam is null then fam := gen_random_uuid(); end if;

  insert into public.family_members (user_id, family_id, role) values (p, fam, 'parent')
    on conflict (user_id) do update set family_id = excluded.family_id, role = 'parent';
  insert into public.family_members (user_id, family_id, role) values (k, fam, 'child')
    on conflict (user_id) do update set family_id = excluded.family_id, role = 'child';

  -- Bereits vorhandene Daten (z. B. aus dem ersten Test) der Familie zuordnen.
  update public.units    set family_id = fam where family_id is null and owner in (p, k);
  update public.words    set family_id = fam where family_id is null and owner in (p, k);
  update public.sessions set family_id = fam where family_id is null and owner in (p, k);
  update public.attempts set family_id = fam where family_id is null and owner in (p, k);

  raise notice 'Fertig: Familie % mit Eltern- und Kinderkonto eingerichtet.', fam;
end $$;
