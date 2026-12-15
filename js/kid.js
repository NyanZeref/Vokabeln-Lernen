// Lernansicht für das Kind: Bereiche wählen, üben, Ergebnis.
import { data, save, newId, currentEmail, DEMO } from './store.js';
import { wordStats, isWeak, isKnown, isDue, dueWords, unitProgress, weakWords, streak, todayCount, upcomingTest, DAILY_GOAL } from './stats.js';
import { startGame, scrambleOk } from './games.js';
import { checkAnswer } from './check.js';
import { passwordDialog, logoutDialog } from './account.js';
import { installButton, bindInstall } from './install.js';
import { icon } from './icons.js';
import { tone, vibrate, confetti, soundOn, setSound } from './fx.js';
import { $, $$, esc, shuffle, pick, nowIso, speak, fmtDuration, dialog, fmtTestDay, dayKey } from './util.js';

const MODES = {
  card: { icon: 'cards', label: 'Karteikarten', sub: 'Umdrehen und selbst prüfen' },
  mc: { icon: 'choice', label: 'Auswählen', sub: 'Vier Antworten zur Wahl' },
  type: { icon: 'keyboard', label: 'Schreiben', sub: 'Das Wort selbst eintippen' },
  mix: { icon: 'shuffle', label: 'Mix', sub: 'Alles bunt gemischt' },
};
const GAMES = {
  memory: { icon: 'grid', label: 'Memory', sub: 'Paare finden' },
  scramble: { icon: 'letters', label: 'Buchstabensalat', sub: 'Wörter zusammensetzen' },
};
const DIRS = { 'en-de': 'Englisch → Deutsch', 'de-en': 'Deutsch → Englisch', mix: 'Gemischt' };
const UNIT_COLORS = ['#5b4cf5', '#0ea5a4', '#f59e0b', '#ec4899', '#3b82f6', '#22a35a', '#f97316', '#8b5cf6'];

const prefs = JSON.parse(localStorage.getItem('vok-prefs') || '{}');
const savePrefs = () => {
  const cur = JSON.parse(localStorage.getItem('vok-prefs') || '{}');
  localStorage.setItem('vok-prefs', JSON.stringify({ ...cur, dir: prefs.dir, size: prefs.size }));
};
prefs.dir ||= 'en-de';
prefs.size ||= '20';

let selection = null; // Set von unit-ids bzw. 'weak' / 'due'
let showAllUnits = false;
let round = null;

const sortedUnits = () => [...data.units].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
// Mit dem Elternkonto ist die Lernansicht nur eine Vorschau: nichts speichern.
const preview = () => data.role === 'parent';

