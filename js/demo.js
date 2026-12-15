// Beispieldaten für den Demo-Modus (ohne Supabase).
import { uuid, dayKey } from './util.js';

const UNITS = [
  ['Woche 48 – At school', [
    ['classroom', 'Klassenzimmer'], ['pencil case', 'Federmäppchen'], ['timetable', 'Stundenplan'],
    ['homework', 'Hausaufgaben'], ['to explain', 'erklären'], ['break', 'Pause'], ['subject', 'Schulfach'],
    ['teacher', 'Lehrer, Lehrerin'],
  ]],
  ['Woche 49 – Food and drinks', [
    ['apple', 'Apfel'], ['bread', 'Brot'], ['cheese', 'Käse'], ['vegetables', 'Gemüse'],
    ['to be hungry', 'hungrig sein, Hunger haben'], ['breakfast', 'Frühstück'], ['knife', 'Messer'],
    ['delicious', 'lecker'], ['glass of water', 'Glas Wasser'],
  ]],
  ['Woche 50 – Free time', [
    ['to go swimming', 'schwimmen gehen'], ['football', 'Fußball'], ['hobby', 'Hobby'],
    ['to meet friends', 'Freunde treffen'], ['weekend', 'Wochenende'], ['exciting', 'aufregend, spannend'],
    ['to ride a bike', 'Fahrrad fahren'],
  ]],
];

export function demoData() {
  const data = { units: [], words: [], sessions: [], attempts: [], settings: { child_name: 'Lea', typo_tolerance: true, test_repeat: 'weekly', test_anchor: '2026-01-01' } };
  const now = Date.now();
  UNITS.forEach(([name, words], ui) => {
    const unit = { id: uuid(), name, created_at: new Date(now - (UNITS.length - ui) * 7 * 864e5).toISOString() };
    if (ui === UNITS.length - 1) {
      // Neuester Bereich: Test am nächsten Donnerstag
      const t = new Date(); t.setHours(12, 0, 0, 0);
      do t.setDate(t.getDate() + 1); while (t.getDay() !== 4);
      unit.test_date = dayKey(t);
    }
    data.units.push(unit);
    for (const [en, de] of words) data.words.push({ id: uuid(), unit_id: unit.id, en, de, created_at: unit.created_at });
  });
  // Ein paar Lerneinheiten in den letzten Tagen, damit die Elternansicht etwas zeigt.
  const plan = [[12, 0], [10, 1], [9, 0], [6, 1], [5, 1], [3, 2], [2, 2], [1, 1], [0, 2]];
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (const [daysAgo, ui] of plan) {
    const unit = data.units[ui];
    const words = data.words.filter(w => w.unit_id === unit.id);
    const start = now - daysAgo * 864e5 - (2 + rnd() * 4) * 36e5;
    const session = {
      id: uuid(), unit_names: unit.name, mode: ['card', 'mc', 'type', 'mix'][Math.floor(rnd() * 4)],
      direction: 'en-de', started_at: new Date(start).toISOString(), total: words.length,
      correct: 0, wrong: 0, finished: true, created_at: new Date(start).toISOString(),
    };
    let t = start;
    for (const w of words) {
      const hard = /hungry|exciting|explain|vegetables/.test(w.en);
      const ok = rnd() > (hard ? 0.55 : 0.15);
      t += (20 + rnd() * 30) * 1000;
      data.attempts.push({ id: uuid(), session_id: session.id, word_id: w.id, unit_id: unit.id, mode: 'type', direction: 'en-de', correct: ok, answer: null, created_at: new Date(t).toISOString() });
      ok ? session.correct++ : session.wrong++;
    }
    session.ended_at = new Date(t).toISOString();
    data.sessions.push(session);
  }
  return data;
}
