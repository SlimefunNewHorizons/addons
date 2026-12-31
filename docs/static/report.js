// Bug reports: the form, the private follow-up page and the public list. Text from other people is only ever set as text.
{
const $ = id => document.getElementById(id), root = $('report'), api = root.dataset.api, form = $('f'), el = form.elements;
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const day = t => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const STATUS = { new: ['New', 'Waiting for a person to read it.'], info: ['Needs information', 'We need a little more to find the cause.'], added: ['Information added', 'Thank you. We will read what you added.'], review: ['Under review', 'We are looking into it.'], fixed: ['Fixed', ''], notbug: ['Not a bug', 'It works this way on purpose, or the cause is outside our files.'], dup: ['Duplicate', ''], solved: ['Closed by the reporter', 'It is solved.'], rejected: ['Closed', 'This report was not accepted, and its content was deleted.'] };
const NEED = { steps: 'The exact steps that cause it', versions: 'The addon file date or version, and the Slimefun and Minecraft versions', log: 'The server log or the Slimefun error report file', photo: 'A photo of the problem', video: 'A video that shows it', addon: 'Which addon the item or machine comes from', alone: 'Whether it still happens with only Slimefun and this addon installed', expected: 'What you expected to happen', when: 'The date and time it happened', spot: 'The world and the coordinates', items: 'The exact items or money, and how many' };
const SAY = { addon: 'Choose an addon, or "I\'m not sure".', page_url: 'Use a valid http:// or https:// page URL without private tokens.', title: 'Write one sentence with at least 10 characters.', detail: 'Tell us a bit more: at least 80 characters.', credit: 'Use 2 to 40 characters, without links or the symbols < > @ #.', premium: 'Java names have 3 to 16 letters, numbers or underscores. If this is another kind of name, clear the box below.', video: 'Use the full https link of a video on YouTube, Streamable, Medal, Twitch, Vimeo, Imgur or Google Drive.', versions: 'Keep each version under 60 characters.',
  photo: 'This photo could not be read, or it is too detailed. Send a screenshot or a smaller PNG, JPG or WebP photo.', log: 'This does not look like a text log. Unzip it first if it ends in .gz or .zip.', size: 'This file is too large.', enough: 'This report cannot take more files or notes.', closed: 'This report is closed. Send a new one if it happens again.', slow: 'You have sent a lot in a short time. Wait an hour and try again.', busy: 'We are busy right now. Try again in a minute.', full: 'We have many reports waiting. Try again tomorrow.',
  text: 'Write at least 10 characters.', missing: 'We could not find this report. Check that the link is complete. It may also have been deleted.', net: 'We could not reach the report service. Check your connection and try again.' };
const say = k => SAY[k] || 'Something went wrong on our side. Try again in a few minutes.';
const stored = () => { try { const l = JSON.parse(localStorage.sfReports || '[]'); return Array.isArray(l) ? l.filter(r => /^\d+\.[\w-]{32}$/.test(r?.ref)) : []; } catch { return []; } };
const store = l => { try { localStorage.sfReports = JSON.stringify(l.slice(0, 40)); return true; } catch { return false; } };
const names = Object.fromEntries([...el.addon.options].filter(o => o.value).map(o => [o.value, o.text])); names['not-sure'] = 'Addon not known yet'; names.server = 'DrakesCraft server'; names.website = 'Website (sf.drakescraft.cl)'; names.security = 'Security & privacy';
const nameOf = s => names[s] || 'Another addon';
const plain = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

async function call(path, body, headers) {
  let r;
  try { r = await fetch(api + path, body === undefined ? {} : { method: 'POST', body: headers ? body : JSON.stringify(body), headers: headers || { 'Content-Type': 'application/json' } }); } catch { throw 'net'; }
  const d = await r.json().catch(() => ({ error: r.status === 413 ? 'size' : r.status === 429 ? 'slow' : 'server' }));
  if (!r.ok) throw d.error || 'server';
  return d;
}
// Make photos smaller before they leave the browser. If it cannot, the server still does it.
async function shrink(file) {
  try {
    const im = await createImageBitmap(file), k = Math.min(1, 1920 / Math.max(im.width, im.height)), c = make('canvas', { width: Math.max(1, Math.round(im.width * k)), height: Math.max(1, Math.round(im.height * k)) }), g = c.getContext('2d');
    g.fillStyle = '#20362a'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); im.close();
    const as = t => new Promise(done => c.toBlob(done, t, .82)); let b = await as('image/webp'); if (b?.type !== 'image/webp') b = await as('image/jpeg');
    return b && b.size < file.size ? b : file;
  } catch { return file; }
}
const sendPhoto = async (ref, file) => { const small = await shrink(file); if (small.size > 9 << 20) throw 'size'; return call('photo', small, PHOTO(ref)); };
const PHOTO = ref => ({ 'Content-Type': 'application/octet-stream', 'X-Report': ref });
const sendLog = (ref, file) => call('log', file, { 'Content-Type': 'text/plain', 'X-Report': ref });

