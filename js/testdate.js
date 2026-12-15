// Termin-Dialog für den Vokabeltest – wie in einer Kalender-App: Datum + „Wiederholen“.
import { testRule, isOccurrence, nextTestDate, ruleLabel } from './stats.js';
import { esc, fmtTestDay, dayKey } from './util.js';

const REPEATS = ['weekly', 'biweekly', 'monthly'];

/**
 * opts: { title, name?: string (zeigt Namensfeld), date?: 'YYYY-MM-DD', ruleOnly?: bool }
 * → Promise<{ name, date, choice } | null>
 *   choice: 'weekly' | 'biweekly' | 'monthly' | 'none' (Wiederholung aus) | 'keep' (nur dieser Termin)
 */
export function testDialog({ title, name = null, date, ruleOnly = false }) {
  const rule = testRule();
  const hasRule = rule.repeat !== 'none';
  let current = date ?? (nextTestDate(rule) || dayKey(new Date()));

  const preset = key => {
    if (!key) return 'keep';
    if (isOccurrence(key, rule)) return rule.repeat;
    if (ruleOnly) return hasRule ? rule.repeat : 'none';
    return hasRule ? 'keep' : 'none';
  };

  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'overlay';
    wrap.innerHTML = `
      <form class="dialog test-dialog" role="dialog" aria-modal="true">
        <h3>${esc(title)}</h3>
        ${name !== null ? `<label class="field"><span>Name des Bereichs</span><input name="name" value="${esc(name)}" autocomplete="off"></label>` : ''}
        <label class="field"><span>${ruleOnly ? 'Ein Testtag (z. B. der nächste)' : 'Datum des Vokabeltests'}</span>
          <input name="date" type="date" value="${esc(current || '')}"></label>
        ${ruleOnly ? '' : `<button type="button" class="link small" data-clear>Kein Test für diesen Bereich</button>`}
        <fieldset class="formats repeat" ${current ? '' : 'hidden'}>
          <legend>Wiederholen</legend>
          <div data-opts></div>
        </fieldset>
        <p class="muted small" data-info></p>
        <div class="row end">
          <button type="button" class="btn ghost" data-cancel>Abbrechen</button>
          <button type="submit" class="btn primary">Speichern</button>
        </div>
      </form>`;
    document.body.appendChild(wrap);
    const form = wrap.querySelector('form');
    const dateIn = form.elements.date;
    let choice = preset(current);
    let touched = false; // hat die Nutzerin selbst eine Wiederholung gewählt?

    const draw = () => {
      const key = dateIn.value;
      const fs = form.querySelector('.repeat');
      fs.hidden = !key;
      const info = form.querySelector('[data-info]');
      if (!key) {
        info.textContent = ruleOnly ? '' : 'Dieser Bereich bekommt keinen Testtermin.';
        return;
      }
      const opts = [
        ...REPEATS.map(r => [r, ruleLabel({ repeat: r, anchor: key }).replace(/^./, c => c.toUpperCase())]),
        ...(!ruleOnly && hasRule ? [['keep', `Nur dieser Termin (Wiederholung bleibt: ${ruleLabel(rule)})`]] : []),
        ['none', ruleOnly ? 'Keine Wiederholung' : 'Einmalig – keine Wiederholung mehr'],
      ];
      if (!touched || !opts.some(([v]) => v === choice)) choice = preset(key);
      form.querySelector('[data-opts]').innerHTML = opts.map(([v, l]) =>
        `<label><input type="radio" name="repeat" value="${v}" ${v === choice ? 'checked' : ''}> ${esc(l)}</label>`).join('');
      form.querySelectorAll('input[name=repeat]').forEach(r => r.addEventListener('change', () => { choice = r.value; touched = true; drawInfo(); }));
      drawInfo();
    };
    const drawInfo = () => {
      const key = dateIn.value;
      const info = form.querySelector('[data-info]');
      if (!key) return;
      const t = fmtTestDay(key);
      const when = t === 'heute' || t === 'morgen' ? t : `am ${t}`;
      if (REPEATS.includes(choice)) {
        info.textContent = `${ruleOnly ? '' : `Test ${when} – `}${ruleOnly ? 'N' : 'n'}eue Bereiche bekommen automatisch den nächsten Termin.`;
      } else if (choice === 'keep') {
        info.textContent = `Nur dieser Bereich wird ${when} abgefragt, z. B. wegen Ferien. Die Wiederholung bleibt unverändert.`;
      } else {
        info.textContent = ruleOnly ? 'Neue Bereiche bekommen keinen Testtermin automatisch.' : `Test ${when} – danach bekommen neue Bereiche keinen Termin mehr automatisch.`;
      }
    };

    const close = v => { wrap.remove(); resolve(v); };
    dateIn.addEventListener('input', draw);
    dateIn.addEventListener('change', draw);
    form.querySelector('[data-clear]')?.addEventListener('click', () => { dateIn.value = ''; draw(); });
    form.querySelector('[data-cancel]').addEventListener('click', () => close(null));
    wrap.addEventListener('click', e => { if (e.target === wrap) close(null); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const nm = form.elements.name ? form.elements.name.value.trim() : null;
      if (form.elements.name && !nm) { form.elements.name.focus(); return; }
      const d = dateIn.value || null;
      if (ruleOnly && !d && choice !== 'none') { dateIn.focus(); return; }
      close({ name: nm, date: d, choice: d ? choice : 'keep' });
    });
    draw();
    (form.elements.name || dateIn).focus();
  });
}

/** Ergebnis anwenden: Regel der Familie aktualisieren (Termin des Bereichs speichert der Aufrufer). */
export function ruleChange(result) {
  if (!result || !result.date && result.choice !== 'none') return null;
  if (REPEATS.includes(result.choice)) return { test_repeat: result.choice, test_anchor: result.date };
  if (result.choice === 'none') return { test_repeat: 'none' };
  return null;
}
