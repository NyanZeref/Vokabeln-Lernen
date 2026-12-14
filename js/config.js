// Zugangsdaten des Supabase-Projekts (Project Settings → API Keys).
// Der "publishable" Schlüssel darf öffentlich sein: Die Daten sind
// durch Login + Row Level Security geschützt (siehe supabase/schema.sql).
// Bleiben beide Felder leer, startet die App im Demo-Modus (nur lokal).
export const SUPABASE_URL = 'https://tgbwkhvavnkpjnwzafgh.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_nhWzFrpSShUvOLVOr1kTlw_DD3XWeN_';

// Angaben für die Datenschutzerklärung (Seite "Datenschutz" in der App).
// Wer die App für andere Familien betreibt, muss hier Name und Kontakt
// eintragen (Pflichtangabe nach Art. 13 DSGVO). Achtung: Diese Datei ist öffentlich.
export const OPERATOR = {
  name: '',      // z. B. 'Max Mustermann'
  address: '',   // z. B. 'Musterstraße 1, 12345 Musterstadt'
  email: '',     // z. B. 'vokabeln@example.de'
};

// Serverstandort der Datenbank (Supabase → Project Settings → General → Region).
export const DATA_REGION = '';   // z. B. 'EU (Frankfurt am Main)'
