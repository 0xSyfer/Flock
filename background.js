/* Flock — background service worker: the radar's memory (core.js), market data every minute,
   which X tab runs the live scan, and the messages from X tabs and the popup. */
importScripts('shared.js', 'core.js', 'syfer-pro.js');
const C = self.FlockCore;
const P = self.SyferPro; // free plan and Pro (store builds only: unpacked builds have everything)
P.listen();
const SETTINGS = 'flock:settings';
const DEFAULTS = { paused: false, live: true, pace: 'normal', badges: true, shills: true, alerts: true, alertKinds: { cult: true, surge: true, top: true, xtrend: true } };
// seconds between two searches on X (X allows about 50 searches every 15 minutes)
const PACE = { calm: 60, normal: 35, fast: 22 };

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('flock-tick', { periodInMinutes: 1 }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('flock-tick', { periodInMinutes: 1 }));
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'flock-tick') C.tick().then(checkAlerts).catch((e) => console.warn('[Flock] tick', e));
});

async function settings() {
  const got = await chrome.storage.local.get(SETTINGS);
  return { ...DEFAULTS, ...(got[SETTINGS] || {}) };
}
let soon = 0;
function tickSoon() {
  clearTimeout(soon);
  soon = setTimeout(() => C.tick().then(checkAlerts).catch(() => {}), 4000);
}

// One X tab runs the live scan; if it closes or goes quiet, the next tab that asks takes over.
let scanner = { tabId: null, at: 0 };
let health = null; // the scanning tab's report: searches run on X, how many brought posts back, and why not
chrome.tabs.onRemoved.addListener((id) => {
  if (scanner.tabId === id) scanner = { tabId: null, at: 0 };
});

