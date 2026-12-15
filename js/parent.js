// Elternbereich: Übersicht, Vokabeln verwalten, Import, Einstellungen.
import { data, save, remove, newId, DEMO, load, resetDemo, flush, currentEmail, wipe } from './store.js';
import { icon } from './icons.js';
import { OPERATOR } from './config.js';
import { VERSION } from './version.js';
import { wordStats, isWeak, isKnown, unitProgress, daily, sessionMs, streak, upcomingTest, nextTestDate, testRule, ruleLabel, dueWords } from './stats.js';
import { testDialog, ruleChange } from './testdate.js';
import { parseVocab, detectFormat, norm, cleanScan } from './check.js';
import { passwordDialog, logoutDialog } from './account.js';
import { installButton, bindInstall } from './install.js';
import { hasOperator } from './privacy.js';
import { $, $$, esc, fmtDay, fmtTime, fmtDuration, isoWeek, dialog, toast, weekday, fmtTestDay, dayKey } from './util.js';

const MODE_LABEL = { card: 'Karteikarten', mc: 'Multiple Choice', type: 'Eintippen', mix: 'Mix', memory: 'Memory', scramble: 'Buchstabensalat' };

const sortedUnits = () => [...data.units].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
const unitName = id => data.units.find(u => u.id === id)?.name ?? '–';

// ---------------------------------------------------------------- Rahmen

