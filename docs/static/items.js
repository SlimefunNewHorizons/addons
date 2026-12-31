// Item list: loads one index, then one small file per addon when an item is opened.
(async () => {
const $ = id => document.getElementById(id), list = $('il'), view = $('iv'), tip = $('tip');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), norm = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const ES_PHRASES = [
  ['motor electrico', 'electric motor'], ['horno electrico', 'electric furnace'], ['panel solar', 'solar'],
  ['mesa de crafteo', 'crafting table'], ['cofre ender', 'ender chest'], ['lingote de oro', 'gold ingot'],
  ['lingote de hierro', 'iron ingot'], ['lingote de cobre', 'copper ingot'], ['polvo de oro', 'gold dust'],
  ['polvo de hierro', 'iron dust'], ['polvo de cobre', 'copper dust']
];
const ES_WORDS = {
  motor: 'motor', electrico: 'electric', electrica: 'electric', bateria: 'battery', generador: 'generator',
  horno: 'furnace', lingote: 'ingot', polvo: 'dust', mochila: 'backpack', solar: 'solar', reactor: 'reactor',
  armadura: 'armor', taladro: 'drill', molino: 'grinder', trituradora: 'crusher', cofre: 'chest',
  energia: 'energy', agua: 'water', oro: 'gold', hierro: 'iron', cobre: 'copper', acero: 'steel',
  plata: 'silver', plomo: 'lead', estano: 'tin', aluminio: 'aluminum', titanio: 'titanium',
  espada: 'sword', pico: 'pickaxe', hacha: 'axe', pala: 'shovel', arco: 'bow', escudo: 'shield',
  casco: 'helmet', botas: 'boots', varita: 'staff', runa: 'rune', talisman: 'talisman',
  bomba: 'pump', cable: 'cable', nodo: 'node', carga: 'cargo', maquina: 'machine',
  condensador: 'capacitor', iman: 'magnet', circuito: 'circuit'
};
const translate = s => {
  let out = s;
  for (const [es, en] of ES_PHRASES) out = out.split(es).join(en);
  return out.split(/\s+/).filter(Boolean).map(w => ES_WORDS[w] || w).join(' ');
};
const BUILDS = ['Enhanced Crafting Table', 'Grind Stone', 'Armor Forge', 'Ore Crusher', 'Ore Washer', 'Smeltery', 'Makeshift Smeltery', 'Compressor', 'Pressure Chamber', 'Magic Workbench', 'Juicer', 'Table Saw'];
const get = u => fetch(u).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
let W;
try { W = await get('wiki/index.json'); } catch { $('in').textContent = 'The item list did not load. Check your connection and reload the page.'; view.innerHTML = ''; return; }
const { A, C, M, V } = W, N = W.id.length, at = new Map(W.id.map((id, i) => [id, i])), key = W.n.map((n, i) => norm(n + ' ' + W.id[i].replace(/_/g, ' '))), own = new Int16Array(N), files = {};
A.forEach((a, k) => own.fill(k, a.f, a.f + a.k));
const pic = (t, cls = '') => `<i class="ic ${cls}" style="background-image:url(wiki/${t >> 8}.webp);background-position:${(t & 15) / .15}% ${(t >> 4 & 15) / .15}%"></i>`;
// One slot of a recipe or list. ref: item number, or -1-n for a vanilla material.
const slot = (ref, n = 1, label = false) => {
  if (ref == null) return '<span class="sl"></span>';
  const count = n > 1 ? `<b class="n">${n}</b>` : '';
  if (ref < 0) { const [name, t] = V[-1 - ref]; return `<span class="sl" tabindex="0" data-tip="${esc(name)}" data-sub="Minecraft">${pic(t)}${count}${label ? `<span>${esc(name)}</span>` : `<span class="sr">${esc(name)}${n > 1 ? ' x' + n : ''}</span>`}</span>`; }
  return `<a class="sl slot" href="#${encodeURIComponent(W.id[ref])}" data-tip="${esc(W.n[ref])}" data-sub="${esc(A[own[ref]].n)}">${pic(W.t[ref])}${count}${label ? `<span>${esc(W.n[ref])}</span>` : `<span class="sr">${esc(W.n[ref])}${n > 1 ? ' x' + n : ''}</span>`}</a>`;
};
const cell = c => Array.isArray(c) ? slot(c[0], c[1]) : slot(c);

// ---- list ----
const q = $('iq'), fa = $('ia'), fc = $('ic');
fa.insertAdjacentHTML('beforeend', A.map(a => `<option value="${a.s}">${esc(a.n)} (${a.k})</option>`).join(''));
const cats = () => {
  const a = A.find(a => a.s === fa.value), set = new Set(a ? W.c.slice(a.f, a.f + a.k) : W.c), was = fc.value;
  fc.innerHTML = '<option value="">All categories</option>' + [...set].sort((x, y) => C[x].localeCompare(C[y])).map(c => `<option value="${c}">${esc(C[c])}</option>`).join('');
  if ([...fc.options].some(o => o.value === was)) fc.value = was;
};
let hits = [], shown = 0, now = -1, started = false;   // idle: on a phone the item panel stays closed while you search
const grow = () => { list.insertAdjacentHTML('beforeend', hits.slice(shown, shown += 120).map(i => slot(i, 1, true)).join('')); mark(); };
const mark = () => { const cur = '#' + encodeURIComponent(W.id[now] || ''); for (const e of list.children) e.getAttribute('href') === cur ? e.setAttribute('aria-current', 'true') : e.removeAttribute('aria-current'); };
const syncSelection = () => {
  const note = $('stale-note');
  if (hits.length === 0) {
    now = -1;
    view.innerHTML = '<p class="meta" style="padding-top:18px">No items match your search. Clear or adjust the filter to pick an item and view its recipe.</p>';
    document.title = 'Slimefun items and recipes';
    return;
  }
  if (note) note.hidden = now < 0 || hits.includes(now);
};
const search = () => {
  view.classList.toggle('idle', now < 0 || started);
  const s = norm(q.value.trim()), en = translate(s);
  const words = s.split(/\s+/).filter(Boolean), enWords = en !== s ? en.split(/\s+/).filter(Boolean) : [];
  const a = A.find(a => a.s === fa.value), c = fc.value === '' ? -1 : +fc.value;
  hits = [];
  for (let i = a ? a.f : 0, end = a ? a.f + a.k : N; i < end; i++) {
    if (c >= 0 && W.c[i] !== c) continue;
    const matchOrig = words.every(w => key[i].includes(w));
    const matchEn = enWords.length > 0 && enWords.every(w => key[i].includes(w));
    if (matchOrig || matchEn) hits.push(i);
  }
  if (words.length) {
    const score = (n, term) => !term ? 4 : n === term ? 0 : n.startsWith(term) ? 1 : n.includes(term) ? 2 : 3;
    const rank = i => { const n = norm(W.n[i]); return Math.min(score(n, s), en !== s ? score(n, en) : 4); };
    const r = new Map(hits.map(i => [i, rank(i)]));
    hits.sort((x, y) => r.get(x) - r.get(y) || own[x] - own[y] || W.n[x].length - W.n[y].length);
  }
  list.innerHTML = ''; shown = 0; $('in').textContent = hits.length.toLocaleString('en') + (hits.length === 1 ? ' item' : ' items'); $('inone').hidden = hits.length > 0; grow();
  syncSelection();
};
const share = () => { const p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); if (fa.value) p.set('addon', fa.value); history.replaceState(null, '', location.pathname + (p + '' ? '?' + p : '') + location.hash); };
let timer;
q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { search(); share(); }, 120); };
fa.onchange = () => { cats(); search(); share(); }; fc.onchange = search;

