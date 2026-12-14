// Datenhaltung: Supabase online, mit lokalem Zwischenspeicher und
// Warteschlange (Outbox), damit Lernen auch bei wackligem WLAN klappt.
// Ohne Zugangsdaten in config.js läuft alles im Demo-Modus nur lokal.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { nowIso, uuid } from './util.js';

// Demo-Modus: ohne Zugangsdaten oder mit ?demo in der Adresse (Beispieldaten, nur lokal).
export const DEMO = !SUPABASE_URL || !SUPABASE_KEY || new URLSearchParams(location.search).has('demo');

const CACHE = 'vok-cache-v1';
const OUTBOX = 'vok-outbox-v1';
const DEMOKEY = 'vok-demo-v1';
const TABLES = ['units', 'words', 'sessions', 'attempts'];

// role: 'parent' | 'child' | null (Konto keiner Familie zugeordnet) | 'demo'
export const data = { units: [], words: [], sessions: [], attempts: [], settings: {}, role: null };

let sb = null;
let user = null;
let outbox = readJson(OUTBOX, []);
let flushing = false;
export const status = { offline: false, pending: () => outbox.length };

const statusListeners = new Set();
export const onStatus = fn => statusListeners.add(fn);
const emitStatus = () => statusListeners.forEach(fn => fn());

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
const writeJson = (key, val) => localStorage.setItem(key, JSON.stringify(val));

export async function init() {
  if (DEMO) return;
  // Bibliothek liegt im Projekt (vendor/), damit nichts von fremden Servern geladen wird.
  if (!window.supabase) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/supabase.js';
      s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const { createClient } = window.supabase;
  sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  window.addEventListener('online', () => flush());
}

export async function currentUser() {
  if (DEMO) return { id: 'demo', email: 'demo' };
  const { data: { session } } = await sb.auth.getSession();
  user = session?.user ?? null;
  return user;
}

export const currentEmail = () => user?.email ?? '';

/** Eigenes Passwort ändern (aktuelles Passwort wird zur Sicherheit geprüft). */
export async function changePassword(current, next) {
  const { error: wrong } = await sb.auth.signInWithPassword({ email: user.email, password: current });
  if (wrong) throw new Error(/invalid/i.test(wrong.message) ? 'Das aktuelle Passwort stimmt nicht.' : wrong.message);
  const { error } = await sb.auth.updateUser({ password: next });
  if (!error) return;
  if (/different/i.test(error.message)) throw new Error('Das neue Passwort muss sich vom alten unterscheiden.');
  if (/weak|short|at least/i.test(error.message)) throw new Error('Das neue Passwort ist zu schwach. Bitte länger wählen.');
  throw error;
}

export async function login(email, password) {
  const { data: d, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  user = d.user;
}

export async function logout() {
  if (!DEMO) await sb.auth.signOut();
  for (const k of [CACHE, OUTBOX]) localStorage.removeItem(k);
  outbox = [];
}

async function fetchAll(table) {
  const rows = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data: r, error } = await sb.from(table).select('*').order('created_at').range(from, from + size - 1);
    if (error) throw error;
    rows.push(...r);
    if (r.length < size) break;
  }
  return rows;
}

/** Lädt alle Daten neu (vorher werden ausstehende Änderungen gesendet). */
export async function load() {
  if (DEMO) {
    const saved = readJson(DEMOKEY, null);
    Object.assign(data, saved || (await import('./demo.js')).demoData());
    data.role = 'demo';
    writeJson(DEMOKEY, data);
    return;
  }
  try {
    await flush();
    const one = q => q.then(r => { if (r.error) throw r.error; return r.data[0] || null; });
    const [units, words, sessions, attempts, settings, member] = await Promise.all([
      ...TABLES.map(fetchAll),
      one(sb.from('family_settings').select('*')),
      one(sb.from('family_members').select('role').eq('user_id', user.id)),
    ]);
    Object.assign(data, { units, words, sessions, attempts, settings: settings || {}, role: member?.role ?? null });
    for (const op of outbox) applyLocal(op);
    setOffline(false);
    writeJson(CACHE, data);
  } catch (e) {
    console.warn('Laden fehlgeschlagen, nutze Zwischenspeicher', e);
    Object.assign(data, readJson(CACHE, data));
    setOffline(true);
  }
}

