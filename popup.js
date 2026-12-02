/* Flock — toolbar popup: the most talked-about tickers, open the radar, live scan and its pace, pause, forget. */
const F = self.Flock;
const $ = (s) => document.querySelector(s);
$('#bird').innerHTML = F.mascot('idle');
let kinds = {};
const ask = (msg) => new Promise((r) => chrome.runtime.sendMessage(msg, (res) => r(res || { ok: false })));

async function paint() {
  const s = await ask({ type: 'stats' });
  if (!s.ok) return;
  const d = s.data;
  $('#tokens').textContent = F.fmtNum(d.tokens);
  $('#posts').textContent = F.fmtNum(d.measured);
  $('#forming').textContent = F.fmtNum(d.forming);
  $('#bird').innerHTML = F.mascot(d.forming ? 'excited' : d.settings.live ? 'working' : 'idle');
  $('#top').innerHTML = d.top.length
    ? d.top.map((t) => `<li><b>${t.ticker ? `$${F.esc(t.ticker)}` : F.esc(t.address.slice(0, 6))}</b><span>${t.talk.perHour != null ? `${F.fmtNum(t.talk.perHour)}/h on X` : 'measuring…'}${t.market?.mcap != null ? ` · ${F.fmtUSD(t.market.mcap)}` : ''}</span><em class="${t.stage}" title="Cult score">${t.score}</em></li>`).join('')
    : '<li class="none">Nothing yet: keep an X tab open, Flock listens by itself.</li>';
  // is the live search on X working? (reported by the scanning tab)
  const h = d.health;
  const hp = $('#health');
  hp.hidden = !(d.settings.live && h && (h.searches || h.trendsAt));
  if (!hp.hidden) {
    const bad = h.searches >= 2 && !h.withPosts && h.problem;
    hp.classList.toggle('bad', !!bad);
    hp.textContent = bad ? `Live search on X isn’t working yet: ${h.problem}`
      : [h.searches ? `X search: ${h.withPosts}/${h.searches} with posts, ${F.fmtNum(h.posts)} read` : '', h.trendsAt ? `${h.trends} crypto trends on X` : ''].filter(Boolean).join(' · ');
  }
  // alerts: switch, kinds, the last ones
  $('#alerts').checked = d.settings.alerts !== false;
  for (const b of document.querySelectorAll('#kinds [data-k]')) b.classList.toggle('on', d.settings.alertKinds?.[b.dataset.k] !== false);
  kinds = { cult: true, surge: true, top: true, xtrend: true, ...(d.settings.alertKinds || {}) };
  const al = await ask({ type: 'alertList' });
  const KIND = { cult: 'Cult forming', surge: 'Talk is surging', top: 'Talked about now', xtrend: 'Trending on X' };
  $('#alog').innerHTML = (al.ok ? al.data : []).slice(0, 4).map((a) => `<li><b>${a.token.ticker ? `$${F.esc(a.token.ticker)}` : '?'}</b><span>${KIND[a.kind] || ''} · ${F.fmtAge(a.at)} ago</span></li>`).join('');
  ask({ type: 'alertsSeen' });
  $('#live').checked = !!d.settings.live;
  $('#paused').checked = !!d.settings.paused;
  for (const b of document.querySelectorAll('#pace [data-p]')) b.classList.toggle('on', b.dataset.p === d.settings.pace);
  $('#sub').textContent = d.settings.paused ? 'Paused' : d.settings.live ? (d.live.tabId ? 'Live: scanning X' : 'Live: open an X tab') : 'Live scan off';
}

$('#open').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && /^https:\/\/(x|twitter)\.com\//.test(tab.url || '')) {
    chrome.tabs.sendMessage(tab.id, { type: 'flock:open' }, () => void chrome.runtime.lastError);
  } else {
    await chrome.storage.local.set({ 'flock:open': Date.now() });
    chrome.tabs.create({ url: 'https://x.com/home' });
  }
  window.close();
});
$('#live').addEventListener('change', async (e) => {
  await ask({ type: 'setSettings', patch: { live: e.target.checked } });
  paint();

// Store builds: which plan, and the way to Pro. Unpacked builds show nothing new.
self.SyferPro?.ready().then(async (s) => {
  if (s.tier === 'dev') return;
  const b = $('#plan');
  b.hidden = false;
  if (s.tier === 'pro') {
    b.textContent = `Flock ${SyferPro.label()}`;
    b.disabled = true;
    return;
  }
  b.innerHTML = `Free plan · ${await SyferPro.left('alert')} of ${SyferPro.cap('alert')} alerts left today · <b>Go Pro</b>`;
  b.addEventListener('click', () => SyferPro.sheet());
});
});
$('#pace').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  if (b.dataset.p === 'fast' && self.SyferPro && !SyferPro.can('fast')) return SyferPro.sheet('fast');
  await ask({ type: 'setSettings', patch: { pace: b.dataset.p } });
  paint();
});
$('#alerts').addEventListener('change', async (e) => {
  await ask({ type: 'setSettings', patch: { alerts: e.target.checked } });
  paint();
});
$('#kinds').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  kinds = { ...kinds, [b.dataset.k]: !b.classList.contains('on') };
  await ask({ type: 'setSettings', patch: { alertKinds: kinds } });
  paint();
});
$('#paused').addEventListener('change', async (e) => {
  await ask({ type: 'setSettings', patch: { paused: e.target.checked } });
  paint();
});
$('#clear').addEventListener('click', async () => {
  if (!confirm('Forget every post and ticker Flock has seen?')) return;
  await ask({ type: 'clear' });
  paint();
});
paint();
