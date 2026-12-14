# Vokabeln lernen

Kleine Lern-App für Englisch-Vokabeln (PWA, läuft im Browser und lässt sich auf den Homescreen legen).

- **Lernansicht** (Tablet): Bereiche/Wochen auswählen, üben mit Karteikarten, Multiple Choice, Eintippen oder Mix, eigener Bereich „Meine Fehlerwörter“.
- **Elternbereich** (nur mit dem Elternkonto): Vokabeln eintragen oder per Foto-Text (iPhone Live Text) einfügen, Übersicht über Lernzeiten, Fehler und Problemwörter.

## Technik

- Statische Seite (HTML/CSS/JavaScript ohne Build), gehostet über GitHub Pages.
- Daten in Supabase (Login + Row Level Security), mit lokaler Zwischenspeicherung bei fehlendem Internet.
- Zwei Rollen pro Familie: **Elternkonto** (verwaltet Vokabeln, sieht Auswertung; Lernansicht nur als Vorschau ohne Speichern) und **Kinderkonto** (darf nur lernen). Die Rechte erzwingt die Datenbank.
- Ohne Eintrag in `js/config.js` oder mit `?demo` in der Adresse startet die App im **Demo-Modus** (Beispieldaten, nur lokal).

## Einrichtung

1. In Supabase im **SQL Editor** den Inhalt von `supabase/schema.sql` ausführen.
2. Unter **Authentication → Users → Add user → Create new user** zwei Konten anlegen (Eltern und Kind, „Auto Confirm User“ an).
3. In `supabase/familie-anlegen.sql` die beiden E-Mail-Adressen eintragen und im SQL Editor ausführen.
4. Unter **Authentication → Sign In / Providers** „Allow new users to sign up“ ausschalten.
5. Project URL und Publishable Key in `js/config.js` eintragen.
6. In GitHub unter **Settings → Pages** „Deploy from a branch“, Branch `main`, Ordner `/ (root)` wählen.

Lokal testen: einen beliebigen statischen Webserver im Projektordner starten (z. B. `npx serve`).