function shell(app, active, inner) {
  const tabs = [['#/eltern', 'overview', 'chart', 'Übersicht'], ['#/eltern/vokabeln', 'words', 'book', 'Vokabeln'], ['#/eltern/einstellungen', 'settings', 'sliders', 'Einstellungen']];
  app.innerHTML = `
    <div class="parent">
      <header class="p-head">
        <span class="brand dark"><img src="icons/icon.svg" alt=""> Vokabeln</span>
        <a class="chip-btn light" href="#/" title="So sieht es das Kind (Ergebnisse werden nicht gespeichert)">Lernansicht ${icon('arrow')}</a>
      </header>
      <h1 class="p-title">Elternbereich</h1>
      ${DEMO ? `<p class="note">${icon('info')} Demo-Modus: Beispieldaten, nur auf diesem Gerät gespeichert.</p>` : ''}
      <nav class="tabs">${tabs.map(([h, k, i, l]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${icon(i)}<span>${l}</span></a>`).join('')}</nav>
      <div class="parent-body">${inner}</div>
    </div>`;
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
  const test = upcomingTest();
  const due = dueWords(stats).length;
  let testHtml = '';
  if (test) {
    const tw = data.words.filter(w => test.units.some(u => u.id === w.unit_id));
    const known = tw.filter(w => isKnown(stats.get(w.id)));
    const open = tw.filter(w => !isKnown(stats.get(w.id)));
    const never = tw.filter(w => !stats.get(w.id)).length;
    const last = data.attempts.filter(a => test.units.some(u => u.id === a.unit_id)).reduce((m, a) => (a.created_at > m ? a.created_at : m), '');
    const pct = tw.length ? Math.round((known.length / tw.length) * 100) : 0;
    testHtml = `
    <section class="panel test-panel">
      <div class="panel-head"><h2>${icon('calendar')} Nächster Vokabeltest: ${fmtTestDay(test.date)}${test.days > 1 ? ` <span class="muted">(in ${test.days} Tagen)</span>` : ''}</h2></div>
      <p><strong>${esc(test.units.map(u => u.name).join(', '))}</strong> · ${known.length} von ${tw.length} Wörtern sitzen${never ? ` · ${never} noch nie geübt` : ''} · ${last ? `zuletzt geübt ${fmtDay(last)}` : 'noch nicht geübt'}</p>
      <div class="meter" role="img" aria-label="${pct} Prozent sitzen"><span style="width:${pct}%"></span><em>${pct} %</em></div>
      ${open.length && open.length <= 15 ? `<p class="muted small">Noch nicht sicher: ${open.map(w => esc(w.en)).join(', ')}</p>` : ''}
    </section>`;
  }

  shell(app, 'overview', `
    ${testHtml}
    <div class="kpis">
      <div class="kpi"><span class="k-ico c1">${icon('clock')}</span><div><span>Zuletzt geübt</span><strong>${lastAtt ? `${fmtDay(lastAtt)}, ${fmtTime(lastAtt)}` : 'noch nie'}</strong><em>${st > 1 ? `${st} Tage in Folge` : due ? `${due} Wörter heute zum Wiederholen` : '&nbsp;'}</em></div></div>
      <div class="kpi"><span class="k-ico c2">${icon('flame')}</span><div><span>Letzte 7 Tage</span><strong>an ${weekDays} ${weekDays === 1 ? 'Tag' : 'Tagen'}</strong><em>${fmtDuration(weekMs)} insgesamt</em></div></div>
      <div class="kpi"><span class="k-ico c3">${icon('check')}</span><div><span>Antworten (7 Tage)</span><strong>${weekC + weekW}</strong><em>${weekC} richtig · ${weekW} falsch</em></div></div>
      <div class="kpi"><span class="k-ico c4">${icon('target')}</span><div><span>Fehlerquote (7 Tage)</span><strong>${rate === null ? '–' : rate + ' %'}</strong><em>${rate === null ? 'noch keine Antworten' : rate <= 15 ? 'sehr gut' : rate <= 35 ? 'in Ordnung' : 'braucht noch Übung'}</em></div></div>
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
    <button class="link" id="reload">${icon('refresh')} Aktualisieren</button>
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
      <button class="btn primary" id="new">${icon('plus')} Neuer Bereich</button>
    </div>
    ${units.length ? `<div class="list">${units.map(u => {
      const p = unitProgress(u.id, stats);
      const atts = data.attempts.filter(a => a.unit_id === u.id);
      const wrong = atts.filter(a => !a.correct).length;
      return `
      <a class="list-item" href="#/eltern/bereich/${u.id}"><span class="u-ico small">${icon('book')}</span>
        <div><strong>${esc(u.name)}</strong>
        <div class="muted small">${u.test_date ? `<b class="test-chip ${u.test_date < dayKey(new Date()) ? 'past' : ''}">Test ${fmtTestDay(u.test_date, false)}</b> · ` : ''}${p.total} Wörter · ${p.known} sitzen · ${atts.length ? `${atts.length} Antworten, ${Math.round((wrong / atts.length) * 100)} % falsch` : 'noch nicht geübt'}</div></div>
        <span class="chev">${icon('arrow')}</span>
      </a>`;
    }).join('')}</div>` : `
    <div class="empty"><p class="big">📚</p><p>Noch keine Bereiche. Legen Sie den ersten an, z. B. für die Vokabeln dieser Woche.</p></div>`}
  `);
  $('#new', app).addEventListener('click', async () => {
    const r = await testDialog({ title: 'Neuer Bereich', name: `Woche ${isoWeek()} – `, date: nextTestDate() || '' });
    if (!r || !r.name) return;
    const id = newId();
    const rc = ruleChange(r);
    if (rc) save('settings', rc);
    save('units', { id, name: r.name, test_date: r.date });
    location.hash = `#/eltern/bereich/${id}/import`;
  });
}

