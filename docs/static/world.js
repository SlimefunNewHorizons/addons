// A world of floating islands, one per addon. Scenes live in world-scenes.js; names and items come from islands.json.
import * as T from './three.min.js';
import scenes from './world-scenes.js';
const $ = id => document.getElementById(id), stage = $('world'), canvas = stage.querySelector('canvas'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const saved = k => { try { return new Set(JSON.parse(localStorage[k] || '[]')); } catch { return new Set(); } }, keep = (k, s) => { try { localStorage[k] = JSON.stringify([...s]); } catch {} };
const room = () => stage.style.setProperty('--h', document.querySelector('header').offsetHeight + 'px'); room(); addEventListener('resize', room);
let gl, D;
try { D = await fetch('islands.json').then(r => r.json()); } catch {}
const hasHardwareWebGL = () => {
  try {
    const test = document.createElement('canvas');
    const ctx = test.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) || test.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!ctx) return false;
    const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const r = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|softpipe|software|basic render driver|mesa offscreen/i.test(r)) return false;
    }
    return true;
  } catch { return false; }
};
const fallback = () => {
  stage.classList.add('nogl');
  $('wscore').textContent = D ? `3D map unavailable on this browser — browse all ${D.islands.length} addon islands below.` : '3D map unavailable on this browser — browse all addons in the list below.';
  if (D && D.islands && !$('wfallback')) {
    const grid = document.createElement('div');
    grid.id = 'wfallback';
    grid.className = 'grid wfb';
    grid.innerHTML = D.islands.map(o => `<a class="card panel wfc" href="addon/${esc(o.s)}.html"><b>${esc(o.n)}</b><span class="meta">${esc(o.c)}</span><p>${esc(o.t)}</p></a>`).join('');
    stage.append(grid);
  }
  for (const a of document.querySelectorAll('section .tags a.tag[href^="#"]')) a.setAttribute('href', 'addon/' + a.getAttribute('href').slice(1) + '.html');
};
if (D && hasHardwareWebGL()) {
  try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch {}
}
if (gl && D) start(); else fallback();

