// Kleine Effekte: Töne (ohne Audiodateien) und Konfetti.
const prefs = () => JSON.parse(localStorage.getItem('vok-prefs') || '{}');
export const soundOn = () => prefs().sound !== false;
export function setSound(on) {
  const p = prefs(); p.sound = on; localStorage.setItem('vok-prefs', JSON.stringify(p));
}

let ctx;
const SEQ = {
  good: [[660, 0, 0.09], [990, 0.08, 0.16]],
  bad: [[260, 0, 0.12], [196, 0.1, 0.2]],
  done: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.32]],
  tap: [[520, 0, 0.05]],
};

export function tone(kind) {
  if (!soundOn()) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    for (const [f, t, d] of SEQ[kind] || []) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === 'bad' ? 'triangle' : 'sine';
      o.frequency.value = f;
      const s = ctx.currentTime + t;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.06 : 0.16, s + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, s + d);
      o.connect(g).connect(ctx.destination);
      o.start(s);
      o.stop(s + d + 0.03);
    }
  } catch { /* Ton ist nur Beiwerk */ }
}

export function vibrate(ms) {
  if (soundOn() && navigator.vibrate) navigator.vibrate(ms);
}

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = (c.width = innerWidth * dpr), H = (c.height = innerHeight * dpr);
  const g = c.getContext('2d');
  const colors = ['#5b4cf5', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#facc15'];
  const parts = Array.from({ length: 140 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
    vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 20 - 8) * dpr,
    r: (4 + Math.random() * 5) * dpr, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  const frame = now => {
    const t = now - start;
    g.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.55 * dpr; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c;
      g.globalAlpha = Math.max(0, 1 - t / 2600);
      g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore();
    }
    if (t < 2600) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}
