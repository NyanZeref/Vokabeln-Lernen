# Vokabeln lernen

Kleine Lern-App für Englisch-Vokabeln (PWA, läuft im Browser und lässt sich auf den Homescreen legen).

- **Lernansicht** (Tablet): Bereiche/Wochen auswählen, üben mit Karteikarten, Multiple Choice, Eintippen oder Mix, eigener Bereich „Meine Fehlerwörter“.
- **Elternbereich** (PIN-geschützt): Vokabeln eintragen oder per Foto-Text (iPhone Live Text) einfügen, Übersicht über Lernzeiten, Fehler und Problemwörter.

## Technik

- Statische Seite (HTML/CSS/JavaScript ohne Build), gehostet über GitHub Pages.
- Daten in Supabase (Login + Row Level Security), mit lokaler Zwischenspeicherung bei fehlendem Internet.
- Ohne Eintrag in `js/config.js` startet die App im **Demo-Modus** (Beispieldaten, nur lokal).

## Einrichtung

1. In Supabase im **SQL Editor** den Inhalt von `supabase/schema.sql` ausführen.
2. Unter **Authentication → Users → Add user** ein Familienkonto anlegen („Auto Confirm User“ anhaken).
3. Unter **Authentication → Sign In / Providers** „Allow new users to sign up“ ausschalten.
4. Project URL und Publishable (anon) Key in `js/config.js` eintragen.
5. In GitHub unter **Settings → Pages** „Deploy from a branch“, Branch `main`, Ordner `/ (root)` wählen.

Lokal testen: einen beliebigen statischen Webserver im Projektordner starten (z. B. `npx serve`).