function start() {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, .5, 700);
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // One pixel texture for every block, tinted per box
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  for (let i = 0; i < 256; i++) { const edge = i % 16 < 1 || i % 16 > 14 || i < 16 || i > 239, v = 255 * ((edge ? .8 : .93) + rnd() * .07) | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i % 16, i >> 4, 1, 1); }
  const skin = new T.CanvasTexture(c); skin.magFilter = T.NearestFilter; skin.colorSpace = T.SRGBColorSpace; skin.anisotropy = 4;
  const cube = new T.BoxGeometry(1, 1, 1), mats = [new T.MeshLambertMaterial({ map: skin }), new T.MeshBasicMaterial({ map: skin }), new T.MeshLambertMaterial({ color: '#fff', transparent: true, opacity: .42, depthWrite: false })];
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3(), col = new T.Color();
  const pack = (boxes, into) => [0, 1, 2].forEach(k => {
    const l = boxes.filter(b => b[7] === k); if (!l.length) return;
    const m = new T.InstancedMesh(cube, mats[k], l.length);
    l.forEach((b, i) => { m.setMatrixAt(i, m4.compose(va.set(b[0], b[1] + b[4] / 2, b[2]), q0, vb.set(b[3], b[4], b[5]))); m.setColorAt(i, col.set(b[6])); });
    m.castShadow = k === 0; m.receiveShadow = k === 0; into.add(m);
  });
  let boxes = [], spins = [];
  const box = (x, y, z, w, h, d, color, kind = 0) => boxes.push([x, y, z, w, h, d, color, kind]);
  const spin = (x, y, z, speed, axis, draw) => { const outer = boxes; boxes = []; draw(); spins.push({ at: [x, y, z], speed, axis, boxes }); boxes = outer; };
  const S = scenes(box, spin, rnd);
  const GROUND = { grass: ['#6fb04a', '#7a5638'], dark: ['#4b7a45', '#5a4632'], sand: ['#e2cd97', '#b99a62'], snow: ['#eef5f4', '#9fb4bd'], nether: ['#8f3038', '#5a1f28'], end: ['#e3e5ae', '#b8b98a'], moon: ['#c3c8cc', '#8d949b'], stone: ['#a7b0a6', '#747d77'], wood: ['#c79c62', '#7a5638'], myc: ['#8d6f94', '#6a5140'], obs: ['#57477a', '#2b2140'], teal: ['#3fae9f', '#2c5a5e'] };

  // Layout: Slimefun in the middle, one archipelago per category around it
  const cats = [...new Set(D.islands.map(i => i.c))].map(name => ({ name, list: D.islands.filter(i => i.c === name && i.s !== 'slimefun6') })).filter(c => c.list.length);
  const isles = []; let R = 0;
  const place = (d, x, y, z, cat) => isles.push({ d, cat, x, y, z, phase: rnd() * 6.28, r: d.s === 'slimefun6' ? 6.6 : 4.7 });
  const core = D.islands.find(i => i.s === 'slimefun6'); place(core, 0, 2, 0, null);
  // Pack the groups as close to the middle as they fit, largest first
  const set = [{ x: 0, z: 0, r: 8 }];
  for (const c of [...cats].sort((a, b) => b.list.length - a.list.length)) {
    c.r = 7.1 * Math.sqrt(c.list.length) + 3;
    fit: for (let d = 0; ; d += 2) for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832 + .6, x = Math.sin(a) * d, z = Math.cos(a) * d; if (set.every(p => Math.hypot(p.x - x, p.z - z) >= p.r + c.r)) { c.x = x; c.z = z; break fit; } }
    set.push(c); R = Math.max(R, Math.hypot(c.x, c.z) + c.r);
    c.list.forEach((d, i) => { const r = 7.1 * Math.sqrt(i + .4), a = i * 2.39996 + c.r; place(d, c.x + Math.cos(a) * r, (rnd() - .5) * 6, c.z + Math.sin(a) * r, c); });
  }

  // Build the islands
  const spinning = [], steps = [], slimes = [], hidden = new Set(); while (hidden.size < 12) hidden.add(1 + rnd() * (isles.length - 1) | 0);
  isles.forEach((o, n) => {
    const g = o.g = new T.Group(); g.position.set(o.x, o.y, o.z); scene.add(g); boxes = []; spins = [];
    const [ground, draw] = S[o.d.s] || ['grass', () => {}];
    if (GROUND[ground]) {
      const [top, dirt] = GROUND[ground], cell = new Map(), lim = o.r, deep = 4;
      for (let y = 0; y <= deep; y++) for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (Math.hypot(a, b) + Math.sin(a * 1.7 + n) * .35 + Math.cos(b * 2.1 + n * 2) * .35 < lim - .4 - y * lim * .2 + (y ? rnd() * .5 - .25 : 0)) cell.set(`${a},${y},${b}`, [a, y, b]);
      const has = (a, y, b) => cell.has(`${a},${y},${b}`);
      for (const [a, y, b] of cell.values()) {
        if (!y) box(a, -.36, b, 1, .36, 1, col.set(top).multiplyScalar(.95 + ((a * 7 + b * 13 & 3) * .03)).getStyle());
        if (has(a + 1, y, b) && has(a - 1, y, b) && has(a, y, b + 1) && has(a, y, b - 1) && has(a, y + 1, b)) continue;
        box(a, y ? -y - 1 : -1, b, 1, y ? 1 : .64, 1, y > 1 ? '#7b827d' : dirt);
      }
    }
    draw(); pack(boxes, g);
    for (const s of spins) { const p = new T.Group(); p.position.set(...s.at); pack(s.boxes, p); g.add(p); spinning.push({ p, o, axis: s.axis, speed: s.speed }); }
    if (hidden.has(n)) {
      const a = rnd() * 6.28, p = new T.Group(); boxes = []; box(0, 0, 0, .7, .7, .7, '#a7f06a', 2); box(0, .12, 0, .4, .4, .4, '#5fae3c'); for (const e of [-.15, .15]) box(e, .4, .33, .12, .12, .06, '#17301f'); box(.04, .2, .33, .1, .07, .06, '#17301f');
      pack(boxes, p); p.position.set(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3); p.rotation.y = Math.PI / 2 - a; g.add(p); slimes.push({ p, o, id: slimes.length, x: p.position.x, z: p.position.z });
    }
    // Stepping stones to the nearest island placed before this one
    let near, best = 1e9; for (let i = o.cat ? 1 : 0; i < n; i++) { const e = isles[i], d = Math.hypot(e.x - o.x, e.z - o.z); if (e.cat === o.cat && d < best) { best = d; near = e; } }
    if (o.cat && !near) near = isles[0];
    if (near) { const d = Math.hypot(near.x - o.x, near.z - o.z), from = o.r / d, to = 1 - near.r / d, k = Math.max(1, Math.round(d * (to - from) / 1.7)); for (let i = 0; i <= k; i++) { const t = from + (to - from) * (i + .5) / (k + 1); if (i === k && k > 1) continue; steps.push([o.x + (near.x - o.x) * t, o.y + (near.y - o.y) * t - .7 - Math.sin(t * Math.PI) * .8, o.z + (near.z - o.z) * t, .9, .3, .9, k > 6 ? '#c9b98a' : '#a8b0a4', 0]); } }
  });
  pack(steps, scene);

  // Real item icons circle above each island
  const cells = [], total5 = D.islands.reduce((s, i) => s + i.i.length, 0), quad = new T.PlaneGeometry(1, 1), geo = new T.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const at = new Float32Array(total5 * 4), cellA = new Float32Array(total5 * 2); let k = 0;
  for (const o of isles) o.d.i.forEach((it, i, l) => { at.set([o.x, o.y + 5.6, o.z, i / l.length * 6.2832 + o.phase], k * 4); cellA.set([it[2] % 20, it[2] / 20 | 0], k * 2); k++; });
  geo.setAttribute('at', new T.InstancedBufferAttribute(at, 4)); geo.setAttribute('cell', new T.InstancedBufferAttribute(cellA, 2)); geo.instanceCount = total5;
  const atlas = new T.TextureLoader().load('static/islands.webp', () => gl.shadowMap.needsUpdate = true); atlas.magFilter = T.NearestFilter; atlas.minFilter = T.LinearFilter; atlas.generateMipmaps = false; atlas.colorSpace = T.SRGBColorSpace;
  const icons = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: { map: { value: atlas }, time: { value: 0 }, only: { value: new T.Vector3() }, rows: { value: D.rows } }, transparent: true,
    vertexShader: 'attribute vec4 at;attribute vec2 cell;uniform float time,rows;uniform vec3 only;varying vec2 v;void main(){float s=only.z>.5&&distance(only.xy,at.xz)>1.?0.:1.15;float a=at.w+time*.35;vec4 p=viewMatrix*vec4(at.xyz+vec3(cos(a)*2.6,sin(time*1.6+at.w*3.)*.18,sin(a)*2.6),1.);p.xy+=position.xy*s;v=vec2((cell.x+.03+uv.x*.94)/20.,1.-(cell.y+.03+(1.-uv.y)*.94)/rows);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform sampler2D map;varying vec2 v;void main(){vec4 c=texture2D(map,v);if(c.a<.4)discard;gl_FragColor=vec4(c.rgb,1.);\n#include <colorspace_fragment>\n}' })); icons.frustumCulled = false; scene.add(icons);

  // Clouds below, and a balloon that travels between the archipelagos
  const puffs = new T.Group(); boxes = []; for (let i = 0; i < 130; i++) { const a = rnd() * 6.28, r = 12 + Math.sqrt(rnd()) * (R + 60), y = -15 - rnd() * 14, w = 5 + rnd() * 9; for (let j = 0; j < 3; j++) box(Math.cos(a) * r + (rnd() - .5) * w, y + rnd() * 1.6, Math.sin(a) * r + (rnd() - .5) * w, w * (.5 + rnd() * .6), 1.6, w * (.4 + rnd() * .4), '#ffffff', 2); } pack(boxes, puffs); puffs.children.forEach(m => m.frustumCulled = false); scene.add(puffs);
  const balloon = new T.Group(); boxes = []; [[1.6, 0], [2.6, .8], [3, 1.6], [2.6, 2.6], [1.6, 3.4]].forEach(([w, y], i) => box(0, 3 + y, 0, w, .9, w, i % 2 ? '#f2f7e8' : '#86dc55')); box(0, 0, 0, 1.3, .8, 1.3, '#a5733f'); for (const a of [-.55, .55]) for (const b of [-.55, .55]) box(a, .8, b, .07, 2.3, .07, '#6b4a2b'); box(0, .7, 0, .7, .7, .7, '#a7f06a', 2); box(0, .85, 0, .4, .4, .4, '#5fae3c'); box(0, 2.6, 0, .4, .5, .4, '#ffb14a', 1); pack(boxes, balloon); scene.add(balloon);

  // Light: day and night
  const hemi = new T.HemisphereLight(), sun = new T.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0015; sun.shadow.normalBias = .03; Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 }); scene.add(hemi, sun, sun.target); scene.fog = new T.Fog('#fff', 60, 260);
  const sky = night => {
    stage.classList.toggle('night', night); $('wday').textContent = night ? 'Day' : 'Night';
    hemi.color.set(night ? '#7f9be0' : '#eaf7ff'); hemi.groundColor.set(night ? '#1c2a3a' : '#7a9a6a'); hemi.intensity = night ? 1.15 : 1.9;
    sun.color.set(night ? '#a9c0ff' : '#fff0cf'); sun.intensity = night ? .9 : 2.5; scene.fog.color.set(night ? '#14263a' : '#b9e2ee'); mats[2].opacity = night ? .34 : .5; gl.shadowMap.needsUpdate = true; draw();
  };

  // Camera: drag moves over the map, or turns around the island that is open
  const eye = { x: 0, y: 1, z: 0, d: 62, yaw: .5, pitch: .62 }, to = { ...eye }, MAX = R * 2.6; let open = null, tour = 0, time = 0, dirty = true;
  const seen = saved('sfIsles'), found = saved('sfSlimes');
  const labels = isles.map(o => { const e = Object.assign(document.createElement('span'), { textContent: o.d.n }); $('wl').append(e); return e; }), titles = cats.map(c => { const e = Object.assign(document.createElement('span'), { textContent: c.name, className: 'cat' }); $('wl').append(e); return e; });
  const score = () => { $('wscore').innerHTML = `<b>${seen.size}</b> of ${isles.length} islands visited, <b>${found.size}</b> of 12 lost slimes found`; };
  const SOUND = { 'Machines & Energy': 'power', 'Storage & Logistics': 'chest', 'Farming, Food & Nature': 'grass', 'Magic & Alchemy': 'orb', 'Combat & Warfare': 'metal', 'Drakes Suite': 'wood', 'Multiverse (by Chagui68)': 'robot', 'Server plugins': 'wood' };
  const show = (o, quiet) => {
    open = o; const d = o.d, n = isles.indexOf(o); seen.add(d.s); keep('sfIsles', seen); score();
    Object.assign(to, { x: o.x, y: o.y + 1.8, z: o.z, d: innerWidth < 760 ? 25 : 19, pitch: .5 }); if (!quiet) window.sfx?.[SOUND[d.c] || 'stone']();
    const pic = ([id, name, t]) => `<a class="wi" href="items.html#${encodeURIComponent(id)}"><i style="background-position:${t % 20 / .19}% ${(t / 20 | 0) / (D.rows - 1) * 100}%"></i>${esc(name)}</a>`;
    $('wp').innerHTML = `<button type="button" class="wx" aria-label="Close and see the whole map">×</button><p class="meta">${esc(d.c)}</p><h2>${esc(d.n)}</h2><p>${esc(d.t)}</p>${d.a ? `<p class="meta">By ${esc(d.a)}</p>` : ''}${d.i.length ? `<div class="wis">${d.i.map(pic).join('')}</div>` : ''}<div class="wb"><a class="btn" href="addon/${d.s}.html">Addon page</a>${d.k ? `<a class="btn alt" href="items.html?addon=${encodeURIComponent(d.w)}">${d.k === 1 ? 'Its item' : `All ${d.k.toLocaleString('en')} items`}</a>` : ''}</div><div class="wn"><button type="button" data-go="${(n + isles.length - 1) % isles.length}">Previous</button><button type="button" data-go="${(n + 1) % isles.length}">Next</button></div>`;
    $('wp').hidden = false; $('wp').scrollTop = 0; history.replaceState(null, '', '#' + d.s); if (still) Object.assign(eye, to); dirty = true; gl.shadowMap.needsUpdate = true;
  };
  const close = () => { if (!open) return; open = null; tour = 0; $('wtour').setAttribute('aria-pressed', false); $('wp').hidden = true; to.d = Math.max(to.d, 46); to.pitch = .66; history.replaceState(null, '', location.pathname); dirty = true; };
  $('wp').onclick = e => { if (e.target.closest('.wx')) close(); const b = e.target.closest('[data-go]'); if (b) { tour = 0; show(isles[b.dataset.go]); } };
  const find = v => { v = v.trim().toLowerCase(); return v && (isles.find(o => o.d.n.toLowerCase() === v) || isles.find(o => o.d.n.toLowerCase().startsWith(v)) || isles.find(o => (o.d.n + ' ' + o.d.t + ' ' + o.d.i.map(i => i[1]).join(' ')).toLowerCase().includes(v))); };
  $('wf').onsubmit = e => { e.preventDefault(); const o = find($('wq').value); $('wmsg').textContent = o || !$('wq').value ? '' : 'No island matches. Try another name.'; if (o) { show(o); $('wq').blur(); } };
  $('wq').oninput = e => { const o = isles.find(o => o.d.n === e.target.value); $('wmsg').textContent = ''; if (o) show(o); };
  $('wq').setAttribute('list', 'wlist'); $('wlist').innerHTML = isles.map(o => `<option value="${esc(o.d.n)}">`).join('');
  $('wc').innerHTML = '<option value="">Go to a group</option>' + cats.map((c, i) => `<option value="${i}">${esc(c.name)} (${c.list.length})</option>`).join('');
  $('wc').onchange = e => { const c = cats[e.target.value]; e.target.value = ''; if (c) { close(); Object.assign(to, { x: c.x, y: 0, z: c.z, d: c.r * 2.6 + 14, pitch: .78 }); if (still) Object.assign(eye, to); dirty = true; } };
  const surprise = () => { const l = isles.filter(o => !seen.has(o.d.s)); const p = l.length ? l : isles; return p[Math.random() * p.length | 0]; };
  $('wrand').onclick = () => { tour = 0; show(surprise()); };
  $('wtour').onclick = e => { tour = tour ? 0 : .01; e.currentTarget.setAttribute('aria-pressed', !!tour); };
  $('wday').onclick = () => { const n = !stage.classList.contains('night'); try { localStorage.sfNight = n ? 1 : ''; } catch {} sky(n); };
  const zoom = f => { to.d = Math.max(9, Math.min(MAX, to.d * f)); if (open && to.d > 44) close(); if (still) Object.assign(eye, to); dirty = true; };
  $('win').onclick = () => zoom(.7); $('wout').onclick = () => zoom(1.45); $('wall').onclick = () => { close(); Object.assign(to, { x: 0, y: 0, z: 0, d: R * 2.2, pitch: .85 }); if (still) Object.assign(eye, to); dirty = true; };

  const ptr = new Map(); let moved = 0, gap = 0, hover = null;
  const ray = new T.Raycaster(), ndc = new T.Vector2(), ball = new T.Sphere(), hitAt = new T.Vector3();
  const aim = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, cam); return ray.ray; };
  const nearest = (l, f) => { let best = null, bd = 1e9; for (const o of l) { f(o); if (ray.ray.intersectSphere(ball, hitAt)) { const d = hitAt.distanceTo(cam.position); if (d < bd) { bd = d; best = o; } } } return best; };
  const isleAt = () => nearest(isles, o => ball.set(ball.center.set(o.x, o.y + .8, o.z), o.r * .92)), slimeAt = () => eye.d < 60 ? nearest(slimes.filter(s => !found.has(s.id)), s => { s.p.getWorldPosition(ball.center); ball.center.y += .35; ball.radius = .85; }) : null;
  const pan = (dx, dy) => { const s = eye.d * .0016, cy = Math.cos(eye.yaw), sy = Math.sin(eye.yaw), lim = R; to.x = Math.max(-lim, Math.min(lim, to.x - (dx * cy + dy * sy) * s)); to.z = Math.max(-lim, Math.min(lim, to.z + (dx * sy - dy * cy) * s)); to.y += (0 - to.y) * .1; };
  canvas.onpointerdown = e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; gap = 0; canvas.setPointerCapture(e.pointerId); tour = 0; $('wtour').setAttribute('aria-pressed', false); };
  canvas.onpointermove = e => {
    const p = ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') { aim(e); hover = isleAt(); canvas.style.cursor = slimeAt() || hover ? 'pointer' : 'grab'; dirty = true; } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); dirty = true;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / g); gap = g; return; }
    if (open || e.shiftKey || e.buttons & 2) { to.yaw -= dx * .006; to.pitch = Math.max(.12, Math.min(1.35, to.pitch + dy * .005)); } else pan(dx, dy);
    if (still) Object.assign(eye, to);
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    const one = ptr.size === 1; ptr.delete(e.pointerId); if (!one || moved > 8 || e.type === 'pointercancel') return; aim(e);
    const s = slimeAt(); if (s) { found.add(s.id); keep('sfSlimes', found); s.pop = 1; score(); window.sfx?.slime(); if (found.size === 12) { window.sfx?.done(); $('wmsg').textContent = 'You found all 12 lost slimes. They are safe in the balloon now.'; } else $('wmsg').textContent = `You found a lost slime! ${12 - found.size} to go.`; return; }
    const o = isleAt(); if (o && o !== open) show(o); else if (!o) close();
  };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel', e => { if (e.deltaY > 0 && to.d >= MAX - 1) return; e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0035)); }, { passive: false });
  canvas.onkeydown = e => {
    const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (e.key === 'Escape') close(); else if (e.key === '+' || e.key === '=') zoom(.8); else if (e.key === '-') zoom(1.25);
    else if (m) { if (open) { to.yaw -= m[0] * .004; to.pitch = Math.max(.12, Math.min(1.35, to.pitch + m[1] * .003)); } else pan(...m); if (still) Object.assign(eye, to); dirty = true; e.preventDefault(); }
  };

  const p3 = new T.Vector3(); let sx = 1e9, sz = 0, frame = 0;
  const label = (e, x, y, z, on) => { if (on) { p3.set(x, y, z).project(cam); on = p3.z < 1 && Math.abs(p3.x) < 1.05 && Math.abs(p3.y) < 1.05; } if (on) { e.style.transform = `translate(-50%,-50%) translate(${((p3.x + 1) / 2 * canvas.clientWidth).toFixed(1)}px,${((1 - p3.y) / 2 * canvas.clientHeight).toFixed(1)}px)`; } if (e.on !== on) { e.on = on; e.style.opacity = on ? 1 : 0; } };
  function draw(dt = 0) {
    time += dt; frame++;
    const f = still ? 1 : 1 - Math.exp(-dt * 3.4); for (const k in eye) if (k === 'yaw') eye.yaw += (to.yaw - eye.yaw) * f; else eye[k] += (to[k] - eye[k]) * f;
    if (!still && !ptr.size) to.yaw += dt * (open ? .12 : .012);
    if (tour && !still) { tour += dt; if (tour > 7 || tour < .1) { tour = .1; show(surprise()); } }
    // Leave room for the information panel
    const wide = canvas.clientWidth > 760, w = canvas.clientWidth, h = canvas.clientHeight; if (open) cam.setViewOffset(w, h, wide ? 170 : 0, wide ? 0 : h * .2, w, h); else cam.clearViewOffset();
    cam.position.set(eye.x + Math.sin(eye.yaw) * Math.cos(eye.pitch) * eye.d, eye.y + Math.sin(eye.pitch) * eye.d, eye.z + Math.cos(eye.yaw) * Math.cos(eye.pitch) * eye.d); cam.lookAt(eye.x, eye.y, eye.z);
    scene.fog.near = 45 + eye.d; scene.fog.far = 190 + eye.d * 2.1;
    for (const s of spinning) { const dx = s.o.x - eye.x, dz = s.o.z - eye.z; if (dx * dx + dz * dz < (eye.d + 30) ** 2) s.p.rotation[s.axis] = time * s.speed; }
    for (const s of slimes) { const gone = found.has(s.id); if (s.pop > 0) { s.pop -= dt * 1.4; s.p.position.y = (1 - s.pop) * 5; s.p.scale.setScalar(Math.max(.01, s.pop)); } else { s.p.visible = !gone; const j = Math.max(0, Math.sin(time * 2.4 + s.id)); s.p.position.y = j * .7; s.p.scale.set(1 + .12 * (j < .02), 1 - .14 * (j < .02), 1 + .12 * (j < .02)); } }
    const a = time * .03; balloon.position.set(Math.sin(a) * R * .62, 9 + Math.sin(time * .5) * 1.4, Math.cos(a) * R * .62); balloon.rotation.y = a; puffs.rotation.y = time * .004; icons.material.uniforms.time.value = time; icons.material.uniforms.only.value.set(open?.x || 0, open?.z || 0, open ? 1 : 0);
    if (Math.hypot(eye.x - sx, eye.z - sz) > 4 || frame % 3 === 0 && eye.d < 60 || gl.shadowMap.needsUpdate) { sx = eye.x; sz = eye.z; sun.target.position.set(sx, 0, sz); sun.position.set(sx - 22, 46, sz + 24); gl.shadowMap.needsUpdate = eye.d < 110; }
    const near = eye.d < 95;
    isles.forEach((o, i) => { const d = Math.hypot(o.x - eye.x, o.z - eye.z); label(labels[i], o.x, o.y + 7.4, o.z, o !== open && (o === hover || !open && near && d < eye.d * .62)); });
    cats.forEach((c, i) => label(titles[i], c.x, 11, c.z, !open && !near));
    gl.render(scene, cam);
  }
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < 760 ? 48 : 38; cam.updateProjectionMatrix(); gl.shadowMap.needsUpdate = true; draw(); };
  score(); let dark = false; try { dark = !!localStorage.sfNight; } catch {} sky(dark); new ResizeObserver(fit).observe(canvas); stage.classList.add('on');
  const jump = () => { const o = isles.find(o => '#' + o.d.s === location.hash); if (o && o !== open) { show(o, true); stage.scrollIntoView({ block: 'start' }); } }; jump(); addEventListener('hashchange', jump);
  let visible = true, prev = 0; new IntersectionObserver(e => visible = e.at(-1).isIntersecting).observe(canvas);
  const loop = t => { if (visible && (!still || dirty)) { dirty = false; draw(Math.min((t - prev) / 1000, .1)); } prev = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
