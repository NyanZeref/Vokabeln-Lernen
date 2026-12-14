// „App installieren“: legt die App mit eigenem Symbol auf den Startbildschirm.
// Wo der Browser es erlaubt (Chrome, Edge, Samsung Internet, neuere Silk-Versionen), startet der Knopf
// die Installation direkt. Sonst zeigt er eine Anleitung passend zum Gerät.
import { dialog, toast } from './util.js';
import { icon } from './icons.js';

let prompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  prompt = e;
});

window.addEventListener('appinstalled', () => {
  prompt = null;
  document.querySelectorAll('[data-install]').forEach(b => b.remove());
  toast('Die App ist jetzt auf dem Startbildschirm.');
});

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const ua = navigator.userAgent;
const isSilk = /\bSilk\//.test(ua) || /\bKF[A-Z]{2,4}\b/.test(ua);
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isSamsung = /SamsungBrowser/.test(ua);

function guide() {
  if (isSilk) return {
    title: 'App auf das Fire-Tablet holen',
    steps: [
      'Oben rechts im Silk-Browser auf das Menü ⋮ tippen.',
      '„Zum Startbildschirm hinzufügen“ oder „App installieren“ wählen und bestätigen.',
      'Gibt es den Eintrag nicht: auf den Stern ☆ tippen und die Seite als Favorit speichern. Sie erscheint dann auf der Startseite von Silk.',
      'Tablet mit Kinderprofil (Amazon Kids): Die Seite muss erst im Elternprofil unter Amazon Kids → Inhalte hinzufügen → Websites freigegeben werden.',
    ],
  };
  if (isIOS) return {
    title: 'App auf iPhone oder iPad holen',
    steps: [
      'Diese Seite in Safari öffnen.',
      'Unten (beim iPad oben) auf Teilen tippen – das Quadrat mit dem Pfeil nach oben.',
      'Nach unten scrollen und „Zum Home-Bildschirm“ wählen, dann „Hinzufügen“.',
      'Die App vom Home-Bildschirm aus öffnen und dort einmal anmelden – sie hat einen eigenen Speicher, getrennt von Safari.',
    ],
  };
  if (isSamsung) return {
    title: 'App auf das Gerät holen',
    steps: [
      'Unten rechts auf das Menü ☰ tippen.',
      '„Seite hinzufügen zu“ und dann „Startbildschirm“ wählen.',
    ],
  };
  if (isAndroid) return {
    title: 'App auf das Gerät holen',
    steps: [
      'Oben rechts im Browser auf das Menü ⋮ tippen.',
      '„App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen und bestätigen.',
    ],
  };
  return {
    title: 'App auf dem Computer installieren',
    steps: [
      'In Chrome oder Edge rechts in der Adressleiste auf das Installieren-Symbol klicken.',
      'Alternativ im Browsermenü „App installieren“ bzw. „Speichern und teilen → Seite als App installieren“ wählen.',
    ],
  };
}

/** HTML für den Knopf; leer, wenn die App schon installiert läuft. */
export function installButton(cls = 'link', label = 'App installieren') {
  if (isStandalone()) return '';
  return `<button type="button" class="${cls}" data-install>${cls.includes('btn') ? icon('install') + ' ' : ''}${label}</button>`;
}

/** Verknüpft alle Installieren-Knöpfe innerhalb von root. */
export function bindInstall(root = document) {
  root.querySelectorAll('[data-install]').forEach(b => b.addEventListener('click', async () => {
    if (prompt) {
      const p = prompt;
      try {
        await p.prompt();
        prompt = null; // pro Ereignis nur ein Aufruf erlaubt
        const { outcome } = await p.userChoice;
        if (outcome !== 'accepted') toast('Installation abgebrochen – geht jederzeit wieder über diesen Knopf.');
        return;
      } catch {
        // Browser lehnt ab (z. B. schon einmal gefragt) → Anleitung zeigen
      }
    }
    const g = guide();
    dialog({ title: g.title, steps: g.steps, ok: 'Verstanden', cancel: null });
  }));
}