// ---- one item ----
const open = async (i, jump) => {
  now = i; mark();
  const a = A[own[i]];
  let row;
  try { row = (files[a.s] ||= await get(`wiki/d/${a.s}.json`))[i - a.f]; } catch { if (now === i) view.innerHTML = '<p>This item did not load. Check your connection and pick it again.</p>'; return; }
  if (now !== i) return;
  const [m, out, lore, research, cost, recipe, uses] = row, mn = M[m], ml = W.ML[m], bench = BUILDS.includes(mn) ? 'learn.html#' + mn.toLowerCase().replace(/ /g, '-') : ml >= 0 && ml !== i ? '#' + W.id[ml] : '';
  const where = bench ? `<a href="${bench}">${esc(mn)}</a>` : esc(mn);
  const how = !recipe ? `<p>${mn === 'No recipe' ? 'It has no recipe. You get it another way, or it is part of another item.' : where + '.'}</p>`
    : `<p>Made in: <b>${where}</b></p>` + (recipe.list ? `<div class="craft wide"><div class="flow">${recipe.list.map(cell).join('')}</div>` : `<div class="craft"><div class="nine">${recipe.map(cell).join('')}</div>`) + `<span class="arrow" aria-label="makes"></span><span class="sl out">${pic(W.t[i])}${out > 1 ? `<b class="n">${out}</b>` : ''}</span></div>`;
  const copyLabel = `Copy link to ${W.n[i]}`;
  view.innerHTML = `<div class="show"><div class="gem">${pic(W.t[i], 'xl')}</div></div><p class="meta" id="stale-note" style="margin-top:10px" hidden>Showing <b>${esc(W.n[i])}</b> (outside current search filter).</p><h2 tabindex="-1">${esc(W.n[i])}</h2>
<p class="meta">${a.p ? `<a href="addon/${a.p}.html">${esc(a.n)}</a>` : esc(a.n)}, ${esc(C[W.c[i]])}</p>
${lore ? `<div class="lore"><b>${esc(W.n[i])}</b>${esc(lore)}</div>` : ''}<h3>How to get it</h3>${how}
${research ? `<p>Research: <b>${esc(research)}</b>${cost ? `, ${cost} levels` : ''}</p>` : ''}
${uses.length ? `<h3>Used in ${uses.length} ${uses.length === 1 ? 'recipe' : 'recipes'}</h3><div class="flow" id="uses">${uses.slice(0, 21).map(u => slot(u)).join('')}</div>${uses.length > 21 ? '<button type="button" class="btn alt sm" id="all">Show all</button>' : ''}` : ''}
<div class="foot"><button type="button" class="btn alt sm" id="copy">${esc(copyLabel)}</button><a class="back" href="#il" data-list>Back to the list</a><code>${esc(W.id[i])}</code></div>${W.o[i] === '0' ? '<p class="meta">Stand-in icon: our textures do not have a picture for this item yet.</p>' : ''}`;
  document.title = W.n[i] + ' recipe, Slimefun items';
  const all = $('all'); if (all) all.onclick = () => { $('uses').innerHTML = uses.map(u => slot(u)).join(''); all.remove(); };
  $('copy').onclick = e => { const b = e.currentTarget; navigator.clipboard.writeText(location.origin + location.pathname + '#' + encodeURIComponent(W.id[i])).then(() => { b.textContent = `Copied link to ${W.n[i]}`; setTimeout(() => { if (b.isConnected) b.textContent = copyLabel; }, 1600); }); };
  syncSelection();
  view.scrollTop = 0;
  if (jump && matchMedia('(max-width:980px)').matches) view.scrollIntoView();
};
view.addEventListener('click', e => { if (e.target.closest('[data-list]')) { e.preventDefault(); view.classList.add('idle'); $('in').scrollIntoView(); } });
const go = jump => { let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch {} const i = at.get(id); if (i != null) { view.classList.remove('idle'); open(i, jump); } else if (now < 0 && hits.length > 0) open(at.get('ELECTRIC_MOTOR') ?? hits[0]); };
addEventListener('hashchange', () => go(true));