// A photo picker used by the form and by the follow-up page
function picker({ drop, input, button, list, error, room }) {
  const files = [];
  const draw = () => list.replaceChildren(...files.map((f, i) => {
    const img = make('img', { src: URL.createObjectURL(f), alt: f.name }); img.onload = () => URL.revokeObjectURL(img.src);
    return make('figure', {}, img, make('button', { type: 'button', textContent: '×', ariaLabel: `Remove ${f.name}`, onclick: () => { files.splice(i, 1); draw(); button.focus(); } }));
  }));
  const add = l => {
    error.textContent = '';
    for (const f of l) {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) error.textContent = `${f.name || 'That file'} is not a PNG, JPG or WebP photo.`;
      else if (f.size > 40 << 20) error.textContent = `${f.name} is over 40 MB.`;
      else if (files.length >= room()) error.textContent = `You can send up to ${room()} photos here.`;
      else { files.push(f); window.sfx?.stone(); }
    }
    draw();
  };
  button.onclick = () => input.click();
  input.onchange = () => { add(input.files); input.value = ''; };
  for (const [t, on] of [['dragenter', 1], ['dragover', 1], ['dragleave', 0], ['drop', 0]]) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.toggle('over', !!on); if (t === 'drop') add(e.dataTransfer.files); });
  return { files, add, sent(f) { files.splice(files.indexOf(f), 1); draw(); }, clear() { files.length = 0; draw(); } };
}
let paste = null;
addEventListener('paste', e => { const l = [...e.clipboardData?.files || []].filter(f => f.type.startsWith('image/')); if (l.length && paste) { e.preventDefault(); paste.add(l); } });

// ---- the form ----
const shots = picker({ drop: $('drop'), input: $('photos'), button: $('pick'), list: $('thumbs'), error: $('e-photo'), room: () => 4 });
const TEXTS = ['title', 'detail', 'video', 'mc', 'sf', 'ver', 'credit', 'page_url', 'device', 'lang'], PICKS = ['addon', 'place'];
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_');
let key = secret();   // the private half of the link. Kept until the report arrives, so sending twice never makes two reports
const sync = () => {
  const place = el.place.value, old = place === 'old', srv = place === 'drakescraft', web = place === 'web', sec = place === 'security';
  $('old').hidden = !old; $('server').hidden = !srv; $('rest').hidden = old || srv;
  $('sec-note').hidden = !sec;
  $('web-fields').hidden = !web;
  $('addon-wrap').hidden = web;
  $('tech').hidden = web;
  $('video-wrap').hidden = web;
  $('premium-wrap').hidden = web;
  $('unsure').hidden = web || el.addon.value !== 'not-sure';
  el.addon.required = !web && !sec;
  $('lbl-title').textContent = web ? 'What is wrong on the page, in one sentence?' : 'What goes wrong, in one sentence?';
  el.title.placeholder = web ? 'Filter count resets when pressing Back on Addons page' : 'Cargo node stops moving items after a restart';
  $('lbl-detail').textContent = web ? 'Steps to reproduce, what you expected, and what happened instead' : 'What happened, step by step?';
  el.detail.placeholder = web ? '1. Page or button I used…\n2. What I expected…\n3. What happened instead…' : '1. I placed…\n2. I clicked…\n3. I expected… but instead…';
  $('lbl-media').innerHTML = web ? 'Screenshot <span class="opt">optional, helps a lot</span>' : 'Show it <span class="opt">at least one helps a lot</span>';
  $('lbl-credit').textContent = web ? 'Name or handle you want us to show' : 'Minecraft name, or the name you want us to show';
  $('priv-note').textContent = sec
    ? 'Confidential report: nothing (not even the ticket number, addon name, or submission date) is ever published publicly before human review. Do not include passwords or secrets you do not need to share.'
    : 'Do not include passwords, real names or addresses. Your text, photos, video and log stay private: only our team and the AI tools we use to find bugs read them. The list below shows the report number, the addon and the date at once. If we accept the report, it also shows a short title and your credit name.';
  const n = el.detail.value.trim().length; $('count').textContent = n < 80 ? `${80 - n} more characters` : `${n.toLocaleString('en')} of 6,000`; $('count').classList.toggle('good', n >= 80);
};
form.oninput = e => { const x = $('e-' + e.target.name); if (x) { x.textContent = ''; e.target.removeAttribute('aria-invalid'); } if (e.target.name === 'premium') { $('e-credit').textContent = ''; } sync(); try { sessionStorage.sfDraft = JSON.stringify({ key, ...Object.fromEntries([...TEXTS, ...PICKS].map(k => [k, el[k].value])) }); } catch {} };
try { const d = JSON.parse(sessionStorage.sfDraft || '{}'); for (const k of [...TEXTS, ...PICKS]) if (typeof d[k] === 'string') el[k].value = d[k]; if (/^[\w-]{32}$/.test(d.key)) key = d.key; } catch {}
const MARKED = ['addon', 'title', 'detail', 'video', 'credit', 'page_url'];
for (const k of MARKED) el[k].setAttribute('aria-describedby', 'e-' + k);

