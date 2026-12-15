import * as store from './store.js';
import { renderHome, renderLearn, inRound } from './kid.js';
import { renderGame, inGame } from './games.js';
import { renderOverview, renderUnits, renderUnit, renderImport, renderSettings, hasUnsavedWork } from './parent.js';
import { renderPrivacy } from './privacy.js';
import { icon } from './icons.js';
import { $, esc } from './util.js';
import { installButton, bindInstall } from './install.js';

const app = document.getElementById('app');
let loggedIn = false;

function route() {
  const parts = (location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean);
  window.scrollTo(0, 0);
  document.body.dataset.view = parts[0] || 'home';
  document.querySelector('.confetti')?.remove();
  if (parts[0] === 'datenschutz') return renderPrivacy(app);
  if (!loggedIn) return renderLogin();
  if (parts[0] === 'lernen') return renderLearn(app);
  if (parts[0] === 'spiel') return renderGame(app);
  if (!store.data.role) return renderNoFamily();
  if (parts[0] === 'eltern') {
    // Elternbereich nur für das Elternkonto (die Datenbank verweigert Kindern ohnehin jede Änderung).
    if (store.data.role === 'child') { location.replace('#/'); return; }
    if (parts[1] === 'vokabeln') return renderUnits(app);
    if (parts[1] === 'bereich' && parts[3] === 'import') return renderImport(app, parts[2]);
    if (parts[1] === 'bereich') return renderUnit(app, parts[2]);
    if (parts[1] === 'einstellungen') return renderSettings(app);
    return renderOverview(app);
  }
  return renderHome(app);
}

function renderLogin(msg = '') {
  document.body.dataset.view = 'login';
  app.innerHTML = `
    <div class="login-wrap">
      <form class="login" id="login">
        <img class="login-logo" src="icons/icon.svg" alt="">
        <h1>Vokabeln lernen</h1>
        <p class="muted">Englisch-Vokabeln üben – mit Karteikarten, Auswahl und Schreiben.</p>
        <label class="field"><span>E-Mail</span><input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required></label>
        <label class="field"><span>Passwort</span><input name="pw" type="password" autocomplete="current-password" required></label>
        <p class="error">${esc(msg)}</p>
        <button class="btn primary wide" type="submit">Anmelden</button>
        <p class="muted small">Die Anmeldung ist auf jedem Gerät nur einmal nötig. Zugangsdaten erhalten Sie von Ihren Eltern bzw. vom Betreiber der App.</p>
        ${installButton('btn ghost wide', 'App auf dieses Gerät holen')}
        <a class="link small" href="#/datenschutz">${icon('shield')} Datenschutz</a>
      </form>
    </div>`;
  bindInstall(app);
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    f.querySelector('button').disabled = true;
    try {
      await store.login(f.email.value.trim(), f.pw.value);
      loggedIn = true;
      await start();
    } catch (err) {
      renderLogin(/invalid/i.test(err.message) ? 'E-Mail oder Passwort stimmt nicht.'
        : !navigator.onLine ? 'Keine Internetverbindung.' : `Anmeldung fehlgeschlagen: ${err.message}`);
    }
  });
}

function renderNoFamily() {
  app.innerHTML = `
    <div class="login-wrap">
      <div class="login">
        <img class="login-logo" src="icons/icon.svg" alt="">
        <h1>Konto noch nicht eingerichtet</h1>
        <p class="muted">Die Anmeldung hat geklappt, aber dieses Konto (${esc(store.currentEmail())}) ist noch keiner Familie zugeordnet.
          Bitte wenden Sie sich an den Betreiber der App.</p>
        <button class="btn primary wide" id="retry">Erneut versuchen</button>
        <button class="link" id="out">Abmelden</button>
      </div>
    </div>`;
  $('#retry').addEventListener('click', start);
  $('#out').addEventListener('click', async () => { await store.logout(); location.reload(); });
}

function updateStatus() {
  let el = document.getElementById('net');
  if (!el) { el = document.createElement('div'); el.id = 'net'; document.body.appendChild(el); }
  const pending = store.status.pending();
  el.textContent = store.status.offline
    ? `Offline${pending ? ` – ${pending} Änderung${pending === 1 ? '' : 'en'} werden später gespeichert` : ''}`
    : '';
  el.classList.toggle('show', store.status.offline);
}

// ---------- Automatische Updates ----------
// Neue Version wird im Hintergrund geladen; neu gestartet wird erst, wenn
// gerade nichts verloren gehen kann (keine Lernrunde, kein offenes Formular).
let swReg = null;
let updateReady = false;
const safeToReload = () => !inRound() && !inGame() && !hasUnsavedWork()
  && !document.querySelector('.overlay, input:focus, textarea:focus')
  && !(location.hash || '').includes('/bereich/');
function reloadIfReady() {
  if (updateReady && safeToReload()) location.reload();
}

async function setupUpdates() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // erste Installation, kein Update
    updateReady = true;
    reloadIfReady();
  });
  try { swReg = await navigator.serviceWorker.register('sw.js'); } catch { /* ohne SW geht es auch */ }
  setInterval(() => swReg?.update().catch(() => {}), 30 * 60 * 1000);
}

let started = false;
async function start() {
  app.innerHTML = `<div class="loading"><img src="icons/icon.svg" alt=""><span>Lade Vokabeln …</span></div>`;
  await store.load();
  if ((!location.hash || location.hash === '#/') && store.data.role === 'parent') location.replace('#/eltern');
  if (!started) {
    started = true;
    store.onStatus(updateStatus);
    // Beim Zurückkehren zur App: nach Updates schauen und neue Daten vom anderen Gerät holen.
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible') return;
      swReg?.update().catch(() => {});
      reloadIfReady();
      if (inRound() || inGame() || document.querySelector('.overlay, input:focus, textarea:focus')) return;
      const h = location.hash || '#/';
      if (!['#/', '#', '#/eltern', '#/eltern/vokabeln'].includes(h)) return;
      await store.load();
      if ((location.hash || '#/') === h && !document.querySelector('.overlay')) route();
    });
  }
  updateStatus();
  route();
}

async function boot() {
  window.addEventListener('hashchange', () => { route(); reloadIfReady(); });
  setupUpdates();
  try {
    await store.init();
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="loading"><span>Die App konnte nicht geladen werden. Bitte Internetverbindung prüfen und neu öffnen.</span></div>';
    return;
  }
  loggedIn = !!(await store.currentUser());
  if (!loggedIn) return route();
  await start();
}

boot();