export function renderUnit(app, id) {
  const unit = data.units.find(u => u.id === id);
  if (!unit) { location.hash = '#/eltern/vokabeln'; return; }
  const stats = wordStats();
  const words = data.words.filter(w => w.unit_id === id).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));

  shell(app, 'words', `
    <a href="#/eltern/vokabeln" class="back">${icon('back')} Alle Bereiche</a>
    <div class="row between">
      <h2 class="unit-title">${esc(unit.name)} <button class="icon-btn small" id="rename" aria-label="Umbenennen">${icon('edit')}</button></h2>
      <a class="btn primary" href="#/eltern/bereich/${id}/import">${icon('plus')} Vokabeln hinzufügen</a>
    </div>
    <p class="test-line">${icon('calendar')} ${unit.test_date ? `Vokabeltest: <strong>${fmtTestDay(unit.test_date)}</strong>${unit.test_date < dayKey(new Date()) ? ' <span class="muted">(vorbei)</span>' : ''}` : '<span class="muted">Kein Testtermin</span>'}
      <button class="link" id="testDate">${unit.test_date ? 'ändern' : 'festlegen'}</button></p>
    ${words.length ? `
    <table class="tbl words">
      <thead><tr><th>Englisch</th><th>Deutsch</th><th class="num">Ergebnis</th><th></th></tr></thead>
      <tbody>${words.map(w => {
        const s = stats.get(w.id);
        return `<tr>
          <td>${esc(w.en)}</td><td>${esc(w.de)}</td>
          <td class="num small">${s ? `${s.total - s.wrong}/${s.total} richtig${isWeak(s) ? ' ⚠️' : ''}` : '<span class="muted">–</span>'}</td>
          <td class="actions"><button class="icon-btn small" data-edit="${w.id}" aria-label="Bearbeiten">${icon('edit')}</button><button class="icon-btn small" data-del="${w.id}" aria-label="Löschen">${icon('trash')}</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table>` : '<div class="empty"><p>Noch keine Vokabeln in diesem Bereich.</p></div>'}
    <div class="danger-zone"><button class="btn danger-ghost" id="delUnit">${icon('trash')} Bereich löschen</button></div>
  `);

  $('#testDate', app).addEventListener('click', async () => {
    const r = await testDialog({ title: `Vokabeltest: ${unit.name}`, date: unit.test_date || nextTestDate() || '' });
    if (!r) return;
    const rc = ruleChange(r);
    if (rc) save('settings', rc);
    save('units', { ...unit, test_date: r.date });
    renderUnit(app, id);
  });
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

const imp = { unitId: null, text: '', format: null, rows: null, clean: true, removed: [] };

export function renderImport(app, id) {
  const unit = data.units.find(u => u.id === id);
  if (!unit) { location.hash = '#/eltern/vokabeln'; return; }
  if (imp.unitId !== id) Object.assign(imp, { unitId: id, text: '', format: null, rows: null, clean: true, removed: [] });

  if (imp.rows) return renderPreview(app, unit);

  shell(app, 'words', `
    <a href="#/eltern/bereich/${id}" class="back">${icon('back')} ${esc(unit.name)}</a>
    <h2>Vokabeln hinzufügen</h2>
    <details class="howto" ${data.words.length ? '' : 'open'}>
      <summary>${icon('camera')} So übernehmen Sie Vokabeln von einem Foto</summary>
      <ol>
        <li>Die Vokabelliste (Buch oder Arbeitsblatt) mit der Kamera fotografieren.</li>
        <li>Das Foto in der Fotos-App öffnen und kurz warten, bis unten rechts das Text-Symbol erscheint.</li>
        <li>Auf den Text tippen und gedrückt halten → <strong>„Alles auswählen“</strong> → <strong>„Kopieren“</strong>.</li>
        <li>Hierher zurückwechseln, in das Feld unten tippen → <strong>„Einsetzen“</strong>.</li>
        <li>Auf <strong>„Weiter zur Vorschau“</strong> tippen und Fehler in der Vorschau korrigieren.</li>
      </ol>
      <p class="muted small">Lautschrift, Seitenzahlen, Hinweise wie „(pl. …)“ oder „AE/BE“ und Beispielsätze werden automatisch entfernt – ein Umweg über ChatGPT ist nicht nötig.</p>
    </details>
    <label class="field"><span>Vokabeln (eine pro Zeile, z. B. <code>apple - Apfel</code>)</span>
      <textarea id="txt" rows="10" placeholder="apple - Apfel&#10;to explain - erklären&#10;homework - Hausaufgaben" autocapitalize="off" spellcheck="false">${esc(imp.text)}</textarea>
    </label>
    <label class="check-line"><input type="checkbox" id="clean" ${imp.clean ? 'checked' : ''}> Lautschrift, Seitenzahlen, Zusätze und Beispielsätze entfernen</label>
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
  const prepared = () => imp.clean ? cleanScan(imp.text) : { text: imp.text, removed: [] };
  setFmt(imp.format || detectFormat(prepared().text));
  txt.addEventListener('input', () => {
    imp.text = txt.value;
    if (!imp.format) setFmt(detectFormat(prepared().text));
  });
  $('#clean', app).addEventListener('change', e => {
    imp.clean = e.target.checked;
    if (!imp.format) setFmt(detectFormat(prepared().text));
  });
  $$('input[name=fmt]', app).forEach(r => r.addEventListener('change', () => { imp.format = r.value; }));
  $('#go', app).addEventListener('click', () => {
    imp.text = txt.value;
    const fmt = $('input[name=fmt]:checked', app)?.value || 'line';
    const { text, removed } = prepared();
    const rows = parseVocab(text, fmt);
    if (!rows.length) return toast('Bitte zuerst Vokabeln einfügen.');
    imp.rows = rows;
    imp.removed = removed;
    renderImport(app, id);
  });
}

function renderPreview(app, unit) {
  const existing = new Set(data.words.filter(w => w.unit_id === unit.id).map(w => norm(w.en)));
  shell(app, 'words', `
    <a href="#" class="back" id="backEdit">${icon('back')} Text bearbeiten</a>
    <h2>Vorschau: ${esc(unit.name)}</h2>
    <p class="muted">Bitte kurz prüfen. Sie können jedes Feld direkt korrigieren. Rote Zeilen sind unvollständig.</p>
    ${imp.removed.length ? `<details class="removed">
      <summary>${icon('sparkle')} ${imp.removed.length} ${imp.removed.length === 1 ? 'Zeile' : 'Zeilen'} automatisch entfernt (Lautschrift, Seitenzahlen, Beispielsätze …) – anzeigen</summary>
      <ul>${imp.removed.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      <p class="muted small">Fehlt etwas? Unten mit „Zeile“ ergänzen oder zurück zum Text und das Häkchen „entfernen“ abschalten.</p>
    </details>` : ''}
    <div class="row wrap">
      <button class="btn ghost small" id="swap">${icon('swap')} Englisch/Deutsch tauschen</button>
      <button class="btn ghost small" id="add">${icon('plus')} Zeile</button>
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
    Object.assign(imp, { unitId: null, text: '', format: null, rows: null, clean: true, removed: [] });
    toast(`${rows.length} Vokabeln gespeichert ✓`);
    location.hash = `#/eltern/bereich/${unit.id}`;
  });
}

// ---------------------------------------------------------------- Einstellungen

export function renderSettings(app) {
  const s = data.settings;
  const email = currentEmail();
  shell(app, 'settings', `
    <section class="panel">
      <h2>Lernen</h2>
      <label class="field"><span>Vorname des Kindes (für die Begrüßung, optional)</span>
        <input id="name" value="${esc(s.child_name || '')}" autocomplete="off"></label>
      <div class="field"><span>Vokabeltest in der Schule</span>
        <div class="rule-line">${icon('calendar')} <strong id="ruleTxt">${testRule().repeat === 'none' ? 'Keine Wiederholung' : ruleLabel().replace(/^./, c => c.toUpperCase())}</strong> <button type="button" class="link" id="rule">ändern</button></div></div>
      <p class="muted small">Neue Bereiche bekommen automatisch den nächsten Termin. Einzelne Termine lassen sich im Bereich verschieben, z. B. wegen Ferien.</p>
      <label class="check-line"><input type="checkbox" id="tol" ${s.typo_tolerance !== false ? 'checked' : ''}>
        Kleine Tippfehler beim Schreiben als richtig werten (das Kind sieht trotzdem die richtige Schreibweise)</label>
      <div class="row end"><button class="btn primary" id="saveS">Speichern</button></div>
    </section>
    ${DEMO ? '' : `<section class="panel">
      <h2>Konto</h2>
      <p class="muted">Angemeldet als <strong>${esc(email)}</strong> (Elternkonto)</p>
      <div class="row wrap">
        <button class="btn ghost" id="pw">${icon('key')} Passwort ändern</button>
        <button class="btn danger-ghost" id="logout">${icon('logout')} Abmelden</button>
        ${installButton('btn ghost')}
      </div>
      <p class="muted small">Das Kinderkonto kann nur lernen und nichts ändern. Sein Passwort lässt sich am Gerät des Kindes ändern (unten in der Lernansicht).</p>
    </section>`}
    <section class="panel">
      <h2>Datenschutz & Daten</h2>
      <p class="muted small">Sie haben jederzeit das Recht, Ihre Daten einzusehen, mitzunehmen und löschen zu lassen.</p>
      <div class="row wrap">
        <a class="btn ghost" href="#/datenschutz">${icon('shield')} Datenschutzerklärung</a>
        <button class="btn ghost" id="export">${icon('download')} Alle Daten herunterladen</button>
        <button class="btn ghost" id="reload">${icon('refresh')} Daten neu laden</button>
      </div>
      <div class="row wrap">
        <button class="btn danger-ghost" id="wipeResults">${icon('trash')} Lernergebnisse löschen</button>
        <button class="btn danger-ghost" id="wipeAll">${icon('trash')} Alle Daten der Familie löschen</button>
      </div>
      <p class="muted small">Die Konten selbst (E-Mail und Passwort) löscht der Betreiber auf Anfrage${hasOperator() ? `: <a href="mailto:${esc(OPERATOR.email)}">${esc(OPERATOR.email)}</a>` : ''}.</p>
      ${DEMO ? '<p class="muted small">Die App läuft im Demo-Modus. Erst nach der Anmeldung werden Daten zwischen den Geräten geteilt.</p><div class="row"><button class="btn ghost" id="reset">Demo-Daten zurücksetzen</button></div>' : ''}
    </section>
    <p class="version">Version ${VERSION}</p>
  `);

  $('#saveS', app).addEventListener('click', () => {
    save('settings', { child_name: $('#name', app).value.trim() || null, typo_tolerance: $('#tol', app).checked });
    toast('Gespeichert ✓');
  });
  $('#rule', app).addEventListener('click', async () => {
    const rule = testRule();
    const r = await testDialog({ title: 'Wiederholung des Vokabeltests', ruleOnly: true, date: nextTestDate(rule) || '' });
    const rc = ruleChange(r);
    if (!rc) return;
    save('settings', rc);
    $('#ruleTxt', app).textContent = testRule().repeat === 'none' ? 'Keine Wiederholung' : ruleLabel().replace(/^./, c => c.toUpperCase());
    toast('Gespeichert ✓');
  });
  $('#reload', app).addEventListener('click', async () => { await flush(); await load(); toast('Daten neu geladen ✓'); });
  $('#export', app).addEventListener('click', () => {
    const { units, words, sessions, attempts, settings } = data;
    const blob = new Blob([JSON.stringify({ exportiert_am: new Date().toISOString(), konto: email || 'demo', bereiche: units, vokabeln: words, lerneinheiten: sessions, antworten: attempts, einstellungen: settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vokabeln-daten-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const doWipe = async (all) => {
    const ok = await dialog({
      title: all ? 'Alle Daten löschen?' : 'Lernergebnisse löschen?',
      text: all ? 'Alle Bereiche, Vokabeln, Lernergebnisse und Einstellungen der Familie werden endgültig gelöscht. Die Konten bleiben bestehen.'
        : 'Alle Antworten und Lerneinheiten werden endgültig gelöscht. Bereiche und Vokabeln bleiben erhalten.',
      fields: [{ name: 'confirm', label: 'Zur Bestätigung LÖSCHEN eintippen' }],
      ok: 'Endgültig löschen', danger: true,
      onSubmit: v => (v.confirm.toUpperCase() === 'LÖSCHEN' ? null : 'Bitte genau LÖSCHEN eintippen.'),
    });
    if (!ok) return;
    try { await wipe(all); toast('Gelöscht ✓'); location.hash = '#/eltern'; }
    catch (e) { dialog({ title: 'Löschen fehlgeschlagen', text: e.message, cancel: null }); }
  };
  $('#wipeResults', app).addEventListener('click', () => doWipe(false));
  $('#wipeAll', app).addEventListener('click', () => doWipe(true));
  $('#reset', app)?.addEventListener('click', async () => {
    if (await dialog({ title: 'Demo zurücksetzen?', text: 'Alle Demo-Daten auf diesem Gerät werden neu erzeugt.', ok: 'Zurücksetzen', danger: true })) {
      resetDemo(); await load(); location.hash = '#/eltern';
    }
  });
  $('#logout', app)?.addEventListener('click', logoutDialog);
  $('#pw', app)?.addEventListener('click', passwordDialog);
  bindInstall(app);
}

/** Ungespeicherter Import in Arbeit? (Dann kein automatisches Neuladen.) */
export const hasUnsavedWork = () => !!(imp.text.trim() || imp.rows);