const fail = (k, text) => { const f = k === 'premium' ? 'credit' : k; $('e-' + f).textContent = text || say(k); if (el[f]) { el[f].setAttribute('aria-invalid', true); return el[f]; } };
const VIDEO = /^https:\/\/((www\.|m\.)?youtube\.com|youtu\.be|(www\.)?streamable\.com|(www\.)?medal\.tv|((www|m|clips)\.)?twitch\.tv|(www\.)?vimeo\.com|(i\.)?imgur\.com|drive\.google\.com)\/\S+$/;
form.onsubmit = async e => {
  e.preventDefault();
  const v = Object.fromEntries([...TEXTS, ...PICKS, 'website'].map(k => [k, el[k].value.trim()])); v.premium = el.premium.checked; v.secret = key;
  form.querySelectorAll('.err').forEach(x => x.textContent = ''); $('msg').textContent = '';
  const web = v.place === 'web', sec = v.place === 'security';
  if (web) { v.place = 'other'; v.addon = 'website'; v.premium = false; v.mc = v.sf = v.ver = v.video = ''; v.kind = 'web'; v.device_browser = v.device || ''; if (v.page_url) v.page_url = v.page_url.split('#')[0]; }
  if (sec) { v.place = 'other'; if (!v.addon) v.addon = 'not-sure'; v.kind = 'security'; v.confidential = true; }
  const log = web ? null : $('log').files[0], wrong = [];
  if (!web && !sec && !v.addon) wrong.push(fail('addon'));
  if (web && v.page_url && !/^https?:\/\/\S+$/i.test(v.page_url)) wrong.push(fail('page_url'));
  if (v.title.length < 10) wrong.push(fail('title'));
  if (v.detail.length < 80) wrong.push(fail('detail'));
  if (!web && v.video && !VIDEO.test(v.video)) wrong.push(fail('video'));
  if (log && log.size > 1 << 20) { $('tech').open = true; $('e-log').textContent = 'This log is over 1 MB. Send only the part with the error.'; wrong.push($('log')); }
  if (v.premium ? !/^\w{3,16}$/.test(v.credit) : v.credit.length < 2 || /https?:|www\.|discord\.gg|[<>@#]/i.test(v.credit)) wrong.push(fail(v.premium && v.credit ? 'premium' : 'credit'));
  if (wrong.length) { wrong[0].focus(); $('msg').textContent = 'Check the fields marked above.'; return; }
  if (web) {
    const meta = [v.page_url && `Page URL: ${v.page_url}`, v.device && `Device/Browser: ${v.device}`, v.lang && `Language: ${v.lang}`].filter(Boolean);
    if (meta.length) v.detail = meta.join('\n') + '\n\n' + v.detail;
  }
  const b = $('send'); b.disabled = true; $('msg').textContent = 'Sending…';
  try {
    const r = await call('new', v), missed = [];
    const kept = store([{ ref: r.ref, title: v.title }, ...stored()]);
    key = secret(); try { delete sessionStorage.sfDraft; } catch {}
    let i = 0;
    for (const f of shots.files) { $('msg').textContent = `Sending photo ${++i} of ${shots.files.length}…`; try { await sendPhoto(r.ref, f); } catch (k) { missed.push(`${f.name}: ${say(k)}`); } }
    if (log) { $('msg').textContent = 'Sending the log…'; try { await sendLog(r.ref, log); } catch (k) { missed.push(`${log.name}: ${say(k)}`); } }
    const name = el.credit.value, premium = el.premium.checked; form.reset(); el.credit.value = name; el.premium.checked = premium; shots.clear(); sync(); $('msg').textContent = '';
    window.sfx?.done(); fresh = { ref: r.ref, id: r.id, missed, kept }; location.hash = 'r=' + r.ref; board();
  } catch (k) {
    const field = MARKED.includes(k) && fail(k === 'credit' && v.premium ? 'premium' : k);
    if (field) field.focus(); $('msg').textContent = field ? 'Check the fields marked above.' : say(k);
  } finally { b.disabled = false; }
};
const mine = () => { const l = stored(); $('mine').hidden = !l.length; $('minelist').replaceChildren(...l.map(r => make('a', { href: '#r=' + r.ref }, make('b', { textContent: '#' + r.ref.split('.')[0] + ' ' }), r.title || 'Report'))); };

// ---- the private follow-up page ----
let fresh = null;
const here = ref => new URLSearchParams(location.hash.slice(1)).get('r') === ref;
const linkBox = ref => {
  const url = location.origin + location.pathname + '#r=' + ref, box = make('input', { readOnly: true, value: url, ariaLabel: 'Private link', onfocus: () => box.select() });
  const copy = make('button', { type: 'button', className: 'btn sm', textContent: 'Copy private link', onclick: () => navigator.clipboard.writeText(url).then(() => { copy.textContent = 'Copied'; window.sfx?.orb(); }, () => box.select()) });
  return make('div', { className: 'link' }, box, copy);
};
const lost = missed => missed.length ? [make('div', { className: 'note' }, make('p', {}, make('b', { textContent: 'The report arrived, but some files did not:' })), ...missed.map(m => make('p', { textContent: m })))] : [];
const thanks = kept => make('p', { textContent: 'Thank you. Copy your private link now: it is the only way to follow this report, and we will not message you.' + (kept ? '' : ' This browser could not save it.') });
const title = t => { const h = make('h1', { textContent: t, tabIndex: -1 }); return h; };
async function follow(ref) {
  const card = $('card'); card.replaceChildren(make('p', { textContent: 'Loading your report…' }));
  let r; try { r = await call('status', { ref }); } catch (k) {
    if (!here(ref)) return;
    const h = title(fresh?.ref === ref ? `Report #${fresh.id} received` : 'Report not available');
    if (fresh?.ref === ref) card.replaceChildren(h, thanks(fresh.kept), ...lost(fresh.missed), linkBox(ref), make('p', { textContent: 'We could not load its status yet.' }), make('button', { type: 'button', className: 'btn sm', textContent: 'Try again', onclick: () => follow(ref) }));
    else card.replaceChildren(h, make('p', { textContent: say(k) }));
    h.focus();
    if (k === 'missing') { store(stored().filter(x => x.ref !== ref)); mine(); } return;
  }
  if (here(ref)) draw(ref, r);
}
function draw(ref, r) {
  const card = $('card'), [name, about] = STATUS[r.status], news = fresh?.ref === ref ? fresh : null, server = r.place === 'drakescraft'; fresh = null;
  const step = { new: 0, info: 1, added: 1, review: 1 }[r.status] ?? 2, last = r.status in { new: 1, info: 1, added: 1, review: 1 } ? 'Result' : name;
  const text = r.status === 'fixed' ? server ? `Solved on ${r.fixed}.` : `Fixed in the file from ${r.fixed}. Download it from the addon page.` : r.status === 'dup' ? `Somebody reported this first, as #${r.dup}.` + (server ? '' : ' Follow it in the list below.') : about;
  const h = title((server ? 'Ticket' : 'Report') + ` #${r.id}` + (news ? ' received' : ''));
  card.replaceChildren(h, ...(news ? [thanks(news.kept), ...lost(news.missed)] : []), linkBox(ref),
    make('div', { className: 'panel state-' + r.status }, make('ol', { className: 'line' }, ...['Received', 'In review', last].map((t, i) => make('li', { className: i <= step ? 'on' : '', textContent: t }))), make('p', { className: 'now' }, make('b', { textContent: name + '. ' }), text),
      ...(r.answer ? [make('div', { className: 'answer' }, make('b', { textContent: 'Answer from our team' }), make('p', { textContent: r.answer }))] : []),
      ...(r.status === 'info' && r.need.length ? [make('p', { textContent: 'Please add:' }), make('ul', {}, ...r.need.map(n => make('li', { textContent: NEED[n] || n })))] : []),
      ...(r.title ? [make('p', { className: 'meta', textContent: nameOf(r.addon) + ': ' + r.title })] : []), make('p', { className: 'meta', textContent: `Sent on ${day(r.created)}. Last change on ${day(r.updated)}. ${r.photos} ${r.photos === 1 ? 'photo' : 'photos'}, ${r.logs} ${r.logs === 1 ? 'log' : 'logs'} and ${r.notes} ${r.notes === 1 ? 'note' : 'notes'} added.` })));
  paste = null;
  if (r.open) {
    const ids = Object.fromEntries(['text', 'video', 'log'].map(k => [k, 'a-' + k])), err = make('small', { className: 'err', role: 'alert' }), msg = make('p', { role: 'status' }), send = make('button', { className: 'btn', textContent: 'Add to the report' });
    const text = make('textarea', { id: ids.text, rows: 5, maxLength: 4000 }), video = make('input', { id: ids.video, type: 'url', maxLength: 200, placeholder: 'https://youtu.be/…' }), log = make('input', { id: ids.log, type: 'file', accept: '.log,.txt,.err,text/plain' });
    const input = make('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, hidden: true }), button = make('button', { type: 'button', className: 'btn sm', textContent: 'Choose photos' }), list = make('div', { className: 'thumbs' }), drop = make('div', { className: 'drop' }, make('p', {}, make('b', { textContent: 'Drop photos here' }), ', paste them, or'), button, input, list);
    const more = r.room.photo ? picker({ drop, input, button, list, error: err, room: () => r.room.photo }) : null; paste = more;
    const f = make('form', { className: 'panel rep2', noValidate: true }, make('h2', { textContent: 'Add information' }), make('label', {}, 'What else should we know?', text), make('label', {}, 'Video link', video), ...(more ? [drop] : []), ...(r.room.log ? [make('label', {}, 'Server log or Slimefun error report, up to 1 MB', log)] : []), err, send, msg);
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; const t = text.value.trim(), v = video.value.trim(), l = log.files[0], photos = more ? [...more.files] : [];
      if (!t && !v && !l && !photos.length) { err.textContent = 'Add some text, a video, a photo or a log first.'; return; }
      if (t && t.length < 10) { err.textContent = say('text'); text.focus(); return; } if (v && !VIDEO.test(v)) { err.textContent = say('video'); video.focus(); return; }
      if (l && l.size > 1 << 20) { err.textContent = 'This log is over 1 MB. Send only the part with the error.'; log.focus(); return; }
      send.disabled = true; msg.textContent = 'Sending…'; let now = r; const missed = [];
      try {
        if (t || v) { now = await call('add', { ref, text: t, video: v }); text.value = video.value = ''; }
        for (const p of photos) try { now = await sendPhoto(ref, p); more.sent(p); } catch (k) { missed.push(`${p.name}: ${say(k)}`); }
        if (l) try { now = await sendLog(ref, l); } catch (k) { missed.push(`${l.name}: ${say(k)}`); }
        if (!here(ref)) return;
        if (!missed.length) window.sfx?.done(); draw(ref, now); card.querySelector('h1').after(...(missed.length ? [make('div', { className: 'note', role: 'alert' }, make('p', {}, make('b', { textContent: 'These files were not added:' })), ...missed.map(m => make('p', { textContent: m })))] : [])); card.querySelector('h1').focus();
      } catch (k) { err.textContent = say(k); msg.textContent = ''; send.disabled = false; }
    };
    card.append(f);
  }
  if (r.open || r.again) {
    const err = make('small', { className: 'err', role: 'alert' }), text = make('textarea', { rows: 4, maxLength: 4000 });
    const go = make('button', { type: 'button', className: 'btn sm', textContent: r.open ? 'It is solved, close it' : 'Open it again', onclick: async () => {
      const t = text.value.trim(); err.textContent = ''; if (!r.open && t.length < 10) { err.textContent = say('text'); text.focus(); return; }
      go.disabled = true; try { const now = await call(r.open ? 'close' : 'reopen', { ref, text: t }); if (here(ref)) draw(ref, now); board(); } catch (k) { go.disabled = false; err.textContent = say(k); } } });
    card.append(make('div', { className: r.open ? 'del' : 'panel rep2' }, ...(r.open ? [] : [make('label', {}, 'Not solved? Tell us what is still wrong. You can do this for 14 days after it closes.', text)]), err, go));
  }
  const sure = make('div', { hidden: true }, make('p', { textContent: 'This deletes your text, photos and logs, and the public line if there is one. It cannot be undone.' }), make('button', { type: 'button', className: 'btn sm', textContent: 'Delete it', onclick: async e => {
    const b = e.target; b.disabled = true; try { await call('withdraw', { ref }); store(stored().filter(x => x.ref !== ref)); const h = title('Report deleted'); card.replaceChildren(h, make('p', { textContent: 'Nothing from it is left in the report service.' })); h.focus(); mine(); board(); } catch (k) { b.disabled = false; b.after(make('p', { textContent: say(k) })); } } }));
  card.append(make('p', { className: 'del' }, make('button', { type: 'button', className: 'plain', textContent: 'Delete my report', onclick: () => { sure.hidden = !sure.hidden; } })), sure);
  h.focus({ preventScroll: true });
}

// ---- the public list ----
let all = [];
const list = () => {
  const a = $('b-addon').value, s = $('b-status').value, l = all.filter(r => (!a || r.addon === a) && (!s || r.status === s));
  $('b-msg').textContent = all.length ? `${l.length} ${l.length === 1 ? 'report' : 'reports'}. New reports show their title after a person reads them.` : 'No reports yet. Yours could be the first.';
  $('blist').replaceChildren(...l.map(r => make('article', { className: 'b ' + r.status, id: 'report-' + r.id }, make('span', { className: 'num', textContent: '#' + r.id }),
    make('div', {}, make('b', { textContent: r.title || 'Waiting for review' }), make('small', { textContent: `${nameOf(r.addon)}, ${day(r.at)}` + (r.title ? `. Reported by ${r.credit || 'a player'}` : '') + (r.fixed ? `. Fixed in the file from ${r.fixed}` : '') + (r.dup ? `. Same as #${r.dup}` : '') })), make('span', { className: 'tag', textContent: STATUS[r.status]?.[0] || r.status }))));
};
async function board() {
  try { all = (await call('list')).reports; } catch { $('b-msg').textContent = 'The list is not available right now. You can still send a report.'; return; }
  const fill = (s, l) => { const v = s.value; s.length = 1; l.forEach(([k, t]) => s.add(new Option(t, k))); s.value = v; if (s.selectedIndex < 0) s.value = ''; };
  fill($('b-addon'), [...new Set(all.map(r => r.addon))].map(a => [a, nameOf(a)]).sort((a, b) => a[1].localeCompare(b[1]))); fill($('b-status'), [...new Set(all.map(r => r.status))].map(s => [s, STATUS[s]?.[0] || s])); list();
}
$('b-addon').onchange = $('b-status').onchange = list;

// report.html#r=<private link> opens a report. report.html#addon=<plugin name>&v=&mc=&sf=&err= fills in the form.
function route() {
  const qs = new URLSearchParams(location.search), q = new URLSearchParams(location.hash.slice(1)), ref = q.get('r');
  $('v-form').hidden = !!ref; $('v-status').hidden = !ref; paste = ref ? null : shots; mine();
  if (ref) { scrollTo(0, 0); follow(ref); return; }
  const kind = qs.get('kind') || q.get('kind');
  if (kind === 'web') {
    el.place.value = 'web';
    if (!el.page_url.value && document.referrer) {
      try { const u = new URL(document.referrer); if (u.origin === location.origin && !u.pathname.endsWith('/report.html')) el.page_url.value = u.origin + u.pathname + u.search; } catch {}
    }
  } else if (kind === 'security') el.place.value = 'security';
  else if (q.has('server')) el.place.value = 'drakescraft';
  const a = q.get('addon'); if (a) { const o = [...el.addon.options].find(o => o.value && (plain(o.value) === plain(a) || plain(o.text) === plain(a))); if (o) el.addon.value = o.value; }
  for (const [k, f] of [['v', 'ver'], ['mc', 'mc'], ['sf', 'sf']]) if (q.get(k)) { el[f].value = q.get(k).slice(0, 60); $('tech').open = true; }
  if (q.get('err') && !el.detail.value) el.detail.value = `The server shows this error:\n${q.get('err').slice(0, 1500)}\n\nWhat I was doing:\n`;
  sync();
}
$('back').onclick = e => { e.preventDefault(); history.pushState(null, '', location.pathname); route(); scrollTo(0, 0); el.place[0].focus({ preventScroll: true }); };
addEventListener('hashchange', route); route(); board();
}
