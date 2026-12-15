export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const nowIso = () => new Date().toISOString();

export function dayKey(d) {
  d = new Date(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** 'YYYY-MM-DD' → Date (lokal, mittags, damit Zeitzonen nicht verrutschen). */
export function parseDay(key) {
  const [y, m, d] = String(key).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Tage von heute bis key (0 = heute, negativ = vorbei). */
export const daysUntil = key => Math.round((parseDay(key) - parseDay(dayKey(new Date()))) / 864e5);

/** Testtag lesbar: „heute“, „morgen“ oder „Donnerstag, 18.12.“ */
export function fmtTestDay(key, long = true) {
  const n = daysUntil(key);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  const d = parseDay(key);
  return `${(long ? WD_LONG : WD)[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
}
export const weekday = d => WD[new Date(d).getDay()];

export function fmtDay(iso) {
  const d = new Date(iso);
  const today = dayKey(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (dayKey(d) === today) return 'heute';
  if (dayKey(d) === dayKey(y)) return 'gestern';
  return `${WD[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
}

export function fmtTime(iso) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} Sek.`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} Min.`;
  return `${Math.floor(m / 60)} Std. ${m % 60} Min.`;
}

export function isoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

/** Editierabstand; vertauschte Nachbarbuchstaben zählen als ein Fehler. */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/**
 * Einfacher Dialog. fields: [{name, label, value, type}] → Promise<Objekt|null>.
 * Ohne fields: Bestätigungsdialog → Promise<true|null>.
 * onSubmit(values): optional, async; gibt einen Fehlertext zurück, bleibt der Dialog offen.
 * username: optional, unsichtbares Feld, damit Passwort-Manager (iPhone, Android) das Konto zuordnen.
 */
export function dialog({ title, text = '', steps = [], fields = [], ok = 'OK', cancel = 'Abbrechen', danger = false, onSubmit = null, username = null }) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'overlay';
    wrap.innerHTML = `
      <form class="dialog" role="dialog" aria-modal="true">
        <h3>${esc(title)}</h3>
        ${text ? `<p>${esc(text)}</p>` : ''}
        ${steps.length ? `<ol class="steps">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
        ${username ? `<input type="email" name="username" autocomplete="username" value="${esc(username)}" hidden readonly>` : ''}
        ${fields.map(f => `
          <label class="field"><span>${esc(f.label)}</span>
            <input name="${esc(f.name)}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"
              autocomplete="${f.autocomplete || 'off'}" autocapitalize="off" autocorrect="off" spellcheck="false" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''}>
          </label>`).join('')}
        ${fields.some(f => f.type === 'password') ? '<label class="check-line"><input type="checkbox" data-show> Passwörter anzeigen</label>' : ''}
        <p class="error" data-error></p>
        <div class="row end">
          ${cancel ? `<button type="button" class="btn ghost" data-cancel>${esc(cancel)}</button>` : ''}
          <button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(ok)}</button>
        </div>
      </form>`;
    document.body.appendChild(wrap);
    const form = wrap.querySelector('form');
    const close = val => { wrap.remove(); resolve(val); };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!fields.length) return close(true);
      const out = {};
      for (const f of fields) {
        const v = form.elements[f.name].value;
        out[f.name] = f.type === 'password' ? v : v.trim();
      }
      if (onSubmit) {
        const btn = form.querySelector('[type=submit]');
        btn.disabled = true;
        const err = await onSubmit(out);
        btn.disabled = false;
        if (err) { form.querySelector('[data-error]').textContent = err; return; }
      }
      close(out);
    });
    form.querySelector('[data-show]')?.addEventListener('change', e => {
      form.querySelectorAll('input[data-pw], input[type=password]').forEach(i => { i.dataset.pw = '1'; i.type = e.target.checked ? 'text' : 'password'; });
    });
    wrap.querySelector('[data-cancel]')?.addEventListener('click', () => close(null));
    wrap.addEventListener('click', e => { if (e.target === wrap) close(null); });
    const first = form.querySelector('input');
    (first || form.querySelector('[type=submit]')).focus();
  });
}

let voice;
export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  if (!voice) {
    const voices = synth.getVoices();
    voice = voices.find(v => v.lang === 'en-GB') || voices.find(v => v.lang.startsWith('en'));
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  if (voice) u.voice = voice;
  u.rate = 0.9;
  synth.speak(u);
}
