// Lernansicht für das Kind: Bereiche wählen, üben, Ergebnis.
import { data, save, newId } from './store.js';
import { wordStats, isWeak, isKnown, unitProgress, weakWords, streak } from './stats.js';
import { checkAnswer } from './check.js';
import { passwordDialog, logoutDialog } from './account.js';
import { currentEmail, DEMO } from './store.js';
import { $, $$, esc, shuffle, pick, nowIso, speak, fmtDuration, dialog } from './util.js';

const MODES = {
  card: { icon: '🃏', label: 'Karteikarten' },
  mc: { icon: '🔘', label: 'Multiple Choice' },
  type: { icon: '⌨️', label: 'Eintippen' },
  mix: { icon: '🎲', label: 'Mix' },
};
const DIRS = { 'en-de': 'Englisch → Deutsch', 'de-en': 'Deutsch → Englisch', mix: 'Gemischt' };

const prefs = JSON.parse(localStorage.getItem('vok-prefs') || '{}');
const savePrefs = () => localStorage.setItem('vok-prefs', JSON.stringify(prefs));
prefs.dir ||= 'en-de';
prefs.size ||= '20';

let selection = null; // Set von unit-ids bzw. 'weak'
let showAllUnits = false;
let round = null;
let lastRound = null;

const sortedUnits = () => [...data.units].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

// ---------------------------------------------------------------- Startseite

