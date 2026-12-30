// Interactive island of Slimefun machines. All textures are original pixel art painted below.
import * as T from './three.min.js';
const stage = document.querySelector('.stage'), canvas = stage.querySelector('canvas'), out = stage.querySelector('output'), chips = stage.querySelector('.chips');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let gl;
try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { stage.classList.add('nogl'); }
if (gl) start();

function start() {
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 1, 80), world = new T.Group(); scene.add(world);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // Pixel textures: a noisy base colour plus rectangles [x, y, w, h, colour].
  const tex = (base, rects = [], noise = .1) => {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'), col = new T.Color(base);
    for (let i = 0; i < 256; i++) { x.fillStyle = '#' + col.clone().multiplyScalar(1 - noise + rnd() * noise * 2).getHexString(); x.fillRect(i % 16, i >> 4, 1, 1); }
    for (const [a, b, w, h, k] of rects) { x.fillStyle = k; x.fillRect(a, b, w, h); }
    const t = new T.CanvasTexture(c); t.magFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; return t;
  };
  const mat = (t, o = {}) => new T.MeshLambertMaterial({ map: t, ...o });
  const faces = (side, top, front = side, bottom = side) => [side, side, top, bottom, front, side];
  const frame = k => [[0, 0, 16, 1, k], [0, 15, 16, 1, k], [0, 0, 1, 16, k], [15, 0, 1, 16, k]];
  const box = new T.BoxGeometry(1, 1, 1);
  const mesh = (m, p, s = [1, 1, 1]) => { const o = new T.Mesh(box, m); o.position.set(...p); o.scale.set(...s); o.castShadow = o.receiveShadow = true; return o; };

  // Island
  const grass = mat(tex('#6fae48', [], .13)), dirt = mat(tex('#7a5638', [], .15)), stone = mat(tex('#79827b', [], .12));
  const lip = mat(tex('#7a5638', [[0, 0, 16, 3, '#6fae48'], [2, 3, 2, 1, '#6fae48'], [7, 3, 3, 1, '#5f9b3d'], [13, 3, 2, 2, '#6fae48']], .13));
  const floor = mat(tex('#a9b3a4', frame('#8a9587'), .05));
  const cells = { grass: [], floor: [], dirt: [], stone: [] };
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
    const d = Math.hypot(x, z) + rnd() * .7; if (d > 5.6) continue;
    (Math.abs(x) < 4 && Math.abs(z) < 4 && d < 4.7 ? cells.floor : cells.grass).push([x, 0, z]);
    const depth = Math.round((5.9 - d) * .85 + rnd()); for (let y = 1; y <= depth; y++) (y < 2 ? cells.dirt : cells.stone).push([x, -y, z]);
  }
  const mats = { grass: faces(lip, grass, lip, dirt), floor: faces(stone, floor), dirt, stone }, m4 = new T.Matrix4();
  for (const k in cells) { const i = new T.InstancedMesh(box, mats[k], cells[k].length); cells[k].forEach((p, n) => i.setMatrixAt(n, m4.makeTranslation(...p))); i.receiveShadow = true; i.castShadow = k !== 'stone'; world.add(i); }

  // Machines
  const steel = tex('#5d6b72', frame('#3d484d'), .06), wood = '#a5733f';
  const glow = (c, i = 1) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i });
  const M = {
    table: faces(mat(tex(wood, [...frame('#6b4524'), [3, 4, 4, 5, '#c9ced0'], [9, 4, 2, 8, '#6b4524'], [8, 4, 4, 2, '#c9ced0']])), mat(tex('#b9834a', [...frame('#6b4524'), [5, 1, 1, 14, '#6b4524'], [10, 1, 1, 14, '#6b4524'], [1, 5, 14, 1, '#6b4524'], [1, 10, 14, 1, '#6b4524']]))),
    dispenser: faces(mat(tex('#868d88', frame('#666d68'))), mat(tex('#868d88', frame('#666d68'))), mat(tex('#868d88', [...frame('#666d68'), [4, 4, 8, 8, '#454b47'], [6, 6, 4, 4, '#1c201d']]))),
    solar: faces(mat(tex(wood, frame('#6b4524'))), mat(tex('#2b5fa8', [[0, 5, 16, 1, '#a9d4ff'], [0, 10, 16, 1, '#a9d4ff'], [5, 0, 1, 16, '#a9d4ff'], [10, 0, 1, 16, '#a9d4ff'], [2, 2, 2, 1, '#e4f4ff']]))),
    reg: faces(mat(steel), mat(tex('#5d6b72', [...frame('#3d484d'), [5, 5, 6, 6, '#86dc55']])), mat(tex('#5d6b72', [...frame('#3d484d'), [3, 3, 10, 6, '#17301f'], [4, 6, 2, 2, '#86dc55'], [7, 5, 2, 3, '#86dc55'], [10, 4, 2, 4, '#86dc55'], [4, 11, 3, 2, '#ee9a5c']]))),
    cap: faces(mat(tex('#c06a35', [...frame('#7d3f1b'), [6, 3, 4, 10, '#3a1d0c'], [7, 5, 2, 7, '#ffd37a']])), mat(tex('#c06a35', [...frame('#7d3f1b'), [6, 6, 4, 4, '#ffd37a']])), mat(tex('#c06a35', [...frame('#7d3f1b'), [6, 3, 4, 10, '#3a1d0c'], [7, 5, 2, 7, '#ffd37a']]))),
    grinder: faces(mat(steel), mat(tex('#5d6b72', [...frame('#3d484d'), [4, 4, 8, 8, '#23292c'], [6, 5, 1, 6, '#c9ced0'], [9, 5, 1, 6, '#c9ced0']])), mat(tex('#5d6b72', [...frame('#3d484d'), [3, 5, 10, 7, '#23292c'], [4, 9, 8, 2, '#ff8a3d'], [5, 7, 2, 2, '#ffd37a'], [9, 7, 2, 2, '#ffd37a']]))),
    chest: faces(mat(tex('#b07a3a', [...frame('#5c3b18'), [1, 6, 14, 1, '#5c3b18']])), mat(tex('#b07a3a', frame('#5c3b18'))), mat(tex('#b07a3a', [...frame('#5c3b18'), [1, 6, 14, 1, '#5c3b18'], [7, 5, 2, 4, '#dfe5e2']]))),
    bot: faces(mat(tex('#d9e0dc', [...frame('#93a099'), [4, 5, 8, 6, '#93a099']], .03)), mat(tex('#d9e0dc', [...frame('#93a099'), [7, 7, 2, 2, '#ee5a4a']], .03)), mat(tex('#d9e0dc', [...frame('#93a099'), [2, 4, 12, 6, '#17301f'], [4, 6, 2, 2, '#86dc55'], [10, 6, 2, 2, '#86dc55']], .03))),
  };
  const parts = [], add = (key, name, text, sound, objs) => {
    const g = new T.Group(); objs.forEach(o => g.add(o)); g.traverse(o => o.userData.part = g);
    Object.assign(g.userData, { key, name, text, sound, hop: 0 }); world.add(g); parts.push(g); return g;
  };
  add('table', 'Enhanced Crafting Table', 'A crafting table on top of a dispenser. This is where you start.', 'wood', [mesh(M.dispenser, [-3, 1, 2]), mesh(M.table, [-3, 2, 2])]);
  add('solar', 'Solar Generator', 'Turns daylight into power for your machines.', 'power', [-3, -2, -1].map(x => mesh(M.solar, [x, .72, -3], [.96, .42, .96])));
  add('cap', 'Energy Capacitor', 'Stores spare power until the machines need it.', 'metal', [mesh(M.cap, [1, 1, -3]), mesh(M.cap, [2, 1, -3])]);
  const reg = add('reg', 'Energy Regulator', 'The heart of a power network. Each network needs exactly one.', 'power', [mesh(M.reg, [-1, 1, 0])]);
  add('grinder', 'Electric Ore Grinder', 'Grinds ore without you standing there.', 'stone', [mesh(M.grinder, [0, 1, 3])]);
  const core = glow('#a6ff5e', 1.5), water = new T.MeshLambertMaterial({ color: '#3f8fd6', transparent: true, opacity: .62 });
  const coreMesh = mesh(core, [3, 1.1, 1], [.72, .72, .72]);
  const pool = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (a || b) { const w = mesh(water, [3 + a, .86, 1 + b], [1, .7, 1]); w.castShadow = false; pool.push(w); } if (a && b) pool.push(mesh(mat(steel), [3 + a, 1.55, 1 + b], [.3, 2.1, .3])); }
  const ring = mesh(mat(steel), [3, 2.6, 1], [2.3, .2, .3]), ring2 = mesh(mat(steel), [3, 2.6, 1], [.3, .2, 2.3]);
  add('reactor', 'Nuclear Reactor', 'Late-game power. Keep it cooled or it explodes.', 'water', [coreMesh, ...pool, ring, ring2]);
  add('chest', 'Cargo network', 'Moves items between chests and machines.', 'chest', [mesh(M.chest, [-3, .95, 0], [.88, .88, .88])]);
  const bot = add('bot', 'Programmable Android', 'Mines, farms or chops wood by following your script.', 'robot', [mesh(M.bot, [0, 0, 0], [.72, .72, .72]), mesh(glow('#ee9a5c', .8), [0, .46, 0], [.14, .2, .14])]);
  const jelly = new T.MeshLambertMaterial({ color: '#86dc55', transparent: true, opacity: .6 }), eye = new T.MeshLambertMaterial({ color: '#17301f' });
  const slime = add('slime', 'Slime', 'It lives here. Poke it.', 'slime', [mesh(jelly, [0, .45, 0], [.9, .9, .9]), mesh(new T.MeshLambertMaterial({ color: '#5fae3c' }), [0, .45, 0], [.52, .52, .52]), mesh(eye, [-.2, .55, .36], [.16, .16, .1]), mesh(eye, [.2, .55, .36], [.16, .16, .1]), mesh(eye, [.06, .3, .36], [.1, .08, .1])]);

  // Power lines from the regulator, and items on the cargo line
  const wire = new T.MeshLambertMaterial({ color: '#2b4a35' }), sparkM = glow('#c9ff9a', 1.6), sparks = [];
  const line = (pts, m, n, speed, s, y) => {
    const curve = new T.CurvePath(); for (let i = 1; i < pts.length; i++) { const a = new T.Vector3(pts[i - 1][0], y, pts[i - 1][1]), b = new T.Vector3(pts[i][0], y, pts[i][1]);
      curve.add(new T.LineCurve3(a, b)); const mid = a.clone().add(b).multiplyScalar(.5), o = mesh(wire, [mid.x, .53, mid.z], [Math.abs(a.x - b.x) + .14, .07, Math.abs(a.z - b.z) + .14]); o.castShadow = false; world.add(o); }
    for (let i = 0; i < n; i++) { const o = mesh(m[i % m.length], [0, 0, 0], [s, s, s]); o.castShadow = s > .2; world.add(o); sparks.push({ o, curve, t: i / n, speed }); }
  };
  line([[-2, -3], [-2, -1], [-1, -1], [-1, 0]], [sparkM], 3, .22, .13, .62);
  line([[-1, 0], [1, 0], [1, -3]], [sparkM], 3, .2, .13, .62);
  line([[3, 1], [1, 1], [1, 0], [-1, 0]], [sparkM], 4, .24, .13, .62);
  line([[-1, 0], [-1, 2], [0, 2], [0, 3]], [sparkM], 3, .24, .13, .62);
  line([[-3, 0], [-2, 0], [-2, 3], [0, 3]], [mat(tex('#e0b34a')), mat(tex('#cfd6d3')), mat(tex('#d06a45'))], 4, .13, .27, .74);

  scene.add(new T.HemisphereLight('#dff3ff', '#2f5a3a', 1.7));
  const sun = new T.DirectionalLight('#ffe6bd', 2.7); sun.position.set(-7, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(sun);
  const heat = new T.PointLight('#a6ff5e', 9, 5); heat.position.set(3, 1.9, 1); world.add(heat);

  // Selection
  const outline = new T.LineSegments(new T.EdgesGeometry(box), new T.LineBasicMaterial({ color: '#ffffff' })); outline.visible = false; scene.add(outline);
  let chosen; const bounds = new T.Box3();
  const choose = g => {
    chosen = g; g.userData.hop = 1; window.sfx?.[g.userData.sound]();
    out.replaceChildren(Object.assign(document.createElement('b'), { textContent: g.userData.name }), document.createElement('br'), g.userData.text);
    for (const b of chips.children) b.setAttribute('aria-pressed', b.dataset.k === g.userData.key);
    if (still) render(0);
  };
  for (const g of parts) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: g.userData.name }); b.dataset.k = g.userData.key; b.dataset.quiet = 1; b.onclick = () => choose(g); chips.append(b); }
  const ray = new T.Raycaster(), hit = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); return ray.intersectObjects(parts, true)[0]?.object.userData.part; };

  // Drag to turn, tap to pick
  let yaw = -.62, pitch = .56, vel = 0, drag, idle = 0;
  canvas.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (!drag) { if (e.pointerType === 'mouse') canvas.style.cursor = hit(e) ? 'pointer' : ''; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    vel = dx * .008; yaw += vel; pitch = Math.max(.2, Math.min(1.2, pitch + dy * .005)); idle = 3; if (still) render(0);
  };
  canvas.onpointerup = e => { if (drag && drag.moved < 8) { const g = hit(e); if (g) choose(g); } drag = null; };
  canvas.onpointercancel = () => drag = null;
  canvas.onkeydown = e => { const d = { ArrowLeft: -.2, ArrowRight: .2 }[e.key]; if (d) { yaw += d; idle = 3; e.preventDefault(); if (still) render(0); } };

  let time = 0; const bounce = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 11);
  function render(dt) {
    time += dt; idle -= dt;
    if (!drag) { yaw += vel; vel *= .93; if (idle < 0 && !still) yaw += dt * .1; }
    const small = canvas.clientWidth < 560, r = small ? 27 : 24;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r); cam.lookAt(0, -.7, 0);
    world.position.y = still ? 0 : Math.sin(time * .8) * .14;
    parts.forEach((g, i) => {
      const t = still ? 1 : Math.max(0, Math.min(1, (time - .1 - i * .09) / .8)); g.visible = t > 0;
      const u = g.userData; u.hop = Math.max(0, u.hop - dt * 2.2); g.position.y = (1 - bounce(t)) * 5 + Math.sin(u.hop * Math.PI) * .55;
    });
    const a = time * .5, side = Math.sin(a) * 3; bot.position.set(side, bot.position.y + 1.05 + Math.sin(time * 4) * .06, 4.35); bot.rotation.y = Math.cos(a) > 0 ? .9 : -.9;
    const j = still ? 0 : Math.max(0, Math.sin(time * 2.6)), sq = 1 - j * .12 + (j ? 0 : .06); slime.position.set(1.1, slime.position.y + .5 + j * .75, -1.35); slime.scale.set(2 - sq, sq, 2 - sq).multiplyScalar(.95); slime.rotation.y = Math.floor(time / 4.83) * .8 + .3;
    coreMesh.rotation.y = time * .9; const beat = 1 + Math.sin(time * 3) * .25; core.emissiveIntensity = beat; heat.intensity = 9 * beat;
    for (const s of sparks) { s.t = (s.t + dt * s.speed) % 1; s.o.position.copy(s.curve.getPointAt(s.t)); if (s.o.castShadow) s.o.rotation.y = time * 2; }
    if (chosen) { scene.updateMatrixWorld(); bounds.setFromObject(chosen); bounds.getCenter(outline.position); bounds.getSize(outline.scale).addScalar(.1); outline.visible = true; }
    gl.render(scene, cam);
  }
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); render(0); };
  new ResizeObserver(fit).observe(canvas);
  if (still) return;
  let visible = true, prev = 0; new IntersectionObserver(e => visible = e.at(-1).isIntersecting).observe(canvas);
  const loop = t => { if (visible) render(Math.min((t - prev) / 1000, .25)); prev = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
