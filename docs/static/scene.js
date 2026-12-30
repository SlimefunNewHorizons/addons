// Interactive island of Slimefun machines. All textures are original pixel art painted below.
const stage = document.querySelector('.stage'), canvas = stage && stage.querySelector('canvas'), out = stage && stage.querySelector('output'), chips = stage && stage.querySelector('.chips');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hasHardwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const ctx = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) || probe.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!ctx) return false;
    const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    ctx.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|mesa offscreen|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

if (stage && canvas && out && chips) {
  if (still) {
    stage.classList.add('nogl');
    out.textContent = '3D island preview paused (reduced motion).';
  } else if (!hasHardwareWebGL()) {
    stage.classList.add('nogl');
    out.textContent = 'Interactive 3D island available with hardware WebGL.';
  } else {
    let inView = false, idleReady = false, booted = false;
    const boot = () => {
      if (booted || !inView || !idleReady) return;
      booted = true;
      import('./three.min.js').then(T => {
        let gl;
        try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { stage.classList.add('nogl'); return; }
        start(T, gl);
      }).catch(() => stage.classList.add('nogl'));
    };
    const io = new IntersectionObserver(es => {
      if (es.at(-1).isIntersecting) { inView = true; io.disconnect(); boot(); }
    });
    io.observe(stage);
    const arm = () => {
      const go = () => { idleReady = true; boot(); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 250);
    };
    if (document.readyState === 'complete') arm(); else addEventListener('load', arm, { once: true });
  }
}

