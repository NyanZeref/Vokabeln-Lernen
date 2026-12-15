// Spiele mit den Vokabeln: Memory und Buchstabensalat.
import { data, save, newId } from './store.js';
import { icon } from './icons.js';
import { tone, vibrate, confetti, soundOn, setSound } from './fx.js';
import { $, $$, esc, shuffle, nowIso, speak, fmtDuration, dialog } from './util.js';

const TITLES = { memory: 'Memory', scramble: 'Buchstabensalat' };
let game = null;

export const inGame = () => !!game && !game.over;

/** Englisches Wort für den Buchstabensalat: ohne Klammerzusätze, nur die erste Variante. */
export function scrambleTarget(en) {
  return String(en || '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/[,;/]|\s+or\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}
const letters = t => [...t.replace(/ /g, '')];
export const scrambleOk = w => { const n = letters(scrambleTarget(w.en)).length; return n >= 2 && n <= 18; };

/** words: bereits ausgewählte Vokabeln; meta: {unitNames, preview} */
export function startGame(kind, words, meta) {
  const pool = kind === 'scramble' ? words.filter(scrambleOk) : words;
  if (pool.length < 2) {
    return dialog({ title: 'Zu wenige Wörter', text: kind === 'memory' ? 'Für Memory braucht es mindestens 2 Vokabeln.' : 'Für den Buchstabensalat braucht es mindestens 2 passende Wörter.', cancel: null });
  }
  game = {
    kind, id: newId(), words: pool, unitNames: meta.unitNames, preview: meta.preview,
    startedAt: nowIso(), over: false, correct: 0, wrong: 0, saved: false,
  };
  if (kind === 'memory') {
    game.cards = shuffle(pool.flatMap(w => [{ id: w.id, lang: 'en', text: w.en }, { id: w.id, lang: 'de', text: w.de }]));
    Object.assign(game, { open: [], found: new Set(), moves: 0, busy: false });
  } else {
    Object.assign(game, { index: 0, results: [] });
  }
  if (location.hash === '#/spiel') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/spiel';
}

function saveSession(finished) {
  if (game.preview) return;
  if (!finished && !game.saved && game.correct + game.wrong === 0) return;
  game.saved = true;
  save('sessions', {
    id: game.id, unit_names: game.unitNames, mode: game.kind, direction: game.kind === 'scramble' ? 'de-en' : 'mix',
    started_at: game.startedAt, ended_at: nowIso(), total: game.kind === 'memory' ? game.words.length : game.words.length,
    correct: game.correct, wrong: game.wrong, finished,
  });
}

function topBar(progress, label) {
  return `
    <div class="learn-top">
      <button class="icon-btn" id="quit" aria-label="Spiel beenden">${icon('x')}</button>
      <div class="progress" aria-hidden="true"><span style="width:${Math.round(progress * 100)}%"></span></div>
      <span class="counter">${label}</span>
      <button class="icon-btn" id="snd" aria-label="Töne an/aus">${icon(soundOn() ? 'speaker' : 'mute')}</button>
    </div>`;
}

function bindTop(app) {
  $('#quit', app).addEventListener('click', async () => {
    if (game.correct + game.wrong === 0 || await dialog({ title: 'Spiel beenden?', ok: 'Beenden', cancel: 'Weiterspielen' })) {
      saveSession(false);
      game = null;
      location.replace('#/');
    }
  });
  $('#snd', app).addEventListener('click', e => {
    setSound(!soundOn());
    e.currentTarget.innerHTML = icon(soundOn() ? 'speaker' : 'mute');
  });
}

export function renderGame(app) {
  if (!game) { location.replace('#/'); return; }
  if (game.over) return renderEnd(app);
  return game.kind === 'memory' ? renderMemory(app) : renderScramble(app);
}

// ---------------------------------------------------------------- Memory

function renderMemory(app) {
  const g = game;
  const n = g.words.length;
  app.innerHTML = `
    <div class="learn game">
      ${topBar(g.found.size / n, `${g.found.size} / ${n} Paare`)}
      <p class="game-hint">Finde die Paare: das englische Wort und seine Übersetzung.</p>
      <div class="mem-grid n${g.cards.length}">
        ${g.cards.map((c, i) => `
          <button class="mem-card ${g.found.has(c.id) ? 'found turned' : ''} ${g.open.includes(i) ? 'turned' : ''}" data-i="${i}" aria-label="Karte ${i + 1}">
            <span class="mem-inner">
              <span class="mem-face mem-front"><b>?</b></span>
              <span class="mem-face mem-back lang-${c.lang}"><small>${c.lang === 'en' ? 'EN' : 'DE'}</small><span>${esc(c.text)}</span></span>
            </span>
          </button>`).join('')}
      </div>
      <p class="muted small game-moves">Züge: <strong id="moves">${g.moves}</strong></p>
    </div>`;
  bindTop(app);

  $$('.mem-card', app).forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    const c = g.cards[i];
    if (g.busy || g.found.has(c.id) || g.open.includes(i)) return;
    b.classList.add('turned');
    tone('tap');
    if (c.lang === 'en' && soundOn()) speak(c.text);
    g.open.push(i);
    if (g.open.length < 2) return;

    g.moves++;
    $('#moves', app).textContent = g.moves;
    const [a, bIdx] = g.open;
    const ca = g.cards[a], cb = g.cards[bIdx];
    if (ca.id === cb.id) {
      g.found.add(ca.id);
      g.correct++;
      g.open = [];
      tone('good');
      setTimeout(() => {
        $$(`.mem-card[data-i="${a}"], .mem-card[data-i="${bIdx}"]`, app).forEach(x => x.classList.add('found'));
        const bar = $('.progress > span', app);
        if (bar) bar.style.width = `${Math.round((g.found.size / n) * 100)}%`;
        $('.counter', app).textContent = `${g.found.size} / ${n} Paare`;
        if (g.found.size === n) { g.over = true; saveSession(true); setTimeout(() => renderEnd(app), 500); }
      }, 250);
    } else {
      g.busy = true;
      setTimeout(() => {
        $$(`.mem-card[data-i="${a}"], .mem-card[data-i="${bIdx}"]`, app).forEach(x => x.classList.remove('turned'));
        g.open = [];
        g.busy = false;
      }, 1000);
    }
  }));
}