function setOffline(v) {
  if (status.offline !== v) { status.offline = v; emitStatus(); }
}

// ---------- Schreiben ----------

/** Neue oder geänderte Zeilen speichern (ganze Zeilen, mit id). */
export function save(table, rows) {
  rows = (Array.isArray(rows) ? rows : [rows]).map(r => ({ created_at: nowIso(), ...r }));
  if (table === 'settings') rows = [{ ...data.settings, ...rows[0] }];
  // Antworten werden nur hinzugefügt (die Datenbank erlaubt dort kein Ändern).
  queue({ t: table === 'attempts' ? 'insert' : 'upsert', table, rows });
}

export function remove(table, id) {
  queue({ t: 'delete', table, id });
}

export const newId = uuid;

function queue(op) {
  applyLocal(op);
  if (DEMO) { writeJson(DEMOKEY, data); return; }
  // Laufende Lerneinheit: nur den letzten Stand der Sitzung senden.
  if (op.t === 'upsert' && op.table === 'sessions' && op.rows.length === 1) {
    const prev = outbox.find(o => !o.sent && o.t === 'upsert' && o.table === 'sessions' && o.rows[0].id === op.rows[0].id);
    if (prev) { prev.rows = op.rows; persist(); flush(); return; }
  }
  outbox.push(op);
  persist();
  flush();
}

function persist() {
  writeJson(OUTBOX, outbox);
  writeJson(CACHE, data);
  emitStatus();
}

function applyLocal(op) {
  if (op.table === 'settings') {
    if (op.t === 'upsert') data.settings = { ...data.settings, ...op.rows[0] };
    return;
  }
  if (op.t === 'upsert' || op.t === 'insert') {
    const list = data[op.table];
    for (const r of op.rows) {
      const i = list.findIndex(x => x.id === r.id);
      if (i >= 0) list[i] = { ...list[i], ...r }; else list.push({ ...r });
    }
  } else if (op.t === 'delete') {
    data[op.table] = data[op.table].filter(x => x.id !== op.id);
    if (op.table === 'units') {
      data.words = data.words.filter(w => w.unit_id !== op.id);
      data.attempts = data.attempts.filter(a => a.unit_id !== op.id);
    }
    if (op.table === 'words') data.attempts = data.attempts.filter(a => a.word_id !== op.id);
  }
}

const isNetworkError = e => !navigator.onLine || /fetch|network|load failed|timeout/i.test(`${e?.message} ${e?.details}`);

export async function flush() {
  if (DEMO || flushing || !outbox.length) return;
  flushing = true;
  try {
    while (outbox.length) {
      const op = outbox[0];
      op.sent = true;
      let error;
      try {
        const q = sb.from(op.table === 'settings' ? 'family_settings' : op.table);
        const res = op.t === 'delete' ? await q.delete().eq('id', op.id)
          : op.t === 'insert' ? await q.insert(op.rows)
          : await q.upsert(op.rows);
        error = res.error;
      } catch (e) { error = e; }
      if (error) {
        if (isNetworkError(error)) { op.sent = false; setOffline(true); break; }
        console.warn('Änderung vom Server abgelehnt und verworfen', op, error);
      }
      outbox.shift();
      writeJson(OUTBOX, outbox);
      setOffline(false);
    }
  } finally {
    flushing = false;
    emitStatus();
  }
}

/** Löscht Lernergebnisse (all=false) oder alle Daten der Familie (all=true). Nur Eltern. */
export async function wipe(all) {
  if (DEMO) {
    Object.assign(data, { sessions: [], attempts: [] }, all ? { units: [], words: [], settings: {} } : {});
    writeJson(DEMOKEY, data);
    return;
  }
  if (!navigator.onLine) throw new Error('Dafür wird eine Internetverbindung gebraucht.');
  await flush();
  const NONE = '00000000-0000-0000-0000-000000000000';
  const del = async (table, col = 'id') => {
    const { error } = await sb.from(table).delete().neq(col, NONE);
    if (error) throw error;
  };
  await del('attempts');
  await del('sessions');
  if (all) { await del('units'); await del('family_settings', 'family_id'); }
  await load();
}

export function resetDemo() {
  localStorage.removeItem(DEMOKEY);
}