function start(T, gl) {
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
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
    const d = Math.hypot(x, z) + rnd() * .7; if (d > 8.1) continue;
    (Math.abs(x) < 4 && Math.abs(z) < 4 && d < 4.7 ? cells.floor : cells.grass).push([x, 0, z]);
    const depth = Math.round((8.3 - d) * .6 + rnd()); for (let y = 1; y <= depth; y++) (y < 2 ? cells.dirt : cells.stone).push([x, -y, z]);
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
  const parts = [], add = (key, name, text, sound, objs, url) => {
    const g = new T.Group(); objs.forEach(o => g.add(o)); g.traverse(o => o.userData.part = g);
    Object.assign(g.userData, { key, name, text, sound, url, hop: 0 }); world.add(g); parts.push(g); return g;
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
  // Networks V6: controller, search screen and quantum storage joined by glass cable
  const pipe = c => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, transparent: true, opacity: .72 });
  const nv = '#2b5c69', cyan = pipe('#4fe0ea'), hull = (t, r, base = nv, edge = '#173640') => mat(tex(base, [...frame(edge), ...r], .05), t ? { emissive: t, emissiveIntensity: .25 } : {});
  const ctrl = faces(hull(0, [[4, 4, 8, 8, '#0b1c22'], [6, 6, 4, 4, '#4fe0ea']])), store = faces(hull(0, [[3, 3, 10, 10, '#241a3f'], [5, 5, 6, 6, '#a97bff'], [7, 7, 2, 2, '#f0e4ff']]));
  const grid = faces(hull(0, []), hull(0, []), hull('#123', [[2, 2, 12, 9, '#062a33'], ...[3, 6, 9].flatMap(x => [3, 6].map(y => [x, y, 2, 2, ['#ffd37a', '#86dc55', '#ff8f6b', '#4fe0ea', '#c39bff', '#f4f4f4'][(x + y) % 6]])), [3, 12, 7, 1, '#4fe0ea']]));
  add('networks', 'Networks V6', 'Keeps all your items in one network. Search and craft from a single screen.', 'power', [mesh(ctrl, [4, .95, -2], [.9, .9, .9]), mesh(cyan, [4, .8, -3], [.26, .26, 1.1]), mesh(cyan, [4.75, .8, -2], [.7, .26, .26]), mesh(store, [4, .95, -4], [.9, .9, .9]), mesh(store, [4, 1.85, -4], [.9, .9, .9]), mesh(cyan, [3.3, .8, -4], [.6, .26, .26]), mesh(store, [2.7, .95, -4.1], [.8, .8, .8]), mesh(grid, [5.4, .95, -2], [.9, .9, .9])], 'addon/networksv6-drake.html');
  // MultiverseNets: rune controller, beacon terminal and a tower of quantum cells
  const pink = pipe('#e06bff'), orb = glow('#ffd1ff', 1.1), slab = c => mat(tex(c, [...frame('#2a1233'), [3, 6, 10, 4, '#2a1233'], [4, 7, 8, 2, '#ffffff']], .06));
  const rune = faces(mat(tex('#6d7078', [...frame('#3e4048'), [5, 5, 6, 6, '#3e4048'], [7, 3, 2, 10, '#e06bff'], [3, 7, 10, 2, '#e06bff']], .08)));
  const orbMesh = mesh(orb, [5, 1.02, 3.7], [.42, .42, .42]), dome = mesh(new T.MeshLambertMaterial({ color: '#c9f2ff', transparent: true, opacity: .38 }), [5, 1.02, 3.7], [.86, .86, .86]); dome.castShadow = false;
  add('mvnets', 'MultiverseNets', 'Storage network by Chagui68. It even runs on servers without Slimefun.', 'orb', [mesh(rune, [3.9, .98, 3.7], [.94, .94, .94]), mesh(pink, [3.3, .75, 3.7], [.4, .24, .24]), mesh(pink, [4.48, .75, 3.7], [.3, .24, .24]), orbMesh, dome, mesh(mat(tex('#2a1233', frame('#170a1c'))), [5, .57, 3.7], [.94, .14, .94]), ...['#d9763a', '#b55bc9', '#5fb4e6', '#e8c53c'].map((c, i) => mesh(slab(c), [2.75, .72 + i * .45, 3.7], [.84, .42, .84]))], 'addon/multiversenets.html');
  // Ancient Altar with its pedestals and floating runes
  const obs = mat(tex('#2b2140', frame('#171026'), .16)), gold = glow('#ffcf5c', .55), runes = [];
  const altar = [mesh(obs, [-4.9, .75, -1.4], [.8, .5, .8]), mesh(mat(tex('#8c2230', frame('#d9a93a'))), [-4.9, 1.05, -1.4], [.92, .14, .92])];
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b], i) => { altar.push(mesh(obs, [-4.9 + a * .95, .85, -1.4 + b * .95], [.26, .7, .26]), mesh(gold, [-4.9 + a * .95, 1.23, -1.4 + b * .95], [.36, .08, .36])); const o = mesh(glow(['#ff7a4a', '#5fc8ff', '#86dc55', '#d58bff'][i], .9), [-4.9 + a * .95, 1.55, -1.4 + b * .95], [.2, .26, .08]); runes.push(o); altar.push(o); });
  add('altar', 'Ancient Altar', 'Put runes on the pedestals to make magical items.', 'orb', altar);
  // GPS transmitter
  const lamp = glow('#ff5a4a', 1.2), dish = new T.Group(); dish.add(mesh(mat(tex('#dfe5e2', frame('#9aa5a0'))), [0, 0, 0], [.95, .1, .6]), mesh(mat(steel), [0, .16, 0], [.1, .3, .1])); dish.position.set(0, 2.75, -5); dish.rotation.x = .7;
  add('gps', 'GPS Transmitter', 'Build several to find geo resources and open teleporters.', 'metal', [mesh(M.reg, [0, .85, -5], [.8, .7, .8]), mesh(mat(steel), [0, 1.9, -5], [.2, 1.6, .2]), mesh(mat(steel), [0, 1.75, -5], [.6, .08, .08]), mesh(mat(steel), [0, 2.2, -5], [.08, .08, .5]), dish, mesh(lamp, [0, 3.15, -5], [.16, .16, .16])], 'items.html#GPS_TRANSMITTER');
  // Exotic Garden tree
  const leaf = mat(tex('#4f9a3a', [[2, 3, 2, 2, '#6fc04f'], [9, 6, 3, 2, '#6fc04f'], [5, 11, 2, 2, '#3a7a2a']], .16)), fruit = glow('#ff9a3d', .35);
  add('tree', 'Exotic Garden', 'New fruit trees, plants and drinks for your farm.', 'grass', [mesh(mat(tex('#7a5230', [], .16)), [-4.3, 1.25, 3.9], [.36, 1.6, .36]), mesh(leaf, [-4.3, 2.3, 3.9], [1.9, .9, 1.9]), mesh(leaf, [-4.3, 3, 3.9], [1.1, .7, 1.1]), ...[[-1, -.3], [.95, .4], [.2, 1], [-.4, -1]].map(([a, b]) => mesh(fruit, [-4.3 + a, 2, 3.9 + b], [.26, .28, .26]))], 'addon/exoticgarden.html');
  // GEO Miner: a drill in a frame, with ores coming up
  const ores = ['#5fdfd6', '#f2bf3c', '#d06a45'].map(c => mat(tex('#868d88', [[3, 3, 3, 2, c], [10, 4, 3, 3, c], [5, 9, 3, 3, c], [11, 11, 2, 2, c]], .12))), drill = new T.Group();
  drill.add(mesh(mat(tex('#c9ced0', [[0, 3, 16, 2, '#7d878b'], [0, 9, 16, 2, '#7d878b']])), [0, .1, 0], [.34, 1.1, .34]), mesh(mat(tex('#e8c53c')), [0, .75, 0], [.6, .3, .6])); drill.position.set(-3.2, 1.35, -5.6);
  add('geo', 'GEO Miner', 'Digs up hidden resources of the chunk, such as uranium and salt.', 'stone', [...[[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([a, b]) => mesh(mat(tex('#e0a52e', frame('#5a430f'))), [-3.2 + a, 1.4, -5.6 + b], [.18, 1.8, .18])), mesh(M.reg, [-3.2, 2.4, -5.6], [1.2, .3, 1.2]), mesh(mat(tex('#3a2a1c')), [-3.2, .53, -5.6], [.9, .08, .9]), drill, mesh(ores[0], [-2.2, .72, -5.2], [.45, .45, .45]), mesh(ores[1], [-2.3, .68, -5.9], [.36, .36, .36]), mesh(ores[2], [-2.15, 1.08, -5.3], [.3, .3, .3])], 'items.html#GEO_MINER');
  // Hazmat suit on a stand, next to a barrel of uranium
  const suit = mat(tex('#f0b429', [[0, 7, 16, 2, '#3a3a3a']], .06)), cloth = mat(tex('#f0b429', [], .07)), black = mat(tex('#2b2d30')), visor = glow('#7fe0ff', .35), hx = 6.3, hz = .3;
  add('hazmat', 'Hazmat Suit', 'Wear all four pieces to carry uranium safely.', 'slime', [mesh(black, [hx - .18, .62, hz], [.3, .24, .36]), mesh(black, [hx + .18, .62, hz], [.3, .24, .36]), mesh(cloth, [hx - .18, 1, hz], [.28, .55, .3]), mesh(cloth, [hx + .18, 1, hz], [.28, .55, .3]), mesh(suit, [hx, 1.6, hz], [.72, .7, .38]), mesh(cloth, [hx - .5, 1.6, hz], [.24, .68, .28]), mesh(cloth, [hx + .5, 1.6, hz], [.24, .68, .28]), mesh(black, [hx - .5, 1.22, hz], [.25, .14, .29]), mesh(black, [hx + .5, 1.22, hz], [.25, .14, .29]), mesh(cloth, [hx, 2.24, hz], [.56, .54, .56]), mesh(visor, [hx, 2.26, hz + .27], [.4, .24, .06]), mesh(black, [hx, 2.04, hz + .3], [.16, .12, .1]),
    mesh(mat(tex('#3b4246', [[0, 2, 16, 1, '#e0a52e'], [0, 13, 16, 1, '#e0a52e'], [6, 5, 4, 6, '#e0c62e'], [7, 7, 2, 2, '#23282b']])), [hx + .1, .95, hz + 1.3], [.7, .9, .7]), mesh(glow('#9dff4a', 1.1), [hx + .1, 1.44, hz + 1.3], [.5, .1, .5])], 'items.html#HAZMAT_CHESTPLATE');
  // Smeltery, built from blocks
  const nb = mat(tex('#5a1f26', [[0, 3, 16, 1, '#34090f'], [0, 7, 16, 1, '#34090f'], [0, 11, 16, 1, '#34090f'], [0, 15, 16, 1, '#34090f'], [4, 0, 1, 3, '#34090f'], [12, 4, 1, 3, '#34090f'], [4, 8, 1, 3, '#34090f'], [12, 12, 1, 3, '#34090f']])), flames = [];
  for (const [a, b, h] of [[-.2, -.2, .7], [.2, .1, .85], [-.05, .25, .6], [.22, -.25, .5]]) flames.push(mesh(glow(h > .65 ? '#ff8a2d' : '#ffd05a', 1.2), [-6.5 + a, .5 + h / 2, 1.3 + b], [.22, h, .22]));
  add('smeltery', 'Smeltery', 'Light a fire under it and melt dust into alloys.', 'stone', [...flames, mesh(nb, [-6.5, 2, .3]), mesh(M.dispenser, [-6.5, 2, 1.3]), mesh(nb, [-6.5, 2, 2.3]), mesh(nb, [-6.5, 3, 1.3], [.34, 1, .34])], 'learn.html#smeltery');
  // Bees around their hive
  const bees = [0, 1, 2].map(() => { const b = new T.Group(); b.add(mesh(mat(tex('#f2bf3c', [[4, 0, 3, 16, '#33261c'], [10, 0, 3, 16, '#33261c']])), [0, 0, 0], [.34, .24, .24]), mesh(new T.MeshLambertMaterial({ color: '#eaf7ff', transparent: true, opacity: .75 }), [0, .16, 0], [.16, .04, .46])); return b; });
  add('bees', 'SlimyBees', 'Find wild bees, breed them and collect what they make.', 'grass', [mesh(faces(mat(tex('#d9a441', [[0, 4, 16, 1, '#9a6a1f'], [0, 9, 16, 1, '#9a6a1f'], [0, 14, 16, 1, '#9a6a1f'], [5, 10, 6, 3, '#3a2410']])), mat(tex('#c58f35', frame('#9a6a1f')))), [1.6, 1, 6.5]), ...bees], 'addon/slimybees.html');
  // Mob Simulation Chamber: a hologram inside glass
  const ghost = new T.Group(), holo = pipe('#6dff9a'); ghost.add(mesh(holo, [0, .3, 0], [.3, .3, .3]), mesh(holo, [0, 0, 0], [.3, .34, .2]), mesh(holo, [-.09, -.28, 0], [.12, .26, .14]), mesh(holo, [.09, -.28, 0], [.12, .26, .14])); ghost.position.set(-1.8, 1.4, 6.5);
  const glassBox = mesh(new T.MeshLambertMaterial({ color: '#9fd8ff', transparent: true, opacity: .25 }), [-1.8, 1.4, 6.5], [.92, 1.2, .92]); glassBox.castShadow = false;
  add('mobsim', 'Mob Simulation Chamber', 'Gives mob drops and experience without spawning a single mob.', 'power', [mesh(M.reg, [-1.8, .66, 6.5], [1.05, .34, 1.05]), ghost, glassBox, mesh(mat(steel), [-1.8, 2.06, 6.5], [1.05, .16, 1.05])], 'items.html#MOB_SIMULATION_CHAMBER');
  // Rocket on its launch pad
  const white = mat(tex('#e9edeb', [[0, 5, 16, 1, '#b9c2be'], [0, 12, 16, 1, '#b9c2be']], .03)), red = mat(tex('#cf3d35', [], .06)), jet = glow('#ffb14a', 1.3), rx = -5.9, rz = -4.6;
  const jetMesh = mesh(jet, [rx, .72, rz], [.3, .3, .3]);
  add('rocket', 'Galaxyfun', 'Build a rocket and visit other planets.', 'power', [mesh(mat(tex('#4a4f52', [[0, 0, 4, 4, '#e0a52e'], [12, 12, 4, 4, '#e0a52e'], [12, 0, 4, 4, '#e0a52e'], [0, 12, 4, 4, '#e0a52e']])), [rx, .56, rz], [1.9, .12, 1.9]), jetMesh, mesh(white, [rx, 1.85, rz], [.7, 2, .7]), mesh(red, [rx, 3, rz], [.54, .34, .54]), mesh(red, [rx, 3.3, rz], [.3, .3, .3]), mesh(visor, [rx, 2.2, rz + .34], [.32, .32, .08]), mesh(visor, [rx + .34, 2.2, rz], [.08, .32, .32]), ...[[.5, 0], [-.5, 0], [0, .5], [0, -.5]].map(([a, b]) => mesh(red, [rx + a, 1.1, rz + b], [a ? .34 : .12, .7, b ? .34 : .12]))], 'addon/galaxyfun.html');
  // Electric Jetpack, hovering
  const jp = new T.Group(), burn = [-.24, .24].map(x => mesh(jet, [x, -.62, 0], [.16, .4, .16]));
  jp.add(mesh(mat(tex('#8b969b', frame('#4c565b'))), [-.24, 0, 0], [.34, .85, .34]), mesh(mat(tex('#8b969b', frame('#4c565b'))), [.24, 0, 0], [.34, .85, .34]), mesh(red, [-.24, .5, 0], [.26, .2, .26]), mesh(red, [.24, .5, 0], [.26, .2, .26]), mesh(mat(tex('#2b2d30', [[6, 5, 4, 6, '#86dc55']])), [0, .05, .12], [.24, .5, .3]), ...burn); jp.position.set(1.9, 1.9, -6.3);
  add('jetpack', 'Electric Jetpack', 'Fly while it has charge.', 'power', [jp], 'items.html?q=jetpack');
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

  line([[2.7, -4], [4, -4], [4, -2], [5.4, -2]], [glow('#c9fbff', 1.4)], 4, .2, .15, .98);
  scene.add(new T.HemisphereLight('#dff3ff', '#2f5a3a', 1.7));
  const sun = new T.DirectionalLight('#ffe6bd', 2.7); sun.position.set(-7, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 }); scene.add(sun);
  const heat = new T.PointLight('#a6ff5e', 9, 5); heat.position.set(3, 1.9, 1); world.add(heat);

  // Selection
  const outline = new T.LineSegments(new T.EdgesGeometry(box), new T.LineBasicMaterial({ color: '#ffffff' })); outline.visible = false; scene.add(outline);
  let chosen, aim = null; const bounds = new T.Box3();
  const choose = g => {
    chosen = g; g.userData.hop = 1; window.sfx?.[g.userData.sound]();
    out.replaceChildren(Object.assign(document.createElement('b'), { textContent: g.userData.name }), document.createElement('br'), g.userData.text + ' ', ...(g.userData.url ? [Object.assign(document.createElement('a'), { href: g.userData.url, textContent: 'See more' })] : []));
    for (const b of chips.children) b.setAttribute('aria-pressed', b.dataset.k === g.userData.key);
    if (still) render(0);
  };
  for (const g of parts) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: g.userData.name }); b.dataset.k = g.userData.key; b.dataset.quiet = 1; b.onclick = () => { bounds.setFromObject(g); const c = bounds.getCenter(new T.Vector3()); aim = Math.atan2(c.x, c.z); if (still) yaw = aim; choose(g); }; chips.append(b); }
  const ray = new T.Raycaster(), hit = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); return ray.intersectObjects(parts, true)[0]?.object.userData.part; };

  // Drag to turn, tap to pick
  let yaw = -.62, pitch = .56, vel = 0, drag, idle = 0;
  canvas.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; aim = null; canvas.setPointerCapture(e.pointerId); };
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
    if (aim != null) { const d = Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw)); yaw += d * Math.min(1, dt * 4); vel = 0; idle = 4; if (Math.abs(d) < .01) aim = null; }   // turn the picked machine to the front
    if (!drag) { yaw += vel; vel *= .93; if (idle < 0 && !still) yaw += dt * .1; }
    const small = canvas.clientWidth < 560, r = small ? 35 : 29.5;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r); cam.lookAt(0, -.7, 0);
    world.position.y = still ? 0 : Math.sin(time * .8) * .14;
    parts.forEach((g, i) => {
      const t = still ? 1 : Math.max(0, Math.min(1, (time - .1 - i * .05) / .8)); g.visible = t > 0;
      const u = g.userData; u.hop = Math.max(0, u.hop - dt * 2.2); g.position.y = (1 - bounce(t)) * 5 + Math.sin(u.hop * Math.PI) * .55;
    });
    const a = time * .5, side = Math.sin(a) * 3; bot.position.set(side - .9, bot.position.y + 1.05 + Math.sin(time * 4) * .06, 5.1); bot.rotation.y = Math.cos(a) > 0 ? .9 : -.9;
    const j = still ? 0 : Math.max(0, Math.sin(time * 2.6)), sq = 1 - j * .12 + (j ? 0 : .06); slime.position.set(1.1, slime.position.y + .5 + j * .75, -1.35); slime.scale.set(2 - sq, sq, 2 - sq).multiplyScalar(.95); slime.rotation.y = Math.floor(time / 4.83) * .8 + .3;
    runes.forEach((o, i) => { o.rotation.y = time * 1.4 + i; o.position.y = 1.58 + Math.sin(time * 2 + i * 1.6) * .08; }); orbMesh.rotation.y = -time * 1.1; dish.rotation.y = Math.sin(time * .4) * 1.2; lamp.emissiveIntensity = Math.sin(time * 5) > 0 ? 1.8 : .2;
    drill.rotation.y = time * 5; drill.position.y = 1.3 + Math.sin(time * 1.7) * .16; ghost.rotation.y = time * 1.3; jp.position.y = 1.95 + Math.sin(time * 1.9) * .16; jp.rotation.y = time * .7;
    flames.forEach((f, i) => { f.scale.y = [.7, .85, .6, .5][i] * (1 + Math.sin(time * 9 + i * 2) * .2); }); burn.forEach((b, i) => { b.scale.y = .4 + Math.sin(time * 22 + i) * .1; }); jetMesh.scale.setScalar(.3 + Math.sin(time * 14) * .05);
    bees.forEach((b, i) => { const q = time * (1.1 + i * .23) + i * 2.1; b.position.set(1.6 + Math.cos(q) * (1 + i * .12), 1.5 + i * .3 + Math.sin(q * 2.3) * .16, 6.5 + Math.sin(q) * .9); b.rotation.y = -q - Math.PI / 2; });
    coreMesh.rotation.y = time * .9; const beat = 1 + Math.sin(time * 3) * .25; core.emissiveIntensity = beat; heat.intensity = 9 * beat;
    for (const s of sparks) { s.t = (s.t + dt * s.speed) % 1; s.o.position.copy(s.curve.getPointAt(s.t)); if (s.o.castShadow) s.o.rotation.y = time * 2; }
    if (chosen) { scene.updateMatrixWorld(); bounds.setFromObject(chosen); bounds.getCenter(outline.position); bounds.getSize(outline.scale).addScalar(.1); outline.visible = true; }
    gl.render(scene, cam);
  }
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); render(0); };
  new ResizeObserver(fit).observe(canvas);
  if (still) return;
  let visible = true, prev = performance.now(), raf = 0;
  const loop = t => {
    raf = 0;
    if (!visible || document.hidden) return;
    if (drag || t - prev >= 32) { render(Math.min((t - prev) / 1000, .25)); prev = t; }
    raf = requestAnimationFrame(loop);
  };
  const sync = () => {
    if (!visible || document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else if (!raf) { prev = performance.now(); raf = requestAnimationFrame(loop); }
  };
  new IntersectionObserver(e => { visible = e.at(-1).isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();
}
