import { levenshtein } from './util.js';

// Artikel/Füllwörter am Anfang, die beim Vergleich nicht zählen.
const LEAD = /^(?:(?:the|a|an|to|der|die|das|ein|eine|einen|einem|einer|sich|etw|jdn|jdm|sb|sth)\s+)+/;

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’‘`´]/g, "'")
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\b(etw|jdn|jdm|jds|sb|sth|so)\./g, '$1')
    .replace(/[.!?¡¿"„“”…]/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Alle akzeptierten Schreibweisen einer Lösung (normalisiert). */
export function variants(target) {
  const out = new Set();
  const t = String(target || '').trim();
  const isSentence = /[?!.]$/.test(t);
  const splitter = isSentence ? /[;/]|\s+(?:or|oder)\s+/i : /[,;/]|\s+(?:or|oder)\s+/i;
  for (const raw of [t, ...t.split(splitter)]) {
    const p = raw.trim();
    if (!p) continue;
    const keep = p.replace(/[()[\]]/g, '');
    const drop = p.replace(/\([^)]*\)|\[[^\]]*\]/g, '');
    for (const v of [keep, drop]) {
      const n = norm(v);
      if (n) { out.add(n); out.add(n.replace(LEAD, '')); }
    }
  }
  out.delete('');
  return [...out];
}

/** Prüft eine getippte Antwort. → {ok, almost} */
export function checkAnswer(answer, target, tolerance = true) {
  const a = norm(answer);
  if (!a) return { ok: false };
  const a2 = a.replace(LEAD, '');
  const vs = variants(target);
  if (vs.includes(a) || vs.includes(a2)) return { ok: true };
  if (tolerance) {
    for (const v of vs) {
      const L = v.length;
      const d = Math.min(levenshtein(a, v), levenshtein(a2, v));
      if ((L >= 4 && d <= 1) || (L >= 8 && d <= 2)) return { ok: true, almost: true };
    }
  }
  return { ok: false };
}

// ---------- Import: Text aus Foto/Liste in Vokabelpaare zerlegen ----------

const SEP = /\t|\s+[-–—=:]\s+|\s*=\s*|\s*;\s*|\s{3,}/;

function cleanLine(l) {
  return l
    .replace(/^\s*(?:\d+[.)]|[•·*▪◦-])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitLine(line) {
  const raw = line.replace(/^\s*(?:\d+[.)]|[•·*▪◦])\s*/, '').trim();
  const m = raw.match(SEP);
  if (m && m.index > 0) {
    const en = raw.slice(0, m.index).replace(/\[[^\]]*\]/g, '');
    const de = raw.slice(m.index + m[0].length).replace(/\[[^\]]*\]/g, '');
    return { en: cleanLine(en), de: cleanLine(de) };
  }
  // Lautschrift wie "apple [ˈæpl] Apfel" trennt Englisch und Deutsch.
  const ipa = raw.match(/^(.*?)\s*\[[^\]]*\]\s*(.+)$/);
  if (ipa) return { en: cleanLine(ipa[1]), de: cleanLine(ipa[2]) };
  return { en: cleanLine(raw), de: '' };
}

export function detectFormat(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return 'line';
  const withSep = lines.filter(l => SEP.test(l) || /\[[^\]]*\]\s*\S/.test(l)).length;
  return withSep >= lines.length / 2 ? 'line' : 'alternate';
}

/** format: 'line' | 'alternate' | 'blocks' → [{en, de}] */
export function parseVocab(text, format) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (format === 'line') return lines.map(splitLine).filter(p => p.en || p.de);
  const clean = lines.map(l => cleanLine(l.replace(/\[[^\]]*\]/g, ''))).filter(Boolean);
  const pairs = [];
  if (format === 'alternate') {
    for (let i = 0; i < clean.length; i += 2) pairs.push({ en: clean[i], de: clean[i + 1] || '' });
  } else {
    const half = Math.ceil(clean.length / 2);
    for (let i = 0; i < half; i++) pairs.push({ en: clean[i], de: clean[half + i] || '' });
  }
  return pairs;
}
