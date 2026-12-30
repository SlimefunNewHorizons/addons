// Commit list: filters, and a check for commits newer than the last site build.
{
const $ = id => document.getElementById(id), log = $('log'), q = $('q'), pr = $('pr'), au = $('au'), up = $('up');
const run = () => {
  const s = q.value.trim().toLowerCase(); let n = 0;
  for (const day of log.children) {
    let any = 0;
    for (const e of day.querySelectorAll('.commit')) { const ok = (up.checked || e.dataset.up === '0') && (!pr.value || e.dataset.p === pr.value) && (!au.value || e.dataset.a === au.value) && (!s || e.textContent.toLowerCase().includes(s)); e.hidden = !ok; any += ok; }
    day.hidden = !any; n += any;
  }
  $('n').textContent = n + (n === 1 ? ' commit shown.' : ' commits shown.'); $('none').hidden = n > 0;
};
q.oninput = pr.onchange = au.onchange = up.onchange = run;
const want = new URLSearchParams(location.search).get('project'); if (want) { pr.value = want; if (pr.selectedIndex < 0) pr.value = ''; else up.checked = true; }
run();

const checked = $('live').dataset.checked, api = u => fetch('https://api.github.com/' + u).then(r => r.ok ? r.json() : Promise.reject(r.status));
const KIND = { feat: ['New', 'new'], fix: ['Fix', 'fix'], perf: ['Faster', 'new'] };
const row = (repo, ref, c) => {
  const head = c.commit.message.split('\n')[0].replace(/\s*\[skip ci\]/i, ''), m = head.match(/^([a-z]+)(?:\(([^)]*)\))?!?:\s*(.+)$/i), by = c.author?.login || c.commit.author.name, e = document.createElement('article');
  const kind = m ? KIND[m[1].toLowerCase()] : ['Change', ''], upkeep = m ? !kind : /^merge /i.test(head) || by.endsWith('[bot]'), t = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  e.className = 'commit fresh'; e.dataset.up = +upkeep; e.dataset.p = repo; e.dataset.a = by;
  const a = t('a', 'msg', m ? m[3][0].toUpperCase() + m[3].slice(1) : head); a.href = `https://github.com/SlimefunNewHorizons/${encodeURIComponent(repo)}/commit/${c.sha}`;
  const box = document.createElement('div'); box.append(a, t('span', 'meta', `${repo}, ${ref}, by ${by}`)); e.append(t('b', 'kind ' + (upkeep ? '' : kind?.[1] || ''), upkeep ? 'Upkeep' : kind?.[0] || 'Change'), box, t('time', 'meta', 'just in')); return e;
};
(async () => {
  try {
    const pushes = (await api('orgs/SlimefunNewHorizons/events?per_page=100')).filter(e => e.type === 'PushEvent' && e.created_at > checked), seen = new Set(), jobs = [];
    for (const e of pushes) { const repo = e.repo.name.split('/')[1], ref = e.payload.ref.replace('refs/heads/', ''), k = repo + ' ' + ref; if (!seen.has(k) && jobs.length < 5) { seen.add(k); jobs.push(api(`repos/SlimefunNewHorizons/${repo}/commits?sha=${encodeURIComponent(ref)}&since=${checked}&per_page=10`).then(l => l.map(c => [repo, ref, c]))); } }
    const have = new Set([...log.querySelectorAll('[data-id]')].map(e => e.dataset.id)), news = (await Promise.allSettled(jobs)).flatMap(r => r.value || []).filter(([, , c]) => !have.has(c.sha.slice(0, 10)) && have.add(c.sha.slice(0, 10)));
    if (news.length) { news.sort((a, b) => b[2].commit.committer.date.localeCompare(a[2].commit.committer.date)); const day = document.createElement('div'); day.append(Object.assign(document.createElement('h3'), { textContent: 'New since this page was built' }), ...news.map(n => row(...n))); log.prepend(day); run(); }
    $('live').textContent = $('live').textContent.replace('This list updates every three hours.', news.length ? `Your browser found ${news.length} newer ${news.length === 1 ? 'commit' : 'commits'}.` : 'Your browser checked GitHub and there is nothing newer.');
  } catch { /* GitHub limits visitors without an account; the built list is still complete up to its date. */ }
})();
}
