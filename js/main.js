import * as store from './store.js';
import { renderHome, renderLearn, inRound } from './kid.js';
import { renderOverview, renderUnits, renderUnit, renderImport, renderSettings } from './parent.js';
import { $, esc } from './util.js';

const app = document.getElementById('app');

function route() {
  const parts = (location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'lernen') return renderLearn(app);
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
  app.innerHTML = `
    <form class="login" id="login">
      <p class="huge">📘</p>
      <h1>Vokabeln lernen</h1>
      <p class="muted">Bitte mit dem Familienkonto anmelden. Das ist auf jedem Gerät nur einmal nötig.</p>
      <label class="field"><span>E-Mail</span><input name="email" type="email" autocomplete="username" required></label>
      <label class="field"><span>Passwort</span><input name="pw" type="password" autocomplete="current-password" required></label>
      <p class="error">${esc(msg)}</p>
      <button class="btn primary wide" type="submit">Anmelden</button>
    </form>`;
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    f.querySelector('button').disabled = true;
    try {
      await store.login(f.email.value.trim(), f.pw.value);
      await start();
    } catch (err) {
      renderLogin(/invalid/i.test(err.message) ? 'E-Mail oder Passwort stimmt nicht.' : `Anmeldung fehlgeschlagen: ${err.message}`);
    }
  });
}

function renderNoFamily() {
  app.innerHTML = `
    <div class="login">
      <p class="huge">👪</p>
      <h1>Konto noch nicht eingerichtet</h1>
      <p class="muted">Die Anmeldung hat geklappt, aber dieses Konto (${esc(store.currentEmail())}) ist noch keiner Familie zugeordnet.
        Bitte im Supabase-Dashboard die Datei <code>supabase/familie-anlegen.sql</code> ausführen.</p>
      <button class="btn primary wide" id="retry">Erneut versuchen</button>
      <button class="link" id="out">Abmelden</button>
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

let started = false;
async function start() {
  app.innerHTML = '<div class="loading">Lade Vokabeln …</div>';
  await store.load();
  if (!location.hash && store.data.role === 'parent') location.replace('#/eltern');
  if (!started) {
    started = true;
    window.addEventListener('hashchange', route);
    store.onStatus(updateStatus);
    // Beim Zurückkehren zur App neue Daten vom anderen Gerät holen.
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || inRound() || document.querySelector('.overlay, input:focus, textarea:focus')) return;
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
  try {
    await store.init();
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="loading">Die App konnte nicht geladen werden. Bitte Internetverbindung prüfen und neu öffnen.</div>';
    return;
  }
  const user = await store.currentUser();
  if (!user) return renderLogin();
  await start();
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot();