// The big icon leans towards the pointer.
view.addEventListener('pointermove', e => { const g = view.querySelector('.gem'); if (!g || e.pointerType !== 'mouse') return; const r = g.getBoundingClientRect(); g.style.setProperty('--x', Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 220)) * 26 + 'deg'); g.style.setProperty('--y', Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 220)) * -22 + 'deg'); });

// Tooltip like the one in the game.
const place = (x, y) => { tip.style.left = Math.min(x + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, y - tip.offsetHeight - 10) + 'px'; };
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const s = e.target.closest?.('[data-tip]'); tip.hidden = !s; if (s) { tip.innerHTML = `${esc(s.dataset.tip)}<small>${esc(s.dataset.sub)}</small>`; place(e.clientX, e.clientY); } }, { passive: true });
addEventListener('scroll', () => tip.hidden = true, { passive: true });

const p = new URLSearchParams(location.search);
q.value = p.get('q') || ''; fa.value = p.get('addon') || ''; if (fa.selectedIndex < 0) fa.value = '';
cats(); search(); go(location.hash.length > 1); started = true;
new IntersectionObserver(e => { if (e[0].isIntersecting && shown < hits.length) grow(); }, { root: matchMedia('(max-width:980px)').matches ? null : document.querySelector('.shelf'), rootMargin: '500px' }).observe($('more'));
})();
