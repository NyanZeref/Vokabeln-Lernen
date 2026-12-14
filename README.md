# Vokabeln lernen

Kleine Lern-App für Englisch-Vokabeln (PWA, läuft im Browser und lässt sich auf den Homescreen legen).

- **Lernansicht** (Tablet): Bereiche/Wochen auswählen, üben mit Karteikarten, Multiple Choice, Eintippen oder Mix, eigener Bereich „Meine Fehlerwörter“.
- **Elternbereich** (nur mit dem Elternkonto): Vokabeln eintragen oder per Foto-Text (iPhone Live Text) einfügen (Lautschrift, Seitenzahlen, Zusätze und Beispielsätze werden automatisch entfernt), Übersicht über Lernzeiten, Fehler und Problemwörter.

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
5. Project URL und Publishable Key in `js/config.js` eintragen und die Project URL in `index.html` in der Sicherheitsregel (`Content-Security-Policy`, Eintrag `connect-src`) ersetzen – sonst blockiert der Browser die Verbindung zur Datenbank.
6. Unter **Authentication → Sign In / Providers → Email** die Mindestlänge für Passwörter auf 8 setzen.
7. In GitHub unter **Settings → Pages** „Deploy from a branch“, Branch `main`, Ordner `/ (root)` wählen.

## Neue Version veröffentlichen

Vor jedem Commit `node tools/bump-version.mjs` ausführen. Das erhöht die Versionsnummer in `js/version.js` und `sw.js`; geöffnete Apps laden die neue Version dann automatisch, sobald gerade keine Lernrunde läuft.

## Datenschutz

- Datenschutzerklärung in der App unter `#/datenschutz` (Text in `js/privacy.js`).
- Wer die App für andere Familien betreibt, trägt in `js/config.js` unter `OPERATOR` Name, Anschrift und E-Mail sowie unter `DATA_REGION` den Serverstandort ein Der Auftragsverarbeitungsvertrag (DPA) mit Supabase ist Teil der Supabase-Nutzungsbedingungen und gilt automatisch.
- Es werden keine fremden Server eingebunden: Supabase-Bibliothek (`vendor/`) und Schrift Nunito (`fonts/`, SIL Open Font License) liegen im Projekt.
- Eltern können im Elternbereich alle Daten herunterladen und löschen.

## Sicherheit

- Zugriffsrechte erzwingt die Datenbank (Row Level Security), nicht die App: Kinder können nur Lernergebnisse hinzufügen, Familien sehen nur ihre eigenen Daten, Registrierung ist abgeschaltet.
- Alle Nutzereingaben werden vor der Anzeige maskiert.
- Eine Content-Security-Policy in `index.html` erlaubt nur Code von der eigenen Seite und Verbindungen zur eigenen Supabase-Datenbank.

Lokal testen: einen beliebigen statischen Webserver im Projektordner starten (z. B. `npx serve`).