// ---------------------------------------------------------------- Buchstabensalat

function renderScramble(app) {
  const g = game;
  const w = g.words[g.index];
  if (!w) { g.over = true; saveSession(true); return renderEnd(app); }
  const target = scrambleTarget(w.en);
  const chars = letters(target);
  let tiles = shuffle(chars.map((ch, i) => ({ ch, i })));
  for (let t = 0; t < 5 && chars.length > 2 && tiles.every((x, k) => x.ch === chars[k]); t++) tiles = shuffle(tiles);

  let pos = 0;      // nächster zu füllender Buchstabe
  let errors = 0;
  let done = false;

  // Lücken für Leerzeichen zwischen Wörtern
  let k = 0;
  const slots = [...target].map(ch => ch === ' ' ? '<span class="gap"></span>' : `<span class="slot" data-s="${k++}"></span>`).join('');

  app.innerHTML = `
    <div class="learn game">
      ${topBar(g.index / g.words.length, `${g.index + 1} / ${g.words.length}`)}
      <div class="prompt-card">
        <span class="lang lang-de">Deutsch</span>
        <div class="prompt">${esc(w.de)}</div>
        <p class="ask">Setze das englische Wort zusammen.</p>
      </div>
      <div class="slots" aria-live="polite">${slots}</div>
      <div class="letter-tiles">${tiles.map((t, n) => `<button class="tile-btn" data-n="${n}">${esc(t.ch)}</button>`).join('')}</div>
      <div class="row center"><button class="btn ghost small" id="hint">${icon('sparkle')} Tipp</button></div>
      <div class="sheet" id="sheet" aria-live="polite"></div>
    </div>`;
  bindTop(app);

  const fill = btn => {
    $(`.slot[data-s="${pos}"]`, app).textContent = chars[pos];
    $(`.slot[data-s="${pos}"]`, app).classList.add('filled');
    btn.disabled = true;
    btn.classList.add('used');
    pos++;
    if (pos === chars.length) complete();
  };

  const complete = () => {
    done = true;
    const ok = errors === 0;
    ok ? g.correct++ : g.wrong++;
    g.results.push({ w, ok });
    if (!g.preview) {
      saveSession(false);
      save('attempts', { id: newId(), session_id: g.id, word_id: w.id, unit_id: w.unit_id, mode: 'scramble', direction: 'de-en', correct: ok, answer: null });
    }
    tone(ok ? 'good' : 'tap');
    if (soundOn()) speak(target);
    $('.slots', app).classList.add(ok ? 'win' : 'solved');
    const el = $('#sheet', app);
    el.className = `sheet show ${ok ? 'good' : 'bad'}`;
    el.innerHTML = `
      <div class="sheet-in">
        <div class="sheet-title"><span class="sheet-ico">${icon(ok ? 'check' : 'refresh')}</span>${ok ? 'Fehlerfrei!' : 'Geschafft!'}</div>
        <div class="sheet-body"><strong>${esc(w.en)}</strong> – ${esc(w.de)}</div>
        <button class="btn ${ok ? 'yes' : 'no'} wide" id="next">Weiter</button>
      </div>`;
    const next = () => { if (game !== g || g.words[g.index] !== w) return; g.index++; renderScramble(app); };
    $('#next', el).addEventListener('click', next);
    $('#next', el).focus({ preventScroll: true });
    if (ok) setTimeout(next, 1400);
  };

  $$('.tile-btn', app).forEach(b => b.addEventListener('click', () => {
    if (done || b.disabled) return;
    const ch = tiles[b.dataset.n].ch;
    if (ch.toLowerCase() === chars[pos].toLowerCase()) { tone('tap'); fill(b); }
    else {
      errors++;
      tone('bad'); vibrate(40);
      b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    }
  }));
  $('#hint', app).addEventListener('click', () => {
    if (done) return;
    errors++;
    const want = chars[pos].toLowerCase();
    const b = $$('.tile-btn:not(.used)', app).find(x => tiles[x.dataset.n].ch.toLowerCase() === want);
    if (b) fill(b);
  });
}