// Token logos. X's page only shows images from X's own servers or data: URLs, so a DexScreener or CoinGecko
// logo would be blocked there: the worker fetches it and hands it over as a small data: URL (64 px), cached.
const ICONS = 'flock:icons';
let iconMem = null;
let iconSaveT = 0;
const b64 = (buf) => {
  const b = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(out);
};
async function toData(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return '';
    const blob = await r.blob();
    if (blob.size > 4e6) return '';
    try {
      const bmp = await createImageBitmap(blob);
      const S = 64;
      const c = new OffscreenCanvas(S, S);
      const k = Math.max(S / bmp.width, S / bmp.height);
      c.getContext('2d').drawImage(bmp, (S - bmp.width * k) / 2, (S - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
      const out = await c.convertToBlob({ type: 'image/webp', quality: 0.9 });
      return `data:${out.type};base64,${b64(await out.arrayBuffer())}`;
    } catch (_) {
      // an SVG, or a format the worker can't draw: as it is, when small
      if (blob.size > 80000 || !/^image\//.test(blob.type)) return '';
      return `data:${blob.type};base64,${b64(await blob.arrayBuffer())}`;
    }
  } catch (_) {
    return '';
  }
}
async function icons(urls) {
  if (!iconMem) iconMem = (await chrome.storage.local.get(ICONS))[ICONS] || {};
  const out = {};
  const todo = [];
  for (const u of [...new Set(Array.isArray(urls) ? urls : [])].slice(0, 80)) {
    if (typeof u !== 'string' || !/^https:\/\//.test(u)) continue;
    if (u in iconMem) out[u] = iconMem[u];
    else todo.push(u);
  }
  for (let i = 0; i < todo.length; i += 8) {
    const part = todo.slice(i, i + 8);
    const got = await Promise.all(part.map(toData));
    part.forEach((u, j) => { out[u] = iconMem[u] = got[j]; });
  }
  if (todo.length) {
    clearTimeout(iconSaveT);
    iconSaveT = setTimeout(() => {
      // failures aren't kept: a later visit tries again
      const keep = Object.entries(iconMem).filter(([, v]) => v).slice(-600);
      chrome.storage.local.set({ [ICONS]: Object.fromEntries(keep) });
    }, 2000);
  }
  return out;
}

// Alerts: a token becomes a cult, X suddenly talks about it, it enters X's top 3, it trends on X.
// Every X tab shows them next to Flock's golden button; the toolbar icon counts the unseen ones.
const ALERTS = 'flock:alerts';
const UNSEEN = 'flock:unseen';
const LOCKED = 'flock:locked';
let alertBusy = false;
async function checkAlerts() {
  if (alertBusy) return;
  alertBusy = true;
  try {
    const s = await settings();
    const list = await C.alerts(); // always run: a token that qualified while alerts were off doesn't fire later
    if (s.paused || !s.alerts || !list.length) return;
    let show = list.filter((a) => s.alertKinds?.[a.kind] !== false);
    if (!show.length) return;
    // free plan: 2 alerts a day; the others are counted, and the radar says how many Pro would have shown
    const left = await P.left('alert');
    if (left < show.length) {
      const locked = show.length - left;
      show = show.slice(0, left);
      const day = new Date().toDateString();
      const prev = (await chrome.storage.local.get(LOCKED))[LOCKED];
      const n = (prev && prev.d === day ? prev.n : 0) + locked;
      await chrome.storage.local.set({ [LOCKED]: { d: day, n } });
      const xt = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
      for (const tab of xt) chrome.tabs.sendMessage(tab.id, { type: 'flock:locked', n }, () => void chrome.runtime.lastError);
    }
    if (!show.length) return;
    await P.take('alert', show.length);
    const got = await chrome.storage.local.get([ALERTS, UNSEEN]);
    const unseen = (got[UNSEEN] || 0) + show.length;
    await chrome.storage.local.set({ [ALERTS]: [...show, ...(got[ALERTS] || [])].slice(0, 30), [UNSEEN]: unseen });
    chrome.action.setBadgeBackgroundColor({ color: '#F29A12' });
    chrome.action.setBadgeText({ text: String(Math.min(unseen, 99)) });
    const tabs = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
    for (const tab of tabs) chrome.tabs.sendMessage(tab.id, { type: 'flock:alerts', alerts: show }, () => void chrome.runtime.lastError);
  } catch (e) {
    console.warn('[Flock] alerts', e);
  } finally {
    alertBusy = false;
  }
}

const HANDLERS = {
  chart: (m) => C.chart(m.key, m.range),
  lookedUp: (m) => C.lookedUp(m),
  alertUnseen: async () => (await chrome.storage.local.get(UNSEEN))[UNSEEN] || 0,
  locked: async () => {
    const v = (await chrome.storage.local.get(LOCKED))[LOCKED];
    return v && v.d === new Date().toDateString() ? v.n : 0;
  },
  alertList: async () => (await chrome.storage.local.get(ALERTS))[ALERTS] || [],
  alertsSeen: async () => {
    await chrome.storage.local.set({ [UNSEEN]: 0 });
    chrome.action.setBadgeText({ text: '' });
    return true;
  },
  icons: (m) => icons(m.urls),
  shills: (m) => C.shills(m.handles),
  ingest: async (m) => {
    if ((await settings()).paused) return { paused: true };
    const r = await C.ingest(m.tweets);
    if (r.added) tickSoon();
    return r;
  },
  radar: () => C.radar(),
  detail: (m) => C.detail(m.key),
  refresh: async () => {
    await C.tick();
    return C.radar();
  },
  stats: async () => ({ ...(await C.stats()), live: { ...scanner }, health, settings: await settings() }),
  clear: () => C.clear().then(() => ({ cleared: true })),
  settings: () => settings(),
  setSettings: async (m) => {
    const next = { ...(await settings()), ...(m.patch || {}) };
    await chrome.storage.local.set({ [SETTINGS]: next });
    return next;
  },
  'live:claim': async (m, sender) => {
    const tab = sender.tab?.id ?? null;
    const s = await settings();
    await P.ready();
    if (s.pace === 'fast' && !P.can('fast')) s.pace = 'normal'; // Fast pace comes with Pro
    if (tab != null && (m.force || !scanner.tabId || scanner.tabId === tab || Date.now() - scanner.at > 90000)) scanner = { tabId: tab, at: Date.now() };
    return { leader: tab != null && scanner.tabId === tab, on: s.live && !s.paused, pace: PACE[s.pace] || PACE.normal };
  },
  nextQuery: () => C.nextQuery(),
  trends: async (m) => {
    if ((await settings()).paused) return { paused: true };
    const r = await C.trends(m.trends);
    if (r.crypto) tickSoon();
    return r;
  },
  diag: async (m, sender) => {
    if (sender.tab?.id === scanner.tabId) health = { ...m.diag, at: Date.now() };
    return true;
  },
  measured: async (m) => {
    const r = await C.measure(m);
    tickSoon();
    return r;
  },
};
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const h = HANDLERS[msg?.type];
  if (!h) return false;
  Promise.resolve().then(() => h(msg, sender)).then(
    (r) => reply({ ok: true, data: r }),
    (e) => reply({ ok: false, error: String(e?.message || e) }),
  );
  return true;
});
