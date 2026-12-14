// Elternbereich: Übersicht, Vokabeln verwalten, Import, Einstellungen.
import { data, save, remove, newId, DEMO, load, logout, resetDemo, flush } from './store.js';
import { wordStats, isWeak, unitProgress, daily, sessionMs, streak } from './stats.js';
import { parseVocab, detectFormat, norm } from './check.js';
import { $, $$, esc, fmtDay, fmtTime, fmtDuration, isoWeek, dialog, toast, weekday } from './util.js';

const MODE_LABEL = { card: 'Karteikarten', mc: 'Multiple Choice', type: 'Eintippen', mix: 'Mix' };

export const parentUnlocked = () =>
  sessionStorage.getItem('vok-parent-ok') === '1' || localStorage.getItem('vok-parent-device') === '1';

const sortedUnits = () => [...data.units].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
const unitName = id => data.units.find(u => u.id === id)?.name ?? '–';

// ---------------------------------------------------------------- PIN

export function renderPin(app, onOk) {
  const hasPin = !!data.settings.parent_pin;
  let entry = '';
  let first = null;

  const draw = (msg = '') => {
    const title = hasPin ? 'Elternbereich' : first ? 'PIN wiederholen' : 'Eltern-PIN festlegen';
    const sub = hasPin ? 'Bitte PIN eingeben.' : first ? 'Bitte dieselbe PIN noch einmal eingeben.' : 'Wählen Sie eine 4-stellige PIN, damit nur Eltern hier hineinkommen.';
    app.innerHTML = `
      <div class="pin-screen">
        <a href="#/" class="back">← Zurück zum Lernen</a>
        <h1>🔒 ${title}</h1>
        <p class="muted">${sub}</p>
        <div class="pin-dots">${[0, 1, 2, 3].map(i => `<span class="${i < entry.length ? 'on' : ''}"></span>`).join('')}</div>
        <p class="error">${esc(msg)}</p>
        <div class="keypad">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
          <span></span><button data-k="0">0</button><button data-k="del" aria-label="Löschen">⌫</button>
        </div>
        <label class="check-line"><input type="checkbox" id="device" ${localStorage.getItem('vok-parent-device') === '1' ? 'checked' : ''}>
          Dies ist mein Gerät (z. B. mein iPhone): PIN hier nicht mehr abfragen und beim Öffnen direkt den Elternbereich zeigen.</label>
      </div>`;
    $$('[data-k]', app).forEach(b => b.addEventListener('click', () => press(b.dataset.k)));
  };

  const press = k => {
    if (k === 'del') { entry = entry.slice(0, -1); return draw(); }
    if (entry.length >= 4) return;
    entry += k;
    draw();
    if (entry.length < 4) return;
    setTimeout(() => {
      const device = $('#device', app)?.checked;
      if (hasPin) {
        if (entry === data.settings.parent_pin) return unlock(device);
        entry = '';
        return draw('Falsche PIN.');
      }
      if (!first) { first = entry; entry = ''; return draw(); }
      if (entry !== first) { first = null; entry = ''; return draw('Die PINs waren verschieden. Bitte neu festlegen.'); }
      save('settings', { parent_pin: entry });
      unlock(device);
    }, 150);
  };

  const unlock = device => {
    sessionStorage.setItem('vok-parent-ok', '1');
    if (device) localStorage.setItem('vok-parent-device', '1'); else localStorage.removeItem('vok-parent-device');
    onOk();
  };

  const onKey = e => {
    if (!document.body.contains(app.querySelector('.keypad'))) return document.removeEventListener('keydown', onKey);
    if (/^\d$/.test(e.key)) press(e.key);
    if (e.key === 'Backspace') press('del');
  };
  document.addEventListener('keydown', onKey);
  draw();
}

// ---------------------------------------------------------------- Rahmen

function shell(app, active, inner) {
  const tabs = [['#/eltern', 'overview', '📊', 'Übersicht'], ['#/eltern/vokabeln', 'words', '📚', 'Vokabeln'], ['#/eltern/einstellungen', 'settings', '⚙️', 'Einstellungen']];
  app.innerHTML = `
    <header class="top parent-top">
      <div>
        <h1>Elternbereich</h1>
        ${DEMO ? '<p class="small demo-note">Demo-Modus: Daten nur auf diesem Gerät</p>' : ''}
      </div>
      <a class="btn ghost small" href="#/">Lernansicht ›</a>
    </header>
    <nav class="tabs">${tabs.map(([h, k, i, l]) => `<a href="${h}" class="${k === active ? 'on' : ''}"><span class="ti">${i} </span>${l}</a>`).join('')}</nav>
    <div class="parent-body">${inner}</div>`;
}

