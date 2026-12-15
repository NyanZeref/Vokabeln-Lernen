import { data } from './store.js';
import { dayKey, addDays, daysUntil } from './util.js';

// Wiederholung mit Abstand (Karteikasten): Stufe → Tage bis zur nächsten Wiederholung.
// Stufe 0 = zuletzt falsch (morgen wieder), dann 1, 3, 7, 14, 30 Tage.
const INTERVALS = [1, 1, 3, 7, 14, 30];

/**
 * Map word_id → {total, wrong, hist:[bool…], lastAt, level, day} (chronologisch).
 * level/day: Karteikasten-Stufe. Pro Tag zählt die erste Antwort; ein Fehler am selben Tag setzt zurück.
 */
export function wordStats() {
  const m = new Map();
  const atts = [...data.attempts].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  for (const a of atts) {
    let s = m.get(a.word_id);
    if (!s) { s = { total: 0, wrong: 0, hist: [], lastAt: null, level: 0, day: null }; m.set(a.word_id, s); }
    const day = dayKey(a.created_at);
    if (day !== s.day) { s.level = a.correct ? Math.min(s.level + 1, INTERVALS.length - 1) : 0; s.day = day; }
    else if (!a.correct) s.level = 0;
    s.total++;
    if (!a.correct) s.wrong++;
    s.hist.push(a.correct);
    s.lastAt = a.created_at;
  }
  return m;
}

/** "Sitzt": zuletzt richtig – und falls es je Fehler gab, die letzten zwei Male richtig. */
export function isKnown(s) {
  if (!s || !s.hist.length) return false;
  const h = s.hist;
  if (!h[h.length - 1]) return false;
  return s.wrong === 0 || (h.length >= 2 && h[h.length - 2]);
}

export const isWeak = s => !!s && s.wrong > 0 && !isKnown(s);

export function weakWords(stats = wordStats()) {
  return data.words.filter(w => isWeak(stats.get(w.id)));
}

export function unitProgress(unitId, stats = wordStats()) {
  const words = data.words.filter(w => w.unit_id === unitId);
  const known = words.filter(w => isKnown(stats.get(w.id))).length;
  return { total: words.length, known };
}

/** Tage in Folge mit Übung (heute oder gestern muss dabei sein). */
export function streak() {
  const days = new Set(data.attempts.map(a => dayKey(a.created_at)));
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const sessionMs = s => Math.min(new Date(s.ended_at) - new Date(s.started_at), 2 * 3600e3);

/** Werte für die letzten n Tage: [{key, date, correct, wrong, ms}] */
export function daily(n = 14) {
  const out = [];
  const idx = new Map();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i);
    const row = { key: dayKey(d), date: d, correct: 0, wrong: 0, ms: 0 };
    idx.set(row.key, row); out.push(row);
  }
  for (const a of data.attempts) {
    const r = idx.get(dayKey(a.created_at));
    if (r) a.correct ? r.correct++ : r.wrong++;
  }
  for (const s of data.sessions) {
    const r = idx.get(dayKey(s.started_at));
    if (r) r.ms += sessionMs(s);
  }
  return out;
}

/** Tagesziel: so viele Antworten pro Tag. */
export const DAILY_GOAL = 20;

/** Antworten von heute (alle Kinderkonten der Familie). */
export function todayCount() {
  const k = dayKey(new Date());
  return data.attempts.filter(a => dayKey(a.created_at) === k).length;
}

// ---------- Wiederholung mit Abstand ----------

/** Tag, an dem das Wort wieder dran ist ('YYYY-MM-DD'), oder null, wenn nie geübt. */
export const dueDay = s => (s && s.day ? addDays(s.day, INTERVALS[s.level]) : null);

export const isDue = s => { const d = dueDay(s); return !!d && d <= dayKey(new Date()); };

export function dueWords(stats = wordStats()) {
  return data.words.filter(w => isDue(stats.get(w.id)));
}

// ---------- Vokabeltest ----------

/** Fester Testtag der Familie: 1 = Montag … 5 = Freitag, 0 = keiner. Standard: Donnerstag. */
export const testWeekday = () => data.settings.test_weekday ?? 4;

/** Nächster Testtag nach heute ('YYYY-MM-DD') oder null. */
export function nextTestDate(weekday = testWeekday()) {
  if (!weekday) return null;
  const d = new Date(); d.setHours(12, 0, 0, 0);
  do d.setDate(d.getDate() + 1); while (d.getDay() !== weekday);
  return dayKey(d);
}

/** Nächster anstehender Test: {date, days, units} oder null. */
export function upcomingTest() {
  const today = dayKey(new Date());
  const units = data.units.filter(u => u.test_date && u.test_date >= today);
  if (!units.length) return null;
  const date = units.map(u => u.test_date).sort()[0];
  return { date, days: daysUntil(date), units: units.filter(u => u.test_date === date) };
}