function ring(value, max, size = 64) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, p = Math.min(1, max ? value / max : 0);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/>
  </svg>`;
}

// ---------------------------------------------------------------- Startseite

export function renderHome(app) {
  const stats = wordStats();
  const units = sortedUnits();
  const weak = weakWords(stats);
  const due = dueWords(stats);
  const test = upcomingTest();
  const testSoon = test && test.days <= 7 ? test : null;
  // Vorauswahl: Bereich des nächsten Tests, sonst die fälligen Wörter, sonst der neueste Bereich.
  if (!selection) {
    selection = new Set(testSoon ? testSoon.units.map(u => u.id) : due.length ? ['due'] : units[0] ? [units[0].id] : []);
  }
  for (const id of [...selection]) if (id !== 'weak' && id !== 'due' && !data.units.some(u => u.id === id)) selection.delete(id);
  if (!weak.length) selection.delete('weak');
  if (!due.length) selection.delete('due');
  const testProg = testSoon ? testSoon.units.reduce((a, u) => { const p = unitProgress(u.id, stats); return { known: a.known + p.known, total: a.total + p.total }; }, { known: 0, total: 0 }) : null;
  const today0 = dayKey(new Date());

  const name = data.settings.child_name;
  const s = streak();
  const today = todayCount();
  const known = data.words.filter(w => isKnown(stats.get(w.id))).length;
  const visible = showAllUnits ? units : units.slice(0, 6);
  const goalDone = today >= DAILY_GOAL;

  app.innerHTML = `
    <header class="hero">
      <div class="hero-bar">
        <span class="brand"><img src="icons/icon.svg" alt=""> Vokabeln</span>
        ${data.role === 'child' ? '' : `<a class="chip-btn" href="#/eltern">${icon('parent')} Elternbereich</a>`}
      </div>
      <h1>Hallo${name ? ' ' + esc(name) : ''}!</h1>
      <p class="hero-sub">${goalDone ? 'Tagesziel geschafft – super gemacht!' : today ? 'Weiter so, du bist auf einem guten Weg.' : 'Bereit für ein paar Vokabeln?'}</p>
      <div class="hero-stats">
        <div class="stat goal ${goalDone ? 'done' : ''}">
          <div class="ring-wrap">${ring(today, DAILY_GOAL)}<span>${goalDone ? icon('check') : Math.min(today, DAILY_GOAL)}</span></div>
          <div><strong>Tagesziel</strong><small>${Math.min(today, DAILY_GOAL)} von ${DAILY_GOAL} Antworten</small></div>
        </div>
        <div class="stat"><span class="stat-ico flame">${icon('flame')}</span><div><strong>${s}</strong><small>${s === 1 ? 'Tag' : 'Tage'} in Folge</small></div></div>
        <div class="stat"><span class="stat-ico star">${icon('star')}</span><div><strong>${known}</strong><small>Wörter sitzen</small></div></div>
      </div>
    </header>
    ${testSoon ? `
    <section class="test-banner ${testSoon.days === 0 ? 'today' : ''}">
      <span class="tb-ico">${icon('calendar')}</span>
      <div class="tb-body">
        <strong>${testSoon.days === 0 ? 'Heute ist Vokabeltest – viel Erfolg!' : testSoon.days === 1 ? 'Morgen ist Vokabeltest!' : `Vokabeltest in ${testSoon.days} Tagen`}</strong>
        <small>${testSoon.days > 1 ? fmtTestDay(testSoon.date) + ' · ' : ''}${esc(testSoon.units.map(u => u.name).join(', '))} · ${testProg.known} von ${testProg.total} Wörtern sitzen</small>
        <span class="bar"><span style="width:${testProg.total ? Math.round((testProg.known / testProg.total) * 100) : 0}%"></span></span>
      </div>
      <button class="btn primary" id="testGo">Üben</button>
    </section>` : ''}
    ${preview() ? `<p class="note">${icon('info')} Vorschau mit dem Elternkonto: So sieht es Ihr Kind. Übungsergebnisse werden hier nicht gespeichert.</p>` : ''}

    ${units.length ? `
    <section>
      <div class="sec-head"><h2>Was möchtest du lernen?</h2><span class="muted small">Tippe einen oder mehrere an</span></div>
      <div class="unit-grid">
        ${due.length ? `
          <button class="unit-card due ${selection.has('due') ? 'sel' : ''}" data-unit="due" style="--c:#0284c7">
            <span class="u-ico">${icon('refresh')}</span>
            <span class="u-body"><strong>Heute wiederholen</strong>
            <small>${due.length} ${due.length === 1 ? 'Wort ist' : 'Wörter sind'} wieder dran</small></span>
            <span class="check">${icon('check')}</span>
          </button>` : ''}
        ${weak.length ? `
          <button class="unit-card weak ${selection.has('weak') ? 'sel' : ''}" data-unit="weak" style="--c:#e0566b">
            <span class="u-ico">${icon('target')}</span>
            <span class="u-body"><strong>Meine Fehlerwörter</strong>
            <small>${weak.length} ${weak.length === 1 ? 'Wort' : 'Wörter'} zum Wiederholen</small></span>
            <span class="check">${icon('check')}</span>
          </button>` : ''}
        ${visible.map((u, i) => {
          const p = unitProgress(u.id, stats);
          const pct = p.total ? Math.round((p.known / p.total) * 100) : 0;
          return `
          <button class="unit-card ${selection.has(u.id) ? 'sel' : ''}" data-unit="${u.id}" style="--c:${UNIT_COLORS[(units.length - 1 - units.indexOf(u)) % UNIT_COLORS.length]}">
            <span class="u-ico">${icon('book')}</span>
            <span class="u-body"><strong>${esc(u.name)}</strong>
            <small>${p.total} Wörter · ${pct === 100 ? 'alles sitzt!' : `${p.known} sitzen`}${u.test_date && u.test_date >= today0 ? ` · <b class="test-chip">Test ${fmtTestDay(u.test_date, false)}</b>` : ''}</small>
            <span class="bar"><span style="width:${pct}%"></span></span></span>
            <span class="check">${icon('check')}</span>
          </button>`;
        }).join('')}
      </div>
      ${units.length > 6 ? `<button class="link" id="more">${showAllUnits ? 'Weniger anzeigen' : `Ältere Bereiche anzeigen (${units.length - 6})`}</button>` : ''}
    </section>

    <section>
      <div class="sec-head" id="modes"><h2>Wie möchtest du lernen?</h2></div>
      <div class="options">
        <div class="seg" role="radiogroup" aria-label="Richtung">
          ${Object.entries(DIRS).map(([k, v]) => `<button data-dir="${k}" class="${prefs.dir === k ? 'on' : ''}" role="radio" aria-checked="${prefs.dir === k}">${v}</button>`).join('')}
        </div>
        <div class="seg seg-size" role="radiogroup" aria-label="Anzahl">
          ${[['10', '10'], ['20', '20'], ['all', 'Alle']].map(([k, v]) => `<button data-size="${k}" class="${prefs.size === k ? 'on' : ''}" role="radio" aria-checked="${prefs.size === k}">${v}</button>`).join('')}
          <span class="seg-label">Wörter</span>
        </div>
      </div>
      <div class="mode-grid">
        ${Object.entries(MODES).map(([k, m]) => `
          <button class="mode-btn m-${k}" data-mode="${k}">
            <span class="m-ico">${icon(m.icon)}</span>
            <span class="m-txt"><strong>${m.label}</strong><small>${m.sub}</small></span>
            <span class="m-go">${icon('arrow')}</span>
          </button>`).join('')}
      </div>
    </section>

    <section>
      <div class="sec-head"><h2>Spielen</h2><span class="muted small">mit den gewählten Wörtern</span></div>
      <div class="game-grid">
        ${Object.entries(GAMES).map(([k, m]) => `
          <button class="mode-btn g-${k}" data-game="${k}">
            <span class="m-ico">${icon(m.icon)}</span>
            <span class="m-txt"><strong>${m.label}</strong><small>${m.sub}</small></span>
            <span class="m-go">${icon('arrow')}</span>
          </button>`).join('')}
      </div>
    </section>` : `
    <section class="empty">
      <span class="empty-ico">${icon('book')}</span>
      <h2>Noch keine Vokabeln da</h2>
      <p class="muted">Sobald neue Vokabeln eingetragen sind, kannst du hier loslegen.</p>
    </section>`}

    <footer class="foot">
      ${data.role === 'child' && !DEMO ? `<span>${esc(currentEmail())}</span>
      <button class="link" id="pw">Passwort ändern</button>
      <button class="link" id="out">Abmelden</button>` : ''}
      ${installButton()}
      <a class="link" href="#/datenschutz">Datenschutz</a>
    </footer>
  `;

  bindInstall(app);
  $('#pw', app)?.addEventListener('click', passwordDialog);
  $('#out', app)?.addEventListener('click', logoutDialog);
  $$('[data-unit]', app).forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.unit;
    selection.has(id) ? selection.delete(id) : selection.add(id);
    b.classList.toggle('sel', selection.has(id));
    tone('tap');
  }));
  $('#more', app)?.addEventListener('click', () => { showAllUnits = !showAllUnits; renderHome(app); });
  const segs = (attr, key) => $$(`[data-${attr}]`, app).forEach(b => b.addEventListener('click', () => {
    prefs[key] = b.dataset[attr]; savePrefs();
    $$(`[data-${attr}]`, app).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
  }));
  segs('dir', 'dir');
  segs('size', 'size');
  const currentSel = () => ({ unitIds: [...selection].filter(x => x !== 'weak' && x !== 'due'), weak: selection.has('weak'), due: selection.has('due') });
  const needSel = () => { if (selection.size) return false; dialog({ title: 'Erst einen Bereich wählen', text: 'Tippe oben auf mindestens einen Bereich.', cancel: null }); return true; };
  $$('[data-mode]', app).forEach(b => b.addEventListener('click', () => {
    if (needSel()) return;
    startRound(currentSel(), b.dataset.mode);
  }));
  $$('[data-game]', app).forEach(b => b.addEventListener('click', () => {
    if (needSel()) return;
    const kind = b.dataset.game;
    const sel = currentSel();
    const words = selectPool(sel, kind === 'memory' ? 6 : 10, kind === 'scramble' ? scrambleOk : null);
    if (!words) return;
    startGame(kind, words, { unitNames: selName(sel), preview: preview() });
  }));
  $('#testGo', app)?.addEventListener('click', () => {
    selection = new Set(testSoon.units.map(u => u.id));
    renderHome(app);
    $('#modes', app)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// ---------------------------------------------------------------- Runde

const selName = sel => [sel.due ? 'Wiederholung' : null, sel.weak ? 'Fehlerwörter' : null, ...sel.unitIds.map(id => data.units.find(u => u.id === id)?.name)].filter(Boolean).join(', ');

/** Wörter für eine Runde oder ein Spiel: Fehler zuerst, dann fällige, neue, unsichere, sichere. */
function selectPool(sel, size, filter = null) {
  const stats = wordStats();
  let pool = data.words.filter(w => (sel.unitIds.includes(w.unit_id) || (sel.weak && isWeak(stats.get(w.id))) || (sel.due && isDue(stats.get(w.id)))) && (!filter || filter(w)));
  if (!pool.length) { dialog({ title: 'Keine Wörter', text: 'In der Auswahl sind noch keine passenden Vokabeln.', cancel: null }); return null; }
  if (pool.length > size) {
    const prio = w => {
      const s = stats.get(w.id);
      return isWeak(s) ? 0 : isDue(s) ? 1 : !s ? 2 : !isKnown(s) ? 3 : 4;
    };
    pool = pool.map(w => ({ w, k: prio(w) + Math.random() })).sort((a, b) => a.k - b.k).slice(0, size).map(x => x.w);
  }
  return pool;
}

function startRound(sel, mode, wordIds = null) {
  let pool;
  if (wordIds) pool = data.words.filter(w => wordIds.includes(w.id));
  else pool = selectPool(sel, prefs.size === 'all' ? Infinity : Number(prefs.size));
  if (!pool || !pool.length) return;

  const canMc = data.words.length >= 2;
  const items = shuffle(pool).map(word => {
    let m = mode === 'mix' ? pick(['card', 'mc', 'type']) : mode;
    if (m === 'mc' && !canMc) m = 'card';
    return { word, mode: m, dir: prefs.dir === 'mix' ? pick(['en-de', 'de-en']) : prefs.dir };
  });

  const unitNames = wordIds ? 'Fehler wiederholen' : selName(sel);

  round = {
    id: newId(), mode, dir: prefs.dir, unitNames, queue: items, total: items.length,
    done: 0, correct: 0, wrong: 0, combo: 0, bestCombo: 0, missed: new Map(), startedAt: nowIso(), sel,
  };
  if (location.hash === '#/lernen') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/lernen';
}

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
  if (correct) {
    round.correct++; round.done++; round.combo++;
    round.bestCombo = Math.max(round.bestCombo, round.combo);
    tone('good');
  } else {
    round.wrong++; round.combo = 0;
    round.missed.set(item.word.id, item.word);
    // Falsches Wort kommt in dieser Runde noch einmal dran.
    round.queue.splice(Math.min(3, round.queue.length), 0, { ...item, retry: true });
    tone('bad'); vibrate(60);
  }
  updateTop();
}

function updateTop() {
  const bar = document.querySelector('.progress > span');
  if (bar) bar.style.width = `${Math.round((round.done / round.total) * 100)}%`;
  const cnt = document.querySelector('.counter');
  if (cnt) cnt.textContent = `${round.done} / ${round.total}`;
  const combo = document.querySelector('.combo');
  if (combo) {
    combo.classList.toggle('show', round.combo >= 3);
    combo.innerHTML = `${icon('flame')} ${round.combo} richtig in Folge`;
  }
}

export function renderLearn(app) {
  if (!round) { location.replace('#/'); return; }
  const item = round.queue[0];
  if (!item) return finish(app);

  const fromEn = item.dir === 'en-de';
  const prompt = fromEn ? item.word.en : item.word.de;
  const solution = fromEn ? item.word.de : item.word.en;
  const lang = l => `<span class="lang lang-${l}">${l === 'en' ? 'Englisch' : 'Deutsch'}</span>`;
  const sayBtn = text => `<button class="speak" data-say="${esc(text)}" aria-label="Vorlesen">${icon('speaker')}</button>`;

  app.innerHTML = `
    <div class="learn">
      <div class="learn-top">
        <button class="icon-btn" id="quit" aria-label="Runde beenden">${icon('x')}</button>
        <div class="progress" aria-hidden="true"><span style="width:${Math.round((round.done / round.total) * 100)}%"></span></div>
        <span class="counter">${round.done} / ${round.total}</span>
        <button class="icon-btn" id="snd" aria-label="Töne an/aus">${icon(soundOn() ? 'speaker' : 'mute')}</button>
      </div>
      <div class="combo ${round.combo >= 3 ? 'show' : ''}">${icon('flame')} ${round.combo} richtig in Folge</div>
      <div class="stage" id="stage">
        ${item.retry ? `<div class="pill">${icon('refresh')} Nochmal versuchen</div>` : ''}
        ${item.mode === 'card' ? `
          <div class="flip" id="flip" role="button" tabindex="0" aria-label="Karte umdrehen">
            <div class="flip-inner">
              <div class="face front">${lang(fromEn ? 'en' : 'de')}<div class="prompt">${esc(prompt)}</div>${fromEn ? sayBtn(prompt) : ''}<p class="hint">${icon('refresh')} Tippen zum Umdrehen</p></div>
              <div class="face back">${lang(fromEn ? 'de' : 'en')}<div class="prompt">${esc(solution)}</div>${fromEn ? '' : sayBtn(solution)}<p class="hint">Hast du es gewusst?</p></div>
            </div>
          </div>` : `
          <div class="prompt-card">
            ${lang(fromEn ? 'en' : 'de')}
            <div class="prompt">${esc(prompt)}</div>
            ${fromEn ? sayBtn(prompt) : ''}
            <p class="ask">${fromEn ? 'Was heißt das auf Deutsch?' : 'Was heißt das auf Englisch?'}</p>
          </div>`}
        <div id="area"></div>
      </div>
      <div class="sheet" id="sheet" aria-live="polite"></div>
    </div>`;

  $('#quit', app).addEventListener('click', async () => {
    if (round.correct + round.wrong === 0 || await dialog({ title: 'Runde beenden?', text: 'Was du schon geübt hast, ist gespeichert.', ok: 'Beenden', cancel: 'Weiterlernen' })) {
      if (round.correct + round.wrong) saveSession(false);
      round = null;
      location.replace('#/');
    }
  });
  $('#snd', app).addEventListener('click', e => {
    setSound(!soundOn());
    e.currentTarget.innerHTML = icon(soundOn() ? 'speaker' : 'mute');
  });
  const bindSay = root => $$('[data-say]', root).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); speak(b.dataset.say); }));
  bindSay(app);

  const area = $('#area', app);
  const next = () => { if (!round || round.queue[0] !== item) return; round.queue.shift(); renderLearn(app); };
  const solutionHtml = `${esc(solution)}${!fromEn ? ` <button class="speak inline" data-say="${esc(solution)}" aria-label="Vorlesen">${icon('speaker')}</button>` : ''}`;
  const sheet = (ok, html, auto) => {
    const el = $('#sheet', app);
    el.className = `sheet show ${ok ? 'good' : 'bad'}`;
    el.innerHTML = `
      <div class="sheet-in">
        <div class="sheet-title"><span class="sheet-ico">${icon(ok ? 'check' : 'x')}</span>${ok ? pick(['Richtig!', 'Super!', 'Klasse!', 'Genau!', 'Stark!']) : 'Nicht ganz'}</div>
        ${html ? `<div class="sheet-body">${html}</div>` : ''}
        <button class="btn ${ok ? 'yes' : 'no'} wide" id="next">Weiter</button>
      </div>`;
    bindSay(el);
    $('#next', el).addEventListener('click', next);
    $('#next', el).focus({ preventScroll: true });
    if (auto) setTimeout(next, 1000);
  };

  if (item.mode === 'card') {
    const flip = $('#flip', app);
    const turn = () => {
      if (flip.classList.contains('turned')) return;
      flip.classList.add('turned');
      area.innerHTML = `
        <div class="row two">
          <button class="btn no big" id="no">${icon('x')} Noch nicht</button>
          <button class="btn yes big" id="yes">${icon('check')} Gewusst</button>
        </div>`;
      $('#yes', area).addEventListener('click', () => { record(item, true); next(); });
      $('#no', area).addEventListener('click', () => { record(item, false); next(); });
    };
    flip.addEventListener('click', turn);
    flip.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); turn(); } });
    flip.focus({ preventScroll: true });
  }

  if (item.mode === 'mc') {
    const key = fromEn ? 'de' : 'en';
    const others = shuffle(data.words.filter(w => w.id !== item.word.id && w[key].trim().toLowerCase() !== solution.trim().toLowerCase()));
    const same = others.filter(w => w.unit_id === item.word.unit_id);
    const distract = [...new Map([...same, ...others].map(w => [w[key].toLowerCase(), w[key]])).values()].slice(0, 3);
    const options = shuffle([solution, ...distract]);
    area.innerHTML = `<div class="choices">${options.map((o, i) => `<button class="choice" data-i="${i}"><span class="letter">${'ABCD'[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
    $$('.choice', area).forEach(b => b.addEventListener('click', () => {
      const chosen = options[b.dataset.i];
      const ok = chosen === solution;
      $$('.choice', area).forEach(x => {
        x.disabled = true;
        if (options[x.dataset.i] === solution) x.classList.add('right');
      });
      if (!ok) b.classList.add('wrong');
      record(item, ok, chosen);
      ok ? sheet(true, '', true) : sheet(false, `Richtig ist: <strong>${solutionHtml}</strong>`);
    }));
  }

  if (item.mode === 'type') {
    area.innerHTML = `
      <form id="tf" class="type-form" autocomplete="off">
        <input id="ans" type="text" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Deine Antwort …" enterkeyhint="done" aria-label="Deine Antwort">
        <div class="row two">
          <button type="button" class="btn ghost" id="dunno">Weiß ich nicht</button>
          <button type="submit" class="btn primary">Prüfen</button>
        </div>
      </form>`;
    const input = $('#ans', area);
    input.focus({ preventScroll: true });
    const done = (ok, answer, almost) => {
      record(item, ok, answer);
      input.disabled = true;
      $$('#tf button', area).forEach(b => { b.disabled = true; });
      input.classList.add(ok ? 'ok' : 'bad');
      if (ok && !almost) sheet(true, '', true);
      else if (ok) sheet(true, `Fast perfekt! Richtig geschrieben: <strong>${solutionHtml}</strong>`);
      else sheet(false, `${answer ? `Deine Antwort: <s>${esc(answer)}</s><br>` : ''}Richtig ist: <strong>${solutionHtml}</strong>`);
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

function finish(app) {
  saveSession(true);
  const r = round;
  round = null;
  const missed = [...r.missed.values()];
  const firstTry = r.total - missed.length;
  const pct = r.total ? Math.round((firstTry / r.total) * 100) : 0;
  const stars = pct >= 90 ? 3 : pct >= 60 ? 2 : 1;
  const msg = pct === 100 ? 'Perfekt – alles beim ersten Mal richtig!' : pct >= 80 ? 'Sehr gut gemacht!' : pct >= 50 ? 'Gut geübt – weiter so!' : 'Dranbleiben, das wird!';

  app.innerHTML = `
    <div class="summary">
      <div class="stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 0.18}s">${icon('star')}</span>`).join('')}</div>
      <h1>Geschafft!</h1>
      <p class="lead">${msg}</p>
      <div class="tiles">
        <div class="tile"><strong>${firstTry}/${r.total}</strong><span>auf Anhieb richtig</span></div>
        <div class="tile"><strong>${r.bestCombo}</strong><span>beste Serie</span></div>
        <div class="tile"><strong>${fmtDuration(Date.now() - new Date(r.startedAt))}</strong><span>geübt</span></div>
      </div>
      ${missed.length ? `
        <h2>Diese Wörter üben wir nochmal</h2>
        <ul class="word-list">${missed.map(w => `<li><span>${esc(w.en)}</span><span>${esc(w.de)}</span></li>`).join('')}</ul>` : ''}
      <div class="actions">
        ${missed.length ? `<button class="btn primary big" id="again">${icon('refresh')} Fehler nochmal üben</button>` : ''}
        <button class="btn ${missed.length ? 'ghost' : 'primary'} big" id="home">Zur Übersicht</button>
      </div>
    </div>`;
  tone('done');
  if (pct >= 60) setTimeout(confetti, 250);
  $('#home', app).addEventListener('click', () => location.replace('#/'));
  $('#again', app)?.addEventListener('click', () => startRound(r.sel, r.mode, missed.map(w => w.id)));
}

export const inRound = () => !!round;
