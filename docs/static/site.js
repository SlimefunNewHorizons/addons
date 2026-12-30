// Shared page behaviour: moving grid, fades and synthesized sounds. No external requests.
{
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Sounds are synthesized here in the style of a block game (no audio files) and only follow a click or key press.
let on = true, audio, hiss;
try { on = localStorage.sfSound !== 'off'; } catch {}
const ready = () => { if (!on) return false; audio ||= new AudioContext(); audio.resume(); return true; };
const env = (vol, t, len) => { const g = audio.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(audio.destination); return g; };
// A pitched note that slides from f to to.
const tone = (f, to, len, type = 'square', vol = .05, at = 0) => {
  if (!ready()) return;
  const t = audio.currentTime + at, o = audio.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.connect(env(vol, t, len)); o.start(t); o.stop(t + len);
};
// A burst of filtered noise: the grit in footsteps, blocks and water.
const grit = (f, len, vol, at = 0, q = 1, type = 'bandpass') => {
  if (!ready()) return;
  if (!hiss) { hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = audio.currentTime + at, s = audio.createBufferSource(), b = audio.createBiquadFilter();
  s.buffer = hiss; b.type = type; b.frequency.value = f * (.92 + Math.random() * .16); b.Q.value = q;
  s.connect(b).connect(env(vol, t, len)); s.start(t, Math.random() * .5); s.stop(t + len);
};
const orb = (f, at = 0, vol = .07) => { tone(f, f, .22, 'sine', vol, at); tone(f * 2.76, f * 2.76, .1, 'sine', vol * .35, at); };
window.sfx = {
  click: () => { grit(2600, .025, .6, 0, 2); tone(1250, 900, .03, 'square', .06); grit(1500, .02, .12, .07, 2); },
  toggle: up => { grit(2200, .02, .2, 0, 2); tone(up ? 660 : 440, up ? 700 : 400, .05, 'square', .03); },
  wood: () => { for (const [at, v] of [[0, .5], [.05, .22]]) { grit(520, .09, v, at, 2.5); tone(190, 95, .08, 'triangle', v * .5, at); } },
  stone: () => { for (const [at, v] of [[0, .45], [.045, .25], [.09, .12]]) grit(1700, .07, v, at, 1.1); tone(120, 60, .07, 'triangle', .16); },
  grass: () => { for (const [at, v] of [[0, .3], [.06, .2], [.11, .12]]) grit(3400, .07, v, at, .7); },
  metal: () => { grit(2900, .05, .25, 0, 3); for (const f of [523, 1190, 1840]) tone(f, f * .99, .3, 'sine', .035); },
  chest: () => { for (let i = 0; i < 7; i++) tone(150 + i * 22, 190 + i * 24, .05, 'sawtooth', .06, i * .038); grit(430, .1, .6, .27, 2); },
  water: () => { grit(700, .4, .2, 0, .8, 'lowpass'); for (let i = 0; i < 5; i++) tone(320 + Math.random() * 380, 800 + Math.random() * 500, .06, 'sine', .05, .05 + i * .06); tone(60, 58, .5, 'sawtooth', .035); },
  slime: () => { tone(130, 330, .1, 'sine', .28); grit(420, .12, .4, .02, 1.5, 'lowpass'); tone(380, 105, .15, 'sine', .22, .1); },
  power: () => { tone(70, 280, .3, 'sawtooth', .035); orb(660, .16); orb(990, .24); },
  robot: () => [700, 520, 880].forEach((f, i) => tone(f, f * 1.1, .06, 'square', .07, i * .08)),
  orb: () => orb(1100 + Math.random() * 500),
  done: () => [523, 659, 784, 1047].forEach((f, i) => orb(f, i * .08, .08)),
};
const btn = document.getElementById('sound');
const label = () => { btn.textContent = on ? 'Sound on' : 'Sound off'; btn.setAttribute('aria-pressed', on); };
label();
btn.onclick = () => { on = !on; label(); try { localStorage.sfSound = on ? 'on' : 'off'; } catch {} sfx.done(); };
// With a mouse, play on press: following a link would cut the sound off on release.
let pressed;
const press = e => {
  const a = e.target.closest('a,button,summary,.slot');
  if (!a || a === btn || a.dataset.quiet) return;
  /\/(download|releases)/.test(a.href || '') ? sfx.done() : a.matches('.slot') ? sfx.stone() : sfx.click();
};
addEventListener('pointerdown', e => { if (pressed = e.pointerType === 'mouse' && !e.button) press(e); });
addEventListener('click', e => { if (!pressed) press(e); pressed = false; });
addEventListener('change', e => { if (e.target.matches('input[type=checkbox]')) sfx.toggle(e.target.checked); else if (e.target.matches('select')) sfx.wood(); });
for (const p of document.querySelectorAll('pre')) {
  const b = Object.assign(document.createElement('button'), { className: 'copy', type: 'button', textContent: 'Copy' }), text = p.textContent;
  b.onclick = () => navigator.clipboard.writeText(text).then(() => { sfx.orb(); b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); });
  p.prepend(b);
}

// Fades: only things still below the fold get hidden, so nothing depends on this script to be readable.
if (!still) {
  const seen = new IntersectionObserver(es => { let i = 0; for (const e of es) if (e.isIntersecting) {
    const el = e.target; seen.unobserve(el); el.style.transitionDelay = Math.min(i++, 6) * 60 + 'ms';
    el.classList.replace('pre', 'in'); setTimeout(() => { el.classList.remove('in'); el.style.transitionDelay = ''; }, 1500);
  } }, { rootMargin: '0px 0px -30px' });
  const below = [...document.querySelectorAll('[data-fade],.card,.guide>h2')].filter(el => el.getBoundingClientRect().top > innerHeight);
  for (const el of below) { el.classList.add('pre'); seen.observe(el); }
}

// Background: a slow drifting grid with power pulses that travel along its lines.
const c = document.getElementById('grid'), x = c && c.getContext('2d'), S = 56, TRAIL = 6, STEP = 42;
if (x) {
  let w = 0, h = 0, mx = -999, my = -999, last = 0, off = 0, raf = 0, inView = true, started = false;
  const greenCols = Array.from({ length: TRAIL }, (_, k) => `rgba(134,220,85,${(.32 - k * .05).toFixed(3)})`);
  const copperCols = Array.from({ length: TRAIL }, (_, k) => `rgba(238,154,92,${(.32 - k * .05).toFixed(3)})`);
  const pulses = Array.from({ length: 12 }, (_, i) => ({ v: i % 2, line: Math.random() * 40 | 0, p: Math.random(), s: .05 + Math.random() * .09, copper: i % 5 === 0 }));
  const draw = dt => {
    off = (off + dt * 9) % S; x.clearRect(0, 0, w, h);
    if (mx > 0) { x.fillStyle = 'rgba(134,220,85,.09)'; x.fillRect(Math.floor((mx - off) / S) * S + off, Math.floor((my - off) / S) * S + off, S, S); }
    x.strokeStyle = 'rgba(160,215,150,.1)'; x.lineWidth = 1; x.beginPath();
    for (let i = off - S; i < w; i += S) { x.moveTo(i, 0); x.lineTo(i, h); }
    for (let i = off - S; i < h; i += S) { x.moveTo(0, i); x.lineTo(w, i); }
    x.stroke();
    for (const q of pulses) {
      const len = q.v ? h : w, n = Math.max(1, Math.ceil((q.v ? w : h) / S));
      q.p += q.s * dt; if (q.p > 1.15) { q.p = -.05; q.line = Math.random() * n | 0; }
      const at = (q.line % n) * S + off, pos = q.p * len, cols = q.copper ? copperCols : greenCols;
      for (let k = 0; k < TRAIL; k++) { x.fillStyle = cols[k]; const z = pos - k * 10; q.v ? x.fillRect(at - 2, z, 4, 6) : x.fillRect(z, at - 2, 6, 4); }
    }
  };
  const size = () => {
    if (innerWidth === w && innerHeight === h) return;
    w = innerWidth; h = innerHeight; c.width = w; c.height = h; draw(0);
  };
  addEventListener('resize', size, { passive: true }); size();
  if (!still) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } }, { passive: true });
    const loop = t => {
      raf = 0;
      if (document.hidden || !inView) return;
      if (t - last >= STEP) { draw(Math.min((t - last) / 1000, .1)); last = t; }
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      if (!started) return;
      if (document.hidden || !inView) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
      else if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    document.addEventListener('visibilitychange', sync);
    new IntersectionObserver(es => { inView = es.at(-1).isIntersecting; sync(); }).observe(c);
    const kick = () => {
      const go = () => { started = true; sync(); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
    };
    if (document.readyState === 'complete') kick(); else addEventListener('load', kick, { once: true });
  }
}
}
