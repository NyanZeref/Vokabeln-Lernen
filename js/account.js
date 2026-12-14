// Konto-Funktionen, die Eltern- und Kinderansicht gemeinsam nutzen.
import { changePassword, currentEmail, logout } from './store.js';
import { dialog, toast } from './util.js';

export async function passwordDialog() {
  const ok = await dialog({
    title: 'Passwort ändern',
    text: `Für das Konto ${currentEmail()}. Danach gilt das neue Passwort auf allen Geräten; wer schon angemeldet ist, bleibt angemeldet.`,
    username: currentEmail(),
    fields: [
      { name: 'current', label: 'Aktuelles Passwort', type: 'password', autocomplete: 'current-password' },
      { name: 'next', label: 'Neues Passwort (mindestens 8 Zeichen)', type: 'password', autocomplete: 'new-password' },
      { name: 'repeat', label: 'Neues Passwort wiederholen', type: 'password', autocomplete: 'new-password' },
    ],
    ok: 'Passwort ändern',
    onSubmit: async v => {
      if (!v.current) return 'Bitte das aktuelle Passwort eingeben.';
      if (v.next.length < 8) return 'Das neue Passwort muss mindestens 8 Zeichen haben.';
      if (v.next !== v.repeat) return 'Die beiden neuen Passwörter sind verschieden.';
      if (!navigator.onLine) return 'Dafür wird eine Internetverbindung gebraucht.';
      try { await changePassword(v.current, v.next); return null; } catch (e) { return e.message; }
    },
  });
  if (ok) toast('Passwort geändert ✓');
}

export async function logoutDialog() {
  if (await dialog({ title: 'Abmelden?', text: 'Auf diesem Gerät muss danach neu angemeldet werden.', ok: 'Abmelden', danger: true })) {
    await logout();
    location.replace(location.pathname);
    location.reload();
  }
}