export function renderHome(app) {
  const stats = wordStats();
  const units = sortedUnits();
  const weak = weakWords(stats);
  if (!selection) selection = new Set(units[0] ? [units[0].id] : []);
  for (const id of [...selection]) if (id !== 'weak' && !data.units.some(u => u.id === id)) selection.delete(id);
  if (!weak.length) selection.delete('weak');

  const name = data.settings.child_name;
  const s = streak();
  const visible = showAllUnits ? units : units.slice(0, 6);

  app.innerHTML = `
    <header class="top">
      <div>
        <h1>Hallo${name ? ' ' + esc(name) : ''}! 👋</h1>
        <p class="muted">${s ? `🔥 ${s} ${s === 1 ? 'Tag' : 'Tage'} in Folge geübt` : 'Schön, dass du da bist.'}</p>
      </div>
      ${data.role === 'child' ? '' : '<a class="btn ghost small" href="#/eltern">‹ Elternbereich</a>'}
    </header>
    ${preview() ? '<p class="preview-note">👀 Vorschau mit dem Elternkonto: So sieht es Ihr Kind. Übungsergebnisse werden hier nicht gespeichert.</p>' : ''}

    ${units.length ? `
    <section>
      <h2>Was möchtest du lernen?</h2>
      <p class="muted small">Tippe einen oder mehrere Bereiche an.</p>
      <div class="unit-grid">
        ${weak.length ? `
          <button class="unit-card weak ${selection.has('weak') ? 'sel' : ''}" data-unit="weak">
            <span class="check">✓</span>
            <strong>⭐ Meine Fehlerwörter</strong>
            <span class="muted small">${weak.length} ${weak.length === 1 ? 'Wort' : 'Wörter'} aus allen Wochen</span>
          </button>` : ''}
        ${visible.map(u => {
          const p = unitProgress(u.id, stats);
          const pct = p.total ? Math.round((p.known / p.total) * 100) : 0;
          return `
          <button class="unit-card ${selection.has(u.id) ? 'sel' : ''}" data-unit="${u.id}">
            <span class="check">✓</span>
            <strong>${esc(u.name)}</strong>
            <span class="muted small">${p.total} Wörter · ${p.known} sitzen</span>
            <span class="bar"><span style="width:${pct}%"></span></span>
          </button>`;
        }).join('')}
      </div>
      ${units.length > 6 ? `<button class="link" id="more">${showAllUnits ? 'Weniger anzeigen' : `Ältere Bereiche anzeigen (${units.length - 6})`}</button>` : ''}
    </section>

    <section>
      <h2>Wie möchtest du lernen?</h2>
      <div class="seg" role="radiogroup" aria-label="Richtung">
        ${Object.entries(DIRS).map(([k, v]) => `<button data-dir="${k}" class="${prefs.dir === k ? 'on' : ''}">${v}</button>`).join('')}
      </div>
      <div class="seg small-seg" role="radiogroup" aria-label="Anzahl">
        ${[['10', '10 Wörter'], ['20', '20 Wörter'], ['all', 'Alle']].map(([k, v]) => `<button data-size="${k}" class="${prefs.size === k ? 'on' : ''}">${v}</button>`).join('')}
      </div>
      <div class="mode-grid">
        ${Object.entries(MODES).map(([k, m]) => `
          <button class="mode-btn" data-mode="${k}"><span class="big">${m.icon}</span>${m.label}</button>`).join('')}
      </div>
    </section>` : `
    <section class="empty">
      <p class="big">📚</p>
      <h2>Noch keine Vokabeln da</h2>
      <p class="muted">Sobald neue Vokabeln eingetragen sind, kannst du hier loslegen.</p>
    </section>`}
    ${data.role === 'child' && !DEMO ? `
    <footer class="account-foot">
      <span>${esc(currentEmail())}</span>
      <button class="link" id="pw">Passwort ändern</button>
      <button class="link" id="out">Abmelden</button>
    </footer>` : ''}
  `;
  $('#pw', app)?.addEventListener('click', passwordDialog);
  $('#out', app)?.addEventListener('click', logoutDialog);

  $$('[data-unit]', app).forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.unit;
    selection.has(id) ? selection.delete(id) : selection.add(id);
    b.classList.toggle('sel', selection.has(id));
  }));
  $('#more', app)?.addEventListener('click', () => { showAllUnits = !showAllUnits; renderHome(app); });
  $$('[data-dir]', app).forEach(b => b.addEventListener('click', () => {
    prefs.dir = b.dataset.dir; savePrefs();
    $$('[data-dir]', app).forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('[data-size]', app).forEach(b => b.addEventListener('click', () => {
    prefs.size = b.dataset.size; savePrefs();
    $$('[data-size]', app).forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('[data-mode]', app).forEach(b => b.addEventListener('click', () => {
    if (!selection.size) return dialog({ title: 'Erst einen Bereich wählen', text: 'Tippe oben auf mindestens einen Bereich.', cancel: null });
    startRound({ unitIds: [...selection].filter(x => x !== 'weak'), weak: selection.has('weak') }, b.dataset.mode);
  }));
}

// ---------------------------------------------------------------- Runde

function startRound(sel, mode, wordIds = null) {
  const stats = wordStats();
  let pool;
  if (wordIds) pool = data.words.filter(w => wordIds.includes(w.id));
  else {
    const ids = new Set();
    for (const w of data.words) {
      if (sel.unitIds.includes(w.unit_id) || (sel.weak && isWeak(stats.get(w.id)))) ids.add(w.id);
    }
    pool = data.words.filter(w => ids.has(w.id));
  }
  if (!pool.length) return dialog({ title: 'Keine Wörter', text: 'In diesem Bereich sind noch keine Vokabeln.', cancel: null });

  const size = prefs.size === 'all' || wordIds ? Infinity : Number(prefs.size);
  if (pool.length > size) {
    const prio = w => {
      const s = stats.get(w.id);
      return isWeak(s) ? 0 : !s ? 1 : !isKnown(s) ? 2 : 3;
    };
    pool = pool.map(w => ({ w, k: prio(w) + Math.random() })).sort((a, b) => a.k - b.k).slice(0, size).map(x => x.w);
  }

  const canMc = data.words.length >= 2;
  const items = shuffle(pool).map(word => {
    let m = mode === 'mix' ? pick(['card', 'mc', 'type']) : mode;
    if (m === 'mc' && !canMc) m = 'card';
    return { word, mode: m, dir: prefs.dir === 'mix' ? pick(['en-de', 'de-en']) : prefs.dir };
  });

  const unitNames = wordIds ? 'Fehler wiederholen'
    : [sel.weak ? 'Fehlerwörter' : null, ...sel.unitIds.map(id => data.units.find(u => u.id === id)?.name)].filter(Boolean).join(', ');

  round = {
    id: newId(), mode, dir: prefs.dir, unitNames, queue: items, total: items.length,
    done: 0, correct: 0, wrong: 0, missed: new Map(), startedAt: nowIso(), saved: false, sel,
  };
  if (location.hash === '#/lernen') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/lernen';
}

// Mit dem Elternkonto ist die Lernansicht nur eine Vorschau: nichts speichern.
const preview = () => data.role === 'parent';

function saveSession(finished = false) {
  if (preview()) return;
  save('sessions', {
    id: round.id, unit_names: round.unitNames, mode: round.mode, direction: round.dir,
    started_at: round.startedAt, ended_at: nowIso(), total: round.total,
    correct: round.correct, wrong: round.wrong, finished,
  });
}

function record(item, correct, answer = null) {
  saveSession();
  if (!preview()) save('attempts', {
    id: newId(), session_id: round.id, word_id: item.word.id, unit_id: item.word.unit_id,
    mode: item.mode, direction: item.dir, correct, answer: answer ? answer.slice(0, 200) : null,
  });
  if (correct) { round.correct++; round.done++; }
  else {
    round.wrong++;
    round.missed.set(item.word.id, item.word);
    // Falsches Wort kommt in dieser Runde noch einmal dran.
    round.queue.splice(Math.min(3, round.queue.length), 0, { ...item, retry: true });
  }
  const sc = document.querySelector('.score');
  if (sc) sc.innerHTML = `<span class="ok">✓ ${round.correct}</span><span class="no">✗ ${round.wrong}</span>`;
}

export function renderLearn(app) {
  if (!round) { location.hash = '#/'; return; }
  const item = round.queue[0];
  if (!item) return finish(app);

  const pct = Math.round((round.done / round.total) * 100);
  const fromEn = item.dir === 'en-de';
  const prompt = fromEn ? item.word.en : item.word.de;
  const solution = fromEn ? item.word.de : item.word.en;
  const ask = fromEn ? 'Was heißt das auf Deutsch?' : 'Was heißt das auf Englisch?';

  app.innerHTML = `
    <div class="learn">
      <div class="learn-top">
        <button class="icon-btn" id="quit" aria-label="Beenden">✕</button>
        <div class="progress" aria-label="Fortschritt"><span style="width:${pct}%"></span></div>
        <span class="counter">${round.done} / ${round.total}</span>
      </div>
      <div class="score"><span class="ok">✓ ${round.correct}</span><span class="no">✗ ${round.wrong}</span></div>
      <div class="stage">
        ${item.retry ? '<div class="pill">Nochmal versuchen 💪</div>' : ''}
        <div class="prompt-card">
          <span class="lang">${fromEn ? '🇬🇧 Englisch' : '🇩🇪 Deutsch'}</span>
          <div class="prompt">${esc(prompt)}</div>
          ${fromEn ? `<button class="speak" data-say="${esc(prompt)}" aria-label="Vorlesen">🔊</button>` : ''}
          <p class="muted ask">${ask}</p>
        </div>
        <div id="area"></div>
      </div>
    </div>`;

  $('#quit', app).addEventListener('click', async () => {
    if (round.done + round.wrong === 0 || await dialog({ title: 'Runde beenden?', text: 'Was du schon geübt hast, ist gespeichert.', ok: 'Beenden', cancel: 'Weiterlernen' })) {
      if (round.correct + round.wrong) saveSession(false);
      round = null;
      location.hash = '#/';
    }
  });
  $$('[data-say]', app).forEach(b => b.addEventListener('click', () => speak(b.dataset.say)));

  const area = $('#area', app);
  const next = () => { if (!round || round.queue[0] !== item) return; round.queue.shift(); renderLearn(app); };
  const solutionHtml = `${esc(solution)}${!fromEn ? ` <button class="speak inline" data-say="${esc(solution)}" aria-label="Vorlesen">🔊</button>` : ''}`;
  const bindSay = root => $$('[data-say]', root).forEach(b => b.addEventListener('click', () => speak(b.dataset.say)));

  if (item.mode === 'card') {
    area.innerHTML = `<button class="btn primary wide" id="flip">Umdrehen</button>`;
    $('#flip', area).addEventListener('click', () => {
      area.innerHTML = `
        <div class="answer-card">${solutionHtml}</div>
        <p class="muted center">Hast du es gewusst?</p>
        <div class="row two">
          <button class="btn no" id="no">✗ Noch nicht</button>
          <button class="btn yes" id="yes">✓ Gewusst</button>
        </div>`;
      bindSay(area);
      $('#yes', area).addEventListener('click', () => { record(item, true); next(); });
      $('#no', area).addEventListener('click', () => { record(item, false); next(); });
    });
    $('#flip', area).focus();
  }

  if (item.mode === 'mc') {
    const key = fromEn ? 'de' : 'en';
    const others = shuffle(data.words.filter(w => w.id !== item.word.id && w[key].trim().toLowerCase() !== solution.trim().toLowerCase()));
    const same = others.filter(w => w.unit_id === item.word.unit_id);
    const distract = [...new Map([...same, ...others].map(w => [w[key].toLowerCase(), w[key]])).values()].slice(0, 3);
    const options = shuffle([solution, ...distract]);
    area.innerHTML = `<div class="choices">${options.map((o, i) => `<button class="choice" data-i="${i}">${esc(o)}</button>`).join('')}</div><div id="fb"></div>`;
    $$('.choice', area).forEach(b => b.addEventListener('click', () => {
      const chosen = options[b.dataset.i];
      const ok = chosen === solution;
      $$('.choice', area).forEach(x => {
        x.disabled = true;
        if (options[x.dataset.i] === solution) x.classList.add('right');
      });
      if (!ok) b.classList.add('wrong');
      record(item, ok, chosen);
      if (ok) { feedback($('#fb', area), true, ''); setTimeout(next, 900); }
      else { feedback($('#fb', area), false, `Richtig ist: <strong>${solutionHtml}</strong>`, next); bindSay(area); }
    }));
  }

  if (item.mode === 'type') {
    area.innerHTML = `
      <form id="tf" class="type-form" autocomplete="off">
        <input id="ans" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Deine Antwort …" enterkeyhint="done">
        <div class="row two">
          <button type="button" class="btn ghost" id="dunno">Weiß ich nicht</button>
          <button type="submit" class="btn primary">Prüfen</button>
        </div>
      </form>
      <div id="fb"></div>`;
    const input = $('#ans', area);
    input.focus();
    const done = (ok, answer, almost) => {
      record(item, ok, answer);
      $('#tf', area).remove();
      const fb = $('#fb', area);
      if (ok && !almost) { feedback(fb, true, ''); setTimeout(next, 900); }
      else if (ok) { feedback(fb, true, `Fast perfekt! Richtig geschrieben: <strong>${solutionHtml}</strong>`, next); bindSay(area); }
      else {
        feedback(fb, false, `${answer ? `Deine Antwort: <s>${esc(answer)}</s><br>` : ''}Richtig ist: <strong>${solutionHtml}</strong>`, next);
        bindSay(area);
      }
    };
    $('#tf', area).addEventListener('submit', e => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return input.focus();
      const r = checkAnswer(v, solution, data.settings.typo_tolerance !== false);
      done(r.ok, v, r.almost);
    });
    $('#dunno', area).addEventListener('click', () => done(false, ''));
  }
}

function feedback(el, ok, html, onNext) {
  el.innerHTML = `
    <div class="feedback ${ok ? 'good' : 'bad'}">
      <div class="fb-title">${ok ? pick(['Richtig! 🎉', 'Super! ⭐', 'Klasse! 👍', 'Genau! ✅']) : 'Leider falsch'}</div>
      ${html ? `<div>${html}</div>` : ''}
      ${onNext ? '<button class="btn primary wide" id="next">Weiter</button>' : ''}
    </div>`;
  const btn = el.querySelector('#next');
  if (btn) {
    btn.addEventListener('click', onNext);
    btn.focus();
  }
}

function finish(app) {
  saveSession(true);
  lastRound = round;
  round = null;
  const r = lastRound;
  const missed = [...r.missed.values()];
  const firstTry = r.total - missed.length;
  const pct = r.total ? Math.round((firstTry / r.total) * 100) : 0;
  const msg = pct === 100 ? 'Perfekt! Alles beim ersten Mal richtig! 🏆' : pct >= 80 ? 'Sehr gut gemacht! 🎉' : pct >= 50 ? 'Gut geübt – weiter so! 💪' : 'Dranbleiben, das wird! 🌱';

  app.innerHTML = `
    <div class="summary">
      <p class="huge">${pct === 100 ? '🏆' : pct >= 80 ? '🎉' : '💪'}</p>
      <h1>Geschafft!</h1>
      <p class="lead">${msg}</p>
      <div class="tiles">
        <div class="tile"><strong>${firstTry} / ${r.total}</strong><span>beim ersten Mal richtig</span></div>
        <div class="tile"><strong>${r.wrong}</strong><span>${r.wrong === 1 ? 'Fehler' : 'Fehler'}</span></div>
        <div class="tile"><strong>${fmtDuration(Date.now() - new Date(r.startedAt))}</strong><span>geübt</span></div>
      </div>
      ${missed.length ? `
        <h2>Diese Wörter üben wir nochmal:</h2>
        <ul class="word-list">${missed.map(w => `<li><span>${esc(w.en)}</span><span>${esc(w.de)}</span></li>`).join('')}</ul>` : ''}
      <div class="row center wrap">
        ${missed.length ? '<button class="btn primary" id="again">Fehler nochmal üben</button>' : ''}
        <button class="btn ${missed.length ? 'ghost' : 'primary'}" id="home">Zur Übersicht</button>
      </div>
    </div>`;
  $('#home', app).addEventListener('click', () => { location.hash = '#/'; });
  $('#again', app)?.addEventListener('click', () => startRound(r.sel, r.mode, missed.map(w => w.id)));
}

export const inRound = () => !!round;