// ---------------------------------------------------------------- Übersicht

export function renderOverview(app) {
  const stats = wordStats();
  const days = daily(14);
  const week = days.slice(-7);
  const weekDays = week.filter(d => d.correct + d.wrong > 0).length;
  const weekMs = week.reduce((s, d) => s + d.ms, 0);
  const weekC = week.reduce((s, d) => s + d.correct, 0);
  const weekW = week.reduce((s, d) => s + d.wrong, 0);
  const rate = weekC + weekW ? Math.round((weekW / (weekC + weekW)) * 100) : null;
  const lastAtt = data.attempts.reduce((m, a) => (a.created_at > m ? a.created_at : m), '');
  const max = Math.max(1, ...days.map(d => d.correct + d.wrong));
  const sessions = [...data.sessions].filter(s => s.correct + s.wrong > 0)
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, 15);
  const problems = data.words.filter(w => isWeak(stats.get(w.id)))
    .map(w => ({ w, s: stats.get(w.id) }))
    .sort((a, b) => b.s.wrong - a.s.wrong || b.s.wrong / b.s.total - a.s.wrong / a.s.total)
    .slice(0, 12);
  const st = streak();

  shell(app, 'overview', `
    <div class="kpis">
      <div class="kpi"><span>Zuletzt geübt</span><strong>${lastAtt ? `${fmtDay(lastAtt)}, ${fmtTime(lastAtt)}` : 'noch nie'}</strong>${st > 1 ? `<em>🔥 ${st} Tage in Folge</em>` : ''}</div>
      <div class="kpi"><span>Letzte 7 Tage</span><strong>an ${weekDays} ${weekDays === 1 ? 'Tag' : 'Tagen'}</strong><em>${fmtDuration(weekMs)} insgesamt</em></div>
      <div class="kpi"><span>Antworten (7 Tage)</span><strong>${weekC + weekW}</strong><em>${weekC} richtig · ${weekW} falsch</em></div>
      <div class="kpi"><span>Fehlerquote (7 Tage)</span><strong>${rate === null ? '–' : rate + ' %'}</strong><em>${rate === null ? 'noch keine Antworten' : rate <= 15 ? 'sehr gut' : rate <= 35 ? 'in Ordnung' : 'braucht noch Übung'}</em></div>
    </div>

    <section class="panel">
      <div class="panel-head">
        <h2>Die letzten 14 Tage</h2>
        <div class="legend"><span><i class="sw ok"></i>richtig</span><span><i class="sw no"></i>falsch</span></div>
      </div>
      <div class="chart" role="img" aria-label="Antworten pro Tag, richtig und falsch">
        ${days.map(d => {
          const n = d.correct + d.wrong;
          const tip = n ? `${fmtDay(d.date)}: ${d.correct} richtig, ${d.wrong} falsch · ${fmtDuration(d.ms)}` : `${fmtDay(d.date)}: nicht geübt`;
          return `
          <button class="col" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
            <span class="stack" style="height:${(n / max) * 100}%">
              ${d.wrong ? `<span class="seg-no" style="flex:${d.wrong}"></span>` : ''}
              ${d.correct ? `<span class="seg-ok" style="flex:${d.correct}"></span>` : ''}
            </span>
            <span class="lbl">${weekday(d.date)}<br><small>${d.date.getDate()}.</small></span>
          </button>`;
        }).join('')}
      </div>
      <p class="tip-out muted small" id="tip">Tippen Sie auf einen Tag für Details.</p>
    </section>

    <section class="panel">
      <h2>Wörter, die noch Probleme machen</h2>
      ${problems.length ? `
      <table class="tbl">
        <thead><tr><th>Englisch</th><th>Deutsch</th><th class="hide-s">Bereich</th><th class="num">falsch</th></tr></thead>
        <tbody>${problems.map(({ w, s }) => `
          <tr><td>${esc(w.en)}</td><td>${esc(w.de)}</td><td class="hide-s muted">${esc(unitName(w.unit_id))}</td>
          <td class="num"><strong>${s.wrong}</strong> von ${s.total}</td></tr>`).join('')}
        </tbody>
      </table>
      <p class="muted small">Ein Wort verschwindet aus der Liste, sobald es zweimal hintereinander richtig beantwortet wurde.</p>` : '<p class="muted">Aktuell keine Problemwörter. 👍</p>'}
    </section>

    <section class="panel">
      <h2>Lerneinheiten</h2>
      ${sessions.length ? `
      <table class="tbl">
        <thead><tr><th>Wann</th><th>Bereich</th><th class="hide-s">Lernart</th><th class="num">Dauer</th><th class="num">Ergebnis</th></tr></thead>
        <tbody>${sessions.map(s => {
          const n = s.correct + s.wrong;
          return `<tr>
            <td>${fmtDay(s.started_at)}<br><small class="muted">${fmtTime(s.started_at)} Uhr</small></td>
            <td>${esc(s.unit_names || '–')}${s.finished ? '' : ' <small class="muted">(abgebrochen)</small>'}</td>
            <td class="hide-s">${MODE_LABEL[s.mode] || '–'}</td>
            <td class="num">${fmtDuration(sessionMs(s))}</td>
            <td class="num"><span class="good-t">${s.correct} ✓</span> <span class="bad-t">${s.wrong} ✗</span><br><small class="muted">${n ? Math.round((s.wrong / n) * 100) : 0} % Fehler</small></td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : '<p class="muted">Noch keine Lerneinheiten.</p>'}
    </section>
    <button class="link" id="reload">↻ Aktualisieren</button>
  `);

  $$('.chart .col', app).forEach(c => {
    const show = () => {
      $$('.chart .col', app).forEach(x => x.classList.toggle('active', x === c));
      $('#tip', app).textContent = c.dataset.tip;
    };
    c.addEventListener('click', show);
    c.addEventListener('mouseenter', show);
  });
  $('#reload', app).addEventListener('click', async () => { await load(); renderOverview(app); toast('Aktualisiert'); });
}

// ---------------------------------------------------------------- Vokabeln / Bereiche

export function renderUnits(app) {
  const stats = wordStats();
  const units = sortedUnits();
  shell(app, 'words', `
    <div class="row between">
      <p class="muted">Jede Woche ein eigener Bereich – so kann einzeln oder zusammen gelernt werden.</p>
      <button class="btn primary" id="new">+ Neuer Bereich</button>
    </div>
    ${units.length ? `<div class="list">${units.map(u => {
      const p = unitProgress(u.id, stats);
      const atts = data.attempts.filter(a => a.unit_id === u.id);
      const wrong = atts.filter(a => !a.correct).length;
      return `
      <a class="list-item" href="#/eltern/bereich/${u.id}">
        <div><strong>${esc(u.name)}</strong>
        <div class="muted small">${p.total} Wörter · ${p.known} sitzen · ${atts.length ? `${atts.length} Antworten, ${Math.round((wrong / atts.length) * 100)} % falsch` : 'noch nicht geübt'}</div></div>
        <span class="chev">›</span>
      </a>`;
    }).join('')}</div>` : `
    <div class="empty"><p class="big">📚</p><p>Noch keine Bereiche. Legen Sie den ersten an, z. B. für die Vokabeln dieser Woche.</p></div>`}
  `);
  $('#new', app).addEventListener('click', async () => {
    const r = await dialog({ title: 'Neuer Bereich', fields: [{ name: 'name', label: 'Name', value: `Woche ${isoWeek()} – ` }], ok: 'Anlegen' });
    if (!r || !r.name) return;
    const id = newId();
    save('units', { id, name: r.name });
    location.hash = `#/eltern/bereich/${id}/import`;
  });
}

export function renderUnit(app, id) {
  const unit = data.units.find(u => u.id === id);
  if (!unit) { location.hash = '#/eltern/vokabeln'; return; }
  const stats = wordStats();
  const words = data.words.filter(w => w.unit_id === id).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));

  shell(app, 'words', `
    <a href="#/eltern/vokabeln" class="back">← Alle Bereiche</a>
    <div class="row between">
      <h2 class="unit-title">${esc(unit.name)} <button class="icon-btn small" id="rename" aria-label="Umbenennen">✎</button></h2>
      <a class="btn primary" href="#/eltern/bereich/${id}/import">+ Vokabeln hinzufügen</a>
    </div>
    ${words.length ? `
    <table class="tbl words">
      <thead><tr><th>Englisch</th><th>Deutsch</th><th class="num">Ergebnis</th><th></th></tr></thead>
      <tbody>${words.map(w => {
        const s = stats.get(w.id);
        return `<tr>
          <td>${esc(w.en)}</td><td>${esc(w.de)}</td>
          <td class="num small">${s ? `${s.total - s.wrong}/${s.total} richtig${isWeak(s) ? ' ⚠️' : ''}` : '<span class="muted">–</span>'}</td>
          <td class="actions"><button class="icon-btn small" data-edit="${w.id}" aria-label="Bearbeiten">✎</button><button class="icon-btn small" data-del="${w.id}" aria-label="Löschen">🗑</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table>` : '<div class="empty"><p>Noch keine Vokabeln in diesem Bereich.</p></div>'}
    <div class="danger-zone"><button class="btn danger-ghost" id="delUnit">Bereich löschen</button></div>
  `);

  $('#rename', app).addEventListener('click', async () => {
    const r = await dialog({ title: 'Bereich umbenennen', fields: [{ name: 'name', label: 'Name', value: unit.name }], ok: 'Speichern' });
    if (r?.name) { save('units', { ...unit, name: r.name }); renderUnit(app, id); }
  });
  $$('[data-edit]', app).forEach(b => b.addEventListener('click', async () => {
    const w = data.words.find(x => x.id === b.dataset.edit);
    const r = await dialog({ title: 'Vokabel bearbeiten', fields: [{ name: 'en', label: 'Englisch', value: w.en }, { name: 'de', label: 'Deutsch', value: w.de }], ok: 'Speichern' });
    if (r?.en && r?.de) { save('words', { ...w, en: r.en, de: r.de }); renderUnit(app, id); }
  }));
  $$('[data-del]', app).forEach(b => b.addEventListener('click', async () => {
    const w = data.words.find(x => x.id === b.dataset.del);
    if (await dialog({ title: 'Vokabel löschen?', text: `„${w.en} – ${w.de}“ und die zugehörigen Lernergebnisse werden gelöscht.`, ok: 'Löschen', danger: true })) {
      remove('words', w.id); renderUnit(app, id);
    }
  }));
  $('#delUnit', app).addEventListener('click', async () => {
    if (await dialog({ title: 'Bereich löschen?', text: `„${unit.name}“ mit ${words.length} Vokabeln und allen Ergebnissen wird endgültig gelöscht.`, ok: 'Endgültig löschen', danger: true })) {
      remove('units', id); location.hash = '#/eltern/vokabeln';
    }
  });
}

// ---------------------------------------------------------------- Import

const imp = { unitId: null, text: '', format: null, rows: null };

export function renderImport(app, id) {
  const unit = data.units.find(u => u.id === id);
  if (!unit) { location.hash = '#/eltern/vokabeln'; return; }
  if (imp.unitId !== id) Object.assign(imp, { unitId: id, text: '', format: null, rows: null });

  if (imp.rows) return renderPreview(app, unit);

  shell(app, 'words', `
    <a href="#/eltern/bereich/${id}" class="back">← ${esc(unit.name)}</a>
    <h2>Vokabeln hinzufügen</h2>
    <details class="howto" ${data.words.length ? '' : 'open'}>
      <summary>📷 So übernehmen Sie Vokabeln von einem Foto (iPhone)</summary>
      <ol>
        <li>Die Vokabelliste (Buch oder Arbeitsblatt) mit der Kamera fotografieren.</li>
        <li>Das Foto in der Fotos-App öffnen und kurz warten, bis unten rechts das Text-Symbol erscheint.</li>
        <li>Auf den Text tippen und gedrückt halten → <strong>„Alles auswählen“</strong> → <strong>„Kopieren“</strong>.</li>
        <li>Hierher zurückwechseln, in das Feld unten tippen → <strong>„Einsetzen“</strong>.</li>
        <li>Auf <strong>„Weiter zur Vorschau“</strong> tippen und Fehler in der Vorschau korrigieren.</li>
      </ol>
      <p class="muted small">Tipp: Am besten nur die Spalten Englisch und Deutsch markieren. Lautschrift in [eckigen Klammern] wird automatisch entfernt.</p>
    </details>
    <label class="field"><span>Vokabeln (eine pro Zeile, z. B. <code>apple - Apfel</code>)</span>
      <textarea id="txt" rows="10" placeholder="apple - Apfel&#10;to explain - erklären&#10;homework - Hausaufgaben" autocapitalize="off" spellcheck="false">${esc(imp.text)}</textarea>
    </label>
    <fieldset class="formats">
      <legend>Wie stehen die Wörter im Text?</legend>
      <label><input type="radio" name="fmt" value="line"> Englisch und Deutsch in einer Zeile <span class="muted small">(apple – Apfel)</span></label>
      <label><input type="radio" name="fmt" value="alternate"> Abwechselnd: eine Zeile Englisch, eine Zeile Deutsch</label>
      <label><input type="radio" name="fmt" value="blocks"> Erst alle englischen Wörter, dann alle deutschen</label>
    </fieldset>
    <div class="row end"><button class="btn primary" id="go">Weiter zur Vorschau</button></div>
  `);

  const txt = $('#txt', app);
  const setFmt = f => { const r = $(`input[name=fmt][value=${f}]`, app); if (r) r.checked = true; };
  setFmt(imp.format || detectFormat(imp.text));
  txt.addEventListener('input', () => {
    imp.text = txt.value;
    if (!imp.format) setFmt(detectFormat(txt.value));
  });
  $$('input[name=fmt]', app).forEach(r => r.addEventListener('change', () => { imp.format = r.value; }));
  $('#go', app).addEventListener('click', () => {
    imp.text = txt.value;
    const fmt = $('input[name=fmt]:checked', app)?.value || 'line';
    const rows = parseVocab(imp.text, fmt);
    if (!rows.length) return toast('Bitte zuerst Vokabeln einfügen.');
    imp.rows = rows;
    renderImport(app, id);
  });
}

function renderPreview(app, unit) {
  const existing = new Set(data.words.filter(w => w.unit_id === unit.id).map(w => norm(w.en)));
  shell(app, 'words', `
    <a href="#" class="back" id="backEdit">← Text bearbeiten</a>
    <h2>Vorschau: ${esc(unit.name)}</h2>
    <p class="muted">Bitte kurz prüfen. Sie können jedes Feld direkt korrigieren. Rote Zeilen sind unvollständig.</p>
    <div class="row wrap">
      <button class="btn ghost small" id="swap">⇄ Englisch/Deutsch tauschen</button>
      <button class="btn ghost small" id="add">+ Zeile</button>
    </div>
    <div class="preview">
      <div class="prev-head"><span>Englisch</span><span>Deutsch</span><span></span></div>
      ${imp.rows.map((r, i) => {
        const dup = existing.has(norm(r.en));
        return `
        <div class="prev-row ${!r.en || !r.de ? 'incomplete' : ''}" data-i="${i}">
          <input data-f="en" value="${esc(r.en)}" autocapitalize="off" spellcheck="false" aria-label="Englisch">
          <input data-f="de" value="${esc(r.de)}" autocapitalize="off" spellcheck="false" aria-label="Deutsch">
          <button class="icon-btn small" data-rm="${i}" aria-label="Zeile entfernen">✕</button>
          ${dup ? '<small class="dup">schon im Bereich vorhanden – wird übersprungen</small>' : ''}
        </div>`;
      }).join('')}
    </div>
    <div class="row end sticky-bottom"><button class="btn primary" id="saveAll"></button></div>
  `);

  const count = () => imp.rows.filter(r => r.en.trim() && r.de.trim() && !existing.has(norm(r.en))).length;
  const updBtn = () => { const n = count(); $('#saveAll', app).textContent = `${n} ${n === 1 ? 'Vokabel' : 'Vokabeln'} speichern`; };
  updBtn();

  $$('.prev-row input', app).forEach(inp => inp.addEventListener('input', () => {
    const row = inp.closest('.prev-row');
    const r = imp.rows[row.dataset.i];
    r[inp.dataset.f] = inp.value;
    row.classList.toggle('incomplete', !r.en.trim() || !r.de.trim());
    updBtn();
  }));
  $$('[data-rm]', app).forEach(b => b.addEventListener('click', () => { imp.rows.splice(Number(b.dataset.rm), 1); renderPreview(app, unit); }));
  $('#swap', app).addEventListener('click', () => { imp.rows = imp.rows.map(r => ({ en: r.de, de: r.en })); renderPreview(app, unit); });
  $('#add', app).addEventListener('click', () => { imp.rows.push({ en: '', de: '' }); renderPreview(app, unit); $$('.prev-row:last-child input', app)[0]?.focus(); });
  $('#backEdit', app).addEventListener('click', e => { e.preventDefault(); imp.rows = null; renderImport(app, unit.id); });
  $('#saveAll', app).addEventListener('click', () => {
    const seen = new Set(existing);
    const base = Date.now();
    const rows = [];
    imp.rows.forEach(r => {
      const en = r.en.trim(), de = r.de.trim();
      if (!en || !de || seen.has(norm(en))) return;
      seen.add(norm(en));
      rows.push({ id: newId(), unit_id: unit.id, en, de, created_at: new Date(base + rows.length).toISOString() });
    });
    if (!rows.length) return toast('Keine neuen vollständigen Vokabeln.');
    save('words', rows);
    Object.assign(imp, { unitId: null, text: '', format: null, rows: null });
    toast(`${rows.length} Vokabeln gespeichert ✓`);
    location.hash = `#/eltern/bereich/${unit.id}`;
  });
}

// ---------------------------------------------------------------- Einstellungen

export function renderSettings(app) {
  const s = data.settings;
  shell(app, 'settings', `
    <section class="panel">
      <h2>Lernen</h2>
      <label class="field"><span>Vorname des Kindes (für die Begrüßung, optional)</span>
        <input id="name" value="${esc(s.child_name || '')}" autocomplete="off"></label>
      <label class="check-line"><input type="checkbox" id="tol" ${s.typo_tolerance !== false ? 'checked' : ''}>
        Kleine Tippfehler beim Eintippen als richtig werten (das Kind sieht trotzdem die richtige Schreibweise)</label>
      <div class="row end"><button class="btn primary" id="saveS">Speichern</button></div>
    </section>
    <section class="panel">
      <h2>Zugang</h2>
      <label class="check-line"><input type="checkbox" id="device" ${localStorage.getItem('vok-parent-device') === '1' ? 'checked' : ''}>
        Dies ist ein Eltern-Gerät: ohne PIN direkt den Elternbereich öffnen</label>
      <div class="row wrap">
        <button class="btn ghost" id="pin">Eltern-PIN ändern</button>
        <button class="btn ghost" id="lock">Elternbereich sperren</button>
      </div>
    </section>
    <section class="panel">
      <h2>Daten</h2>
      <div class="row wrap">
        <button class="btn ghost" id="reload">↻ Daten neu laden</button>
        ${DEMO ? '<button class="btn danger-ghost" id="reset">Demo-Daten zurücksetzen</button>' : '<button class="btn danger-ghost" id="logout">Abmelden</button>'}
      </div>
      ${DEMO ? '<p class="muted small">Die App läuft im Demo-Modus. Erst nach der Einrichtung von Supabase werden Daten zwischen den Geräten geteilt.</p>' : ''}
    </section>
  `);

  $('#saveS', app).addEventListener('click', () => {
    save('settings', { child_name: $('#name', app).value.trim() || null, typo_tolerance: $('#tol', app).checked });
    toast('Gespeichert ✓');
  });
  $('#device', app).addEventListener('change', e => {
    e.target.checked ? localStorage.setItem('vok-parent-device', '1') : localStorage.removeItem('vok-parent-device');
    toast(e.target.checked ? 'Dieses Gerät öffnet jetzt direkt den Elternbereich.' : 'Auf diesem Gerät wird wieder die PIN abgefragt.');
  });
  $('#pin', app).addEventListener('click', async () => {
    const r = await dialog({ title: 'Neue Eltern-PIN', fields: [{ name: 'pin', label: '4 Ziffern', type: 'password', inputmode: 'numeric' }], ok: 'Speichern' });
    if (!r) return;
    if (!/^\d{4}$/.test(r.pin)) return toast('Die PIN muss aus 4 Ziffern bestehen.');
    save('settings', { parent_pin: r.pin });
    toast('PIN geändert ✓');
  });
  $('#lock', app).addEventListener('click', () => {
    sessionStorage.removeItem('vok-parent-ok');
    localStorage.removeItem('vok-parent-device');
    location.hash = '#/';
  });
  $('#reload', app).addEventListener('click', async () => { await flush(); await load(); toast('Daten neu geladen ✓'); });
  $('#reset', app)?.addEventListener('click', async () => {
    if (await dialog({ title: 'Demo zurücksetzen?', text: 'Alle Demo-Daten auf diesem Gerät werden neu erzeugt.', ok: 'Zurücksetzen', danger: true })) {
      resetDemo(); await load(); location.hash = '#/eltern';
    }
  });
  $('#logout', app)?.addEventListener('click', async () => {
    if (await dialog({ title: 'Abmelden?', text: 'Auf diesem Gerät muss danach neu angemeldet werden.', ok: 'Abmelden', danger: true })) {
      await logout(); location.reload();
    }
  });
}