// ---------------------------------------------------------------- Ende

function renderEnd(app) {
  const g = game;
  game = null;
  let stars, lead, tiles, list = '';
  if (g.kind === 'memory') {
    const n = g.words.length;
    stars = g.moves <= Math.ceil(n * 1.5) ? 3 : g.moves <= n * 2.5 ? 2 : 1;
    lead = stars === 3 ? 'Super Gedächtnis!' : stars === 2 ? 'Gut gemacht!' : 'Alle Paare gefunden!';
    tiles = `<div class="tile"><strong>${n}</strong><span>Paare</span></div><div class="tile"><strong>${g.moves}</strong><span>Züge</span></div>`;
  } else {
    const n = g.results.length;
    const ok = g.results.filter(r => r.ok).length;
    const pct = n ? ok / n : 0;
    stars = pct >= 0.9 ? 3 : pct >= 0.6 ? 2 : 1;
    lead = pct === 1 ? 'Alles fehlerfrei!' : stars >= 2 ? 'Sehr gut!' : 'Gut geübt – weiter so!';
    tiles = `<div class="tile"><strong>${ok}/${n}</strong><span>ohne Fehler</span></div>`;
    const missed = g.results.filter(r => !r.ok).map(r => r.w);
    if (missed.length) list = `<h2>Hier hat es gehakt</h2><ul class="word-list">${missed.map(w => `<li><span>${esc(w.en)}</span><span>${esc(w.de)}</span></li>`).join('')}</ul>`;
  }
  app.innerHTML = `
    <div class="summary">
      <div class="stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--d:${i * 0.18}s">${icon('star')}</span>`).join('')}</div>
      <h1>${TITLES[g.kind]} geschafft!</h1>
      <p class="lead">${lead}</p>
      <div class="tiles">${tiles}<div class="tile"><strong>${fmtDuration(Date.now() - new Date(g.startedAt))}</strong><span>gespielt</span></div></div>
      ${list}
      <div class="actions">
        <button class="btn primary big" id="again">${icon('refresh')} Nochmal spielen</button>
        <button class="btn ghost big" id="home">Zur Übersicht</button>
      </div>
    </div>`;
  tone('done');
  if (stars >= 2) setTimeout(confetti, 250);
  $('#home', app).addEventListener('click', () => location.replace('#/'));
  $('#again', app).addEventListener('click', () => startGame(g.kind, shuffle(g.words), { unitNames: g.unitNames, preview: g.preview }));
}
