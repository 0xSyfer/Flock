/* Flock — the live radar on X.
   - Forwards the token posts inject.js reads (your feed and Flock's own searches) to the background.
   - Live scan: one X tab keeps a hidden search frame open and runs one search after another
     ("$TICKER" to measure how much X talks about it, broad searches to find new ones).
   - The radar (a tab on the right edge): every ticker X talks about, ranked as you choose, a page per token,
     and a small score next to $tickers in posts. Never posts, likes or follows anything. */
(() => {
  if (window.__flockApp) return;
  window.__flockApp = true;
  if (window.top !== window) return; // the hidden search frame only reads (inject.js)
  const F = self.Flock;
  const esc = F.esc;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------------------------------------------------------- talking to the background
  let dead = false;
  function send(msg) {
    return new Promise((resolve) => {
      if (dead || !chrome.runtime?.id) {
        dead = true;
        return resolve({ ok: false, error: 'Flock was updated: reload this tab.' });
      }
      try {
        chrome.runtime.sendMessage(msg, (r) => {
          const e = chrome.runtime.lastError;
          resolve(e ? { ok: false, error: e.message } : r || { ok: false, error: 'no answer' });
        });
      } catch (_) {
        dead = true;
        resolve({ ok: false, error: 'Flock was updated: reload this tab.' });
      }
    });
  }

  // ---------------------------------------------------------------- posts → background
  const live = { leader: false, on: false, pace: 35, frame: null, alive: false, coll: [], done: null, rate: 0, rateUntil: 0, label: '', manual: [], manualLeft: 0, manualIds: new Set(), ops: [] };
  // how the live scan is doing, shown under the radar and in the popup (so a silent failure is visible)
  const diag = { searches: 0, answered: 0, withPosts: 0, posts: 0, timeouts: 0, refused: 0, rate: 0, replay: null, trends: 0, trendsAt: 0, last: null, problem: '' };
  let queue = [];
  let flushT = 0;
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || !d.__flock || e.origin !== location.origin) return;
    const fromFrame = !!live.frame && e.source === live.frame.contentWindow;
    if (e.source !== window && !fromFrame) return;
    if (d.__flock === 'tweets' && Array.isArray(d.tweets)) {
      queue.push(...d.tweets);
      if (fromFrame) {
        live.coll.push(...d.tweets);
        if (live.manualLeft) for (const t of d.tweets) live.manualIds.add(t.id);
      }
      clearTimeout(flushT);
      flushT = setTimeout(flush, 1000);
    } else if (d.__flock === 'trends' && Array.isArray(d.trends)) {
      // X's own trending lists: the sidebar of this page, or Explore › Trending in the hidden frame
      send({ type: 'trends', trends: d.trends }).then((r) => {
        if (r.ok && r.data?.crypto) {
          diag.trends = r.data.crypto;
          diag.trendsAt = Date.now();
        }
      });
    } else if (fromFrame && d.__flock === 'frame-hello') live.alive = true;
    else if (fromFrame && d.__flock === 'frame-op') {
      live.ops.push(`${d.op} ${d.status}${d.via === 'replay' ? ' (replay)' : ''}`);
      live.ops = live.ops.slice(-12);
    } else if (fromFrame && d.__flock === 'frame-done') live.done = d;
    else if (fromFrame && d.__flock === 'frame-rate') live.rate = d.reset || 1;
  });
  async function flush() {
    clearTimeout(flushT);
    const batch = queue.splice(0, 400);
    if (!batch.length) return;
    await send({ type: 'ingest', tweets: batch });
    // the accounts of these posts may have a new last token: their pills are asked again
    let again = false;
    for (const t of batch) {
      const k = t.user?.handle?.toLowerCase();
      if (k && shill.has(k)) {
        shill.delete(k);
        again = true;
      }
    }
    if (again) setTimeout(paintShills, 50);
    if (queue.length) return flush();
  }

  // ---------------------------------------------------------------- live scan
  const pageURL = (kind, q, pages) => (kind === 'trends'
    ? '/explore/tabs/trending?flock_frame=1&flock_kind=trends'
    : `/search?q=${encodeURIComponent(q)}&src=typed_query&f=live&flock_frame=1&flock_pages=${pages}`);
  function newFrame(kind, q, pages) {
    live.frame?.remove();
    const el = document.createElement('iframe');
    el.src = pageURL(kind, q, pages);
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:900px;border:0;opacity:0.01;pointer-events:none;z-index:2147482000;';
    document.documentElement.appendChild(el);
    live.frame = el;
    live.alive = false;
  }
  // why a search brought nothing back, in plain words, from what X answered in the frame
  function explain(d, ops) {
    if (live.rate) return 'X asked Flock to slow down.';
    if (!live.alive) return 'X didn’t open in Flock’s hidden frame.';
    const search = ops.filter((o) => /^Search/i.test(o));
    if (!search.length) return ops.length ? `X opened but didn’t run the search (it loaded ${ops.slice(-3).join(', ')}).` : 'X opened but sent nothing back.';
    const bad = search.find((o) => !/ 200/.test(o));
    if (bad) return `X refused the search (${bad}).`;
    return d ? '' : 'X was too slow to answer.';
  }
  // one job in the hidden frame (a search, or X's trending list) → the posts X showed for it
  async function runQuery(q, pages, kind = 'search') {
    live.coll = [];
    live.done = null;
    live.rate = 0;
    live.ops = [];
    if (!live.frame || !live.alive) newFrame(kind, q, pages);
    else live.frame.contentWindow.postMessage({ __flock: 'go', kind, q, pages }, location.origin);
    const t0 = Date.now();
    while (!live.done && !live.rate && Date.now() - t0 < 40000) await wait(300);
    const d = live.done;
    live.answered = !!(d && d.answered); // X really ran the search (an empty answer is still an answer)
    if (live.rate) {
      live.rateUntil = live.rate > 1e9 ? live.rate * 1000 + 5000 : Date.now() + 15 * 60000;
      diag.rate++;
    }
    if (!d && !live.rate) live.alive = false; // no answer at all: a fresh frame next time
    await flush();
    const posts = live.coll.slice();
    if (kind === 'search') {
      diag.searches++;
      if (d?.answered) diag.answered++;
      if (!d) diag.timeouts++;
      if (posts.length) {
        diag.withPosts++;
        diag.posts += posts.length;
      }
      if (d?.replay != null) diag.replay = d.replay;
      const problem = posts.length ? '' : explain(d, live.ops);
      if (/refused/.test(problem)) diag.refused++;
      diag.last = { q, n: posts.length, at: Date.now(), via: d?.via || '', problem, ops: live.ops.slice(-6) };
      if (posts.length) diag.problem = '';
      else if (problem && diag.withPosts === 0) diag.problem = problem;
      console.info(`[Flock] search “${q}”: ${posts.length} posts${d?.via ? ` via ${d.via}` : ''}${problem ? ` · ${problem}` : ''}${live.ops.length ? ` · X: ${live.ops.join(', ')}` : ''}`);
      send({ type: 'diag', diag });
    }
    return posts;
  }
  const DISCOVERY = ['X trends', 'pump.fun OR dexscreener OR gmgn', '"CA:" OR "ca:"', 'memecoin OR "just launched" OR CTO', '$SOL OR $ETH OR $BTC'];
  async function liveLoop() {
    for (;;) {
      if (dead) return;
      const c = await send({ type: 'live:claim', force: live.manual.length > 0 });
      live.leader = !!(c.ok && c.data.leader);
      live.on = !!(c.ok && c.data.on);
      live.pace = c.ok ? c.data.pace : 35;
      if (!live.leader || (!live.on && !live.manual.length)) {
        live.label = !c.ok ? '' : !live.on ? 'Live scan paused' : 'Live scan runs in another X tab';
        if (live.frame && !live.leader) {
          live.frame.remove();
          live.frame = null;
        }
        render();
        await wait(15000);
        continue;
      }
      if (Date.now() < live.rateUntil) {
        live.label = `X asked Flock to slow down · back at ${new Date(live.rateUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        render();
        await wait(10000);
        continue;
      }
      let q = live.manual.shift();
      if (!q) {
        const n = await send({ type: 'nextQuery' });
        q = n.ok ? n.data : null;
      }
      if (!q) {
        await wait(10000);
        continue;
      }
      live.label = q.kind === 'measure' ? `measuring ${q.q}` : q.kind === 'trends' ? 'reading X’s trends' : q.kind === 'lookup' ? `looking up the last token of ${q.handles.length} account${q.handles.length > 1 ? 's' : ''}` : `searching “${q.q}”`;
      render();
      const posts = await runQuery(q.q, q.pages || 1, q.kind === 'trends' ? 'trends' : 'search');
      // a search X never ran says nothing about a ticker: only real answers become a measure
      if (q.kind === 'lookup' && live.answered) {
        const found = [...new Set(posts.map((p) => p.user?.handle?.toLowerCase()).filter(Boolean))];
        diag.lookups = (diag.lookups || 0) + q.handles.length;
        diag.lookFound = (diag.lookFound || 0) + found.filter((h) => q.handles.includes(h)).length;
        console.info(`[Flock] looked up ${q.handles.map((h) => '@' + h).join(' ')}: ${found.length ? `a $ticker for ${found.map((h) => '@' + h).join(' ')}` : 'no $ticker post'}`);
        await send({ type: 'lookedUp', handles: q.handles, found, full: posts.length >= 18 });
        for (const h of q.handles) shill.delete(h); // their pills are asked again now
        paintShills();
      }
      if (q.kind === 'measure' && live.answered) await send({ type: 'measured', key: q.key, ticker: q.ticker, posts: posts.map((p) => ({ id: p.id, t: p.createdAt, a: p.user?.id })) });
      if (q.manual) {
        live.manualLeft = Math.max(0, live.manualLeft - 1);
        if (!live.manualLeft) {
          const n = live.manualIds.size;
          ui.flash = n ? `Scan done: ${n} post${n > 1 ? 's' : ''} about tokens read.` : 'Scan done: X showed no new posts about tokens.';
          send({ type: 'refresh' });
        }
      }
      if (ui.open) loadRadar();
      // a short pause between manual searches, the live pace otherwise (X allows ~50 searches per 15 minutes)
      await wait(live.manual.length ? 1500 : live.pace * 1000 * (0.8 + Math.random() * 0.4));
    }
  }
  function scanNow(queries) {
    live.manual.push(...queries.map((q) => (q === 'X trends' ? { kind: 'trends', q, pages: 1, manual: true } : { kind: 'discover', q, pages: 3, manual: true })));
    live.manualLeft = live.manual.length;
    live.manualIds = new Set();
    ui.flash = 'Scanning X…';
    render();
  }

  // ---------------------------------------------------------------- state
  const ui = { unseen: 0, fabPos: null, range: '6h', open: false, view: 'radar', key: '', filter: 'all', sort: 'talk', radar: null, detail: null, flash: '', settings: { badges: true } };
  let W = null;
  function themeOf() {
    const m = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
    return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 < 128 ? 'dark' : 'light';
  }
  async function loadRadar() {
    const r = await send({ type: 'radar' });
    if (r.ok) ui.radar = r.data;
    render();
    paintBadges();
    paintShills();
  }
  async function loadDetail(key) {
    fetchChart(key, ui.range);
    const r = await send({ type: 'detail', key });
    ui.detail = r.ok ? r.data : null;
    render();
  }

  // ---------------------------------------------------------------- the panel (shadow DOM)
  function mount() {
    if (W) return;
    const host = document.createElement('flock-radar');
    host.style.cssText = 'all:initial;position:fixed;inset:auto;z-index:2147482500;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${self.FLOCK_CSS}</style><div class="wrap"><button class="fab" title="Flock: live crypto radar (drag to move it)">${F.mascot('idle')}<em hidden></em><i class="dot"></i></button><div class="toasts"></div><aside class="drawer" hidden></aside></div>`;
    document.documentElement.appendChild(host);
    W = { host, root, wrap: root.querySelector('.wrap'), tab: root.querySelector('.fab'), drawer: root.querySelector('.drawer'), snap: { right: 20, bottom: 96 }, size: 52 };
    W.toasts = root.querySelector('.toasts');
    W.toasts.addEventListener('click', onToastClick);
    dragFab(() => open(!ui.open));
    requestAnimationFrame(centerBird);
    snapFab();
    setInterval(snapFab, 4000); // X draws its buttons late and moves them when a drawer opens
    addEventListener('resize', () => snapFab());
    chrome.storage.local.get(FAB_KEY).then((got) => {
      ui.fabPos = got?.[FAB_KEY] || null;
      placeFab();
    }).catch(() => {});
    W.drawer.addEventListener('click', onClick);
    W.drawer.addEventListener('pointermove', chartHover);
    W.drawer.addEventListener('pointerleave', chartHover);
    W.drawer.addEventListener('change', (e) => {
      if (e.target.matches('select.sort')) {
        ui.sort = e.target.value;
        ui.keepScroll = false;
        render();
      }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.open) open(false); });
  }
  // ---------------------------------------------------------------- the button
  // Closed, Flock is a square button with X's size and corners (Grok, Messages) and the family's glass face.
  // Until you move it, it sits right above X's buttons, or above another extension's button that sits there.
  // Drag it anywhere: it stays exactly where you drop it (no snapping). A button only moves when you move it,
  // or when X's own buttons move.
  const FAB_KEY = 'flock:fab';
  // The button's face, the same in every app of the family (Aurora, Flock): frosted glass with X's own
  // shadow all around it. Keep this function identical in both projects.
  function glassFace(dark, xShadow) {
    return dark
      ? { bg: 'linear-gradient(155deg, rgba(64,64,72,.62), rgba(22,22,26,.5))', border: '1px solid rgba(255,255,255,.16)', shadow: `${xShadow}, 0 6px 18px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.12)`, hover: 'rgba(255,255,255,.08)', ring: '#000' }
      : { bg: 'linear-gradient(155deg, rgba(255,255,255,.86), rgba(255,255,255,.52))', border: '1px solid rgba(255,255,255,.8)', shadow: `${xShadow}, 0 6px 18px rgba(15,20,25,.08), inset 0 1px 0 rgba(255,255,255,.95), inset 0 0 0 .5px rgba(15,20,25,.08)`, hover: 'rgba(255,255,255,.35)', ring: '#fff' };
  }
  function fabBox(el) {
    let best = null;
    for (let n = el, i = 0; n && n !== document.body && i < 7; n = n.parentElement, i++) {
      const r = n.getBoundingClientRect();
      if (r.width >= 36 && r.width <= 88 && Math.abs(r.width - r.height) <= 4) {
        if (parseFloat(getComputedStyle(n).borderTopLeftRadius) >= 6) best = n;
      } else if (best) break;
    }
    return best;
  }
  function isFixed(el) {
    for (let n = el, i = 0; n && n !== document.body && i < 18; n = n.parentElement, i++) if (getComputedStyle(n).position === 'fixed') return true;
    return false;
  }
  function xFabs() {
    const found = new Set();
    for (const dx of [16, 28, 44, 60, 76]) {
      for (let y = innerHeight - 16; y > innerHeight - 460; y -= 12) {
        const el = document.elementFromPoint(innerWidth - dx, y);
        if (!el || el === document.body || el === document.documentElement || /^(flock|aurora|snip|sniff)-/i.test(el.tagName)) continue;
        const b = fabBox(el);
        if (b) found.add(b);
      }
    }
    return [...found].filter(isFixed).map((el) => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top);
  }
  // something fixed and clickable of X's, or another extension's button, at this spot?
  function blocked(right, bottom, size) {
    const m = 8;
    const x0 = innerWidth - right - size - m;
    const y0 = innerHeight - bottom - size - m;
    const s = size + 2 * m;
    for (const fx of [0.5, 0.06, 0.94]) {
      for (const fy of [0.5, 0.06, 0.94]) {
        const el = document.elementFromPoint(x0 + s * fx, y0 + s * fy);
        if (!el || el === document.body || el === document.documentElement || el === W.host || /^flock-/i.test(el.tagName)) continue;
        const host = el.tagName.includes('-') && el.shadowRoot;
        if (host && el.dataset.fab && el.dataset.fab !== 'auto') continue; // moved by you, or open: never pushes Flock
        if (isFixed(el) && (el.closest('a, button, [role="button"], [role="link"]') || host)) return true;
      }
    }
    return false;
  }
  const clearBg = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
  function themeLook() {
    if (themeOf() === 'light') return { radius: 16, bg: 'rgb(255, 255, 255)', border: '1px solid rgb(207, 217, 222)', shadow: 'rgba(101, 119, 134, 0.2) 0px 0px 15px, rgba(101, 119, 134, 0.15) 0px 0px 3px 1px', hover: 'rgba(15, 20, 25, 0.06)' };
    const bg = getComputedStyle(document.body).backgroundColor;
    const dim = ((bg.match(/[\d.]+/g) || [0, 0, 0]).map(Number)[2] || 0) > 30;
    return { radius: 16, bg: dim ? bg : 'rgb(0, 0, 0)', border: `1px solid ${dim ? 'rgb(56, 68, 77)' : 'rgb(47, 51, 54)'}`, shadow: 'rgba(255, 255, 255, 0.2) 0px 0px 15px, rgba(255, 255, 255, 0.15) 0px 0px 3px 1px', hover: 'rgba(231, 233, 234, 0.1)' };
  }
  function lookOf(el, look) {
    const r0 = el.getBoundingClientRect();
    const rad = getComputedStyle(el).borderTopLeftRadius;
    const radius = rad.endsWith('%') ? (r0.width * parseFloat(rad)) / 100 : parseFloat(rad);
    let bg = '', border = '', shadow = '';
    for (let n = el, i = 0; n && i < 3; n = n.parentElement, i++) {
      const r = n.getBoundingClientRect();
      if (Math.abs(r.width - r0.width) > 3 || Math.abs(r.height - r0.height) > 3) break;
      const cs = getComputedStyle(n);
      if (!bg && !clearBg(cs.backgroundColor)) bg = cs.backgroundColor;
      if (!border && parseFloat(cs.borderTopWidth) > 0) border = `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`;
      if (!shadow && cs.boxShadow && cs.boxShadow !== 'none') shadow = cs.boxShadow;
    }
    return { ...look, radius: Math.min(radius || look.radius, r0.width / 2), bg: bg || look.bg, border: border || look.border, shadow: shadow || look.shadow };
  }
  function snapFab() {
    if (!W) return;
    W.host.style.pointerEvents = 'none'; // our own button must not hide what's under it from the hit test
    W.tab.style.visibility = 'hidden';
    let look = themeLook();
    let size = 52;
    let base = { right: 20, bottom: 96 };
    let snap = base;
    try {
      const fabs = xFabs();
      if (fabs.length) {
        const top = fabs[0];
        const gap = fabs[1] ? Math.max(6, Math.round(fabs[1].r.top - top.r.bottom)) : 12;
        size = Math.round(top.r.width);
        base = { right: Math.max(0, Math.round(innerWidth - top.r.right)), bottom: Math.round(innerHeight - top.r.top + gap) };
        look = lookOf(top.el, look);
        W.gap = gap;
      }
      // keep the spot it has while X's buttons stay put and nothing sits on it: it never slides into a gap
      const prev = W.base && W.base.right === base.right && W.base.bottom === base.bottom && W.size === size && W.snap;
      if (prev && prev.bottom >= base.bottom && !blocked(prev.right, prev.bottom, size)) snap = prev;
      else {
        snap = { ...base };
        for (let i = 0; i < 60 && blocked(snap.right, snap.bottom, size); i++) snap.bottom += 8; // climb above whatever is there
      }
    } catch (_) { /* layout not ready */ }
    W.base = base;
    W.host.style.pointerEvents = '';
    W.tab.style.visibility = '';
    const st = W.wrap.style;
    st.setProperty('--fab', `${size}px`);
    st.setProperty('--fab-radius', `${look.radius}px`); // X's size and corners
    const face = glassFace(themeOf() !== 'light', look.shadow);
    const ts = W.tab.style;
    ts.setProperty('--fab-bg', face.bg);
    ts.setProperty('--fab-border', face.border);
    ts.setProperty('--fab-shadow', face.shadow);
    ts.setProperty('--fab-hover', face.hover);
    ts.setProperty('--fab-ring', face.ring);
    W.size = size;
    centerBird();
    W.snap = snap;
    placeFab();
  }
  // the bird's drawing isn't centered in its own box (tuft on top, wings on the sides): frame what it draws
  function centerBird() {
    const svg = W?.tab.querySelector('svg.flock-bird');
    if (!svg || svg.dataset.framed) return;
    try {
      const b = svg.getBBox();
      if (!b.width || !b.height) return;
      const s = Math.max(b.width, b.height) * 1.02;
      svg.setAttribute('viewBox', `${(b.x + b.width / 2 - s / 2).toFixed(1)} ${(b.y + b.height / 2 - s / 2).toFixed(1)} ${s.toFixed(1)} ${s.toFixed(1)}`);
      svg.dataset.framed = '1';
    } catch (_) { /* not drawn yet */ }
  }
  function placeFab() {
    if (!W) return;
    const pos = ui.fabPos || W.snap;
    const size = W.size || 52;
    W.host.dataset.fab = ui.open ? 'open' : ui.fabPos ? 'free' : 'auto';
    W.tab.style.right = `${Math.round(Math.max(4, Math.min(innerWidth - size - 4, pos.right)))}px`;
    W.tab.style.bottom = `${Math.round(Math.max(4, Math.min(innerHeight - size - 4, pos.bottom)))}px`;
    if (toasts.shown.length) fitToasts();
  }
  function dragFab(onTap) {
    const el = W.tab;
    let start = null;
    let moved = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = el.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, right: innerWidth - r.right, bottom: innerHeight - r.bottom };
      moved = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) return;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
      moved = true;
      W.wrap.classList.add('dragging');
      ui.fabPos = { right: start.right - (e.clientX - start.x), bottom: start.bottom - (e.clientY - start.y) };
      placeFab();
    });
    const end = () => {
      if (!start) return;
      start = null;
      W.wrap.classList.remove('dragging');
      if (!moved) return;
      placeFab(); // it stays exactly where it was dropped
      chrome.storage.local.set({ [FAB_KEY]: ui.fabPos }).catch(() => {});
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', () => {
      if (moved) moved = false; // that was a drag, not a click
      else onTap();
    });
  }

  function open(on = true) {
    mount();
    ui.open = on;
    if (on) ui.unseen = 0;
    W.drawer.hidden = !on;
    W.wrap.dataset.theme = themeOf();
    W.wrap.classList.toggle('open', on);
    placeFab();
    if (on) {
      send({ type: 'alertsSeen' });
      render();
      loadRadar();
    }
  }

  const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');
  const CHAIN = { solana: 'SOL', ethereum: 'ETH', base: 'BASE', bsc: 'BSC', arbitrum: 'ARB', polygon: 'POL', avalanche: 'AVAX', sui: 'SUI', ton: 'TON', tron: 'TRX' };
  const pace = (t) => (t.talk.perHour != null ? t.talk.perHour : t.talk.guess);
  const paceTxt = (t) => (t.talk.perHour != null ? F.fmtNum(t.talk.perHour) : t.talk.guess >= 1 ? `~${F.fmtNum(t.talk.guess)}` : '–');
  const trendTitle = (x) => `Trending on X${x.domain ? ` · ${x.domain}` : ''}${x.posts ? ` · ${F.fmtNum(x.posts)} posts` : ''}`;
  // token logos: X's page blocks images from other sites, so the background hands them over as data: URLs
  const iconCache = new Map(); // logo URL → data: URL ('' none, null asked)
  const iconWant = new Set();
  let iconT = 0;
  function iconSrc(url) {
    if (!url) return '';
    if (iconCache.has(url)) return iconCache.get(url) || '';
    iconCache.set(url, null);
    iconWant.add(url);
    clearTimeout(iconT);
    iconT = setTimeout(loadIcons, 60);
    return '';
  }
  async function loadIcons() {
    const urls = [...iconWant];
    iconWant.clear();
    if (!urls.length) return;
    const r = await send({ type: 'icons', urls });
    if (!r.ok) {
      for (const u of urls) iconCache.delete(u); // asked again on a later paint
      return;
    }
    let any = false;
    for (const u of urls) {
      const v = r.data?.[u] || '';
      iconCache.set(u, v);
      if (v) any = true;
    }
    if (any) {
      render();
      paintShills(true);
      if (card.data && !card.el.hidden) paintCard();
      if (toasts.shown.length) paintToasts();
    }
  }
  function logo(t, cls = '') {
    const src = iconSrc(t.img || t.market?.image);
    return `<div class="logo ${cls}">${src ? `<img src="${esc(src)}" alt="">` : esc((t.ticker || '?').slice(0, 3))}</div>`;
  }
  // a copy button for a contract: in rows, on the token page and in the glass card
  const copyBtn = (addr, size = 12) => `<span class="cp" role="button" tabindex="0" data-copy="${esc(addr)}" title="Copy the contract ${esc(short(addr))}">${F.icon('copy', size)}</span>`;
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) { /* no clipboard permission here: the old way */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }
  function onCopy(el) {
    const size = Number(el.querySelector('svg')?.getAttribute('width')) || 12;
    copyText(el.dataset.copy).then((ok) => {
      el.classList.add(ok ? 'ok' : 'no');
      el.innerHTML = F.icon(ok ? 'check' : 'x', size);
      el.title = ok ? 'Contract copied' : 'Couldn’t copy';
      setTimeout(() => {
        el.classList.remove('ok', 'no');
        el.innerHTML = F.icon('copy', size);
        el.title = `Copy the contract ${short(el.dataset.copy)}`;
      }, 1500);
    });
  }
  // how many people: distinct accounts in the newest posts X showed, over the time they cover
  const dur = (ms) => {
    const m = Math.max(1, ms / 60000);
    return m < 90 ? `${Math.round(m)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
  };
  const peopleTxt = (tk) => (tk.people != null && tk.people > 0 ? `${tk.people} ${tk.people === 1 ? 'person' : 'people'} in the last ${dur(tk.span)}`
    : tk.authors1h ? `${tk.authors1h} people in the last hour` : '');
  function spark(v) {
    const max = Math.max(1, ...v);
    const pts = v.map((x, i) => `${(i / (v.length - 1)) * 54},${16 - (x / max) * 14}`).join(' ');
    return `<svg class="spark" width="56" height="18" viewBox="0 -1 56 18"><polyline points="${pts}" fill="none" stroke="#F29A12" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  function trendTxt(t) {
    const r = t.talk.trend;
    if (r == null) return '';
    if (r >= 1.3) return `<span class="up">▲ ${r >= 10 ? Math.round(r) : r.toFixed(1)}×</span>`;
    if (r <= 0.7) return '<span class="down">▼</span>';
    return '';
  }
  function row(t, i) {
    const mk = t.market || {};
    const facts = [mk.mcap != null ? `<b>${F.fmtUSD(mk.mcap)}</b> mcap` : t.unresolved ? 'finding the contract…' : 'loading market data…', mk.holders != null ? `${F.fmtNum(mk.holders)} holders` : '', mk.launchedAt ? `${F.fmtAge(mk.launchedAt)} old` : ''].filter(Boolean).join(' · ');
    const people = [peopleTxt(t.talk), t.talk.talkers24 ? `${t.talk.talkers24} seen today` : ''].filter(Boolean).join(' · ');
    const chips = [
      t.major ? '<span class="chip">Major</span>' : t.chain ? `<span class="chip">${esc(CHAIN[t.chain] || t.chain.toUpperCase())}</span>` : '',
      t.marketStage === 'early' ? '<span class="chip early">Early</span>' : '',
      t.xtrend ? `<span class="chip x" title="${esc(trendTitle(t.xtrend))}">X trend</span>` : '',
      t.guessed ? '<span class="chip g" title="Several tokens use this ticker: Flock picked the busiest one">?</span>' : '',
      t.risks.length ? `<span class="chip warn" title="${esc(t.risks.join(' · '))}">${F.icon('alert', 11)}</span>` : '',
    ].join('');
    const big = ui.sort === 'cult' ? `<div class="score ${t.stage}">${t.score}</div><span class="stage">${F.STAGES[t.stage].label}</span>`
      : `<div class="pace">${paceTxt(t)}<small>/h</small></div><span class="stage">${trendTxt(t) || (t.talk.perHour != null ? 'posts on X' : 'not measured yet')}</span>`;
    return `<button class="tok" data-key="${esc(t.key)}"><span class="rank">${i + 1}</span>${logo(t)}
      <div><div class="l1"><b>${t.ticker ? `$${esc(t.ticker)}` : esc(short(t.address))}</b>${t.address ? copyBtn(t.address, 12) : ''}${t.name ? `<span class="nm">${esc(t.name)}</span>` : ''}${chips}</div>
      <div class="l2">${facts}</div>
      <div class="why1">${people || esc(t.xtrend ? trendTitle(t.xtrend) : t.why[0] || t.source || '')}</div></div>
      <div class="right">${big}${ui.sort !== 'cult' && t.score >= 30 ? `<span class="mini ${t.stage}" title="Cult score: ${F.STAGES[t.stage].label}">🐦 ${t.score}</span>` : spark(t.spark)}</div></button>`;
  }
  const SORTS = [['talk', 'Talked about now'], ['rising', 'Rising fastest'], ['cult', 'Cult score'], ['mcap', 'Market cap'], ['new', 'Newest launches']];
  function sorted(list) {
    const L = list.slice();
    if (ui.sort === 'rising') {
      const ok = (t) => t.talk.trend != null && pace(t) >= 5;
      return L.filter(ok).sort((a, b) => b.talk.trend - a.talk.trend).concat(L.filter((t) => !ok(t)).sort((a, b) => pace(b) - pace(a)));
    }
    if (ui.sort === 'cult') return L.sort((a, b) => b.score - a.score);
    if (ui.sort === 'mcap') return L.sort((a, b) => (b.market?.mcap || 0) - (a.market?.mcap || 0));
    if (ui.sort === 'new') return L.sort((a, b) => (b.market?.launchedAt || 0) - (a.market?.launchedAt || 0));
    return L.sort((a, b) => pace(b) - pace(a));
  }
  function filtered(list) {
    if (ui.filter === 'memes') return list.filter((t) => !t.major && t.marketStage !== 'large');
    if (ui.filter === 'majors') return list.filter((t) => t.major || t.marketStage === 'large');
    if (ui.filter === 'early') return list.filter((t) => t.marketStage === 'early' || t.marketStage === 'young');
    return list;
  }
  function liveLine() {
    if (live.leader && live.on && live.label) return `<span class="dot on"></span>Live · ${esc(live.label)}`;
    if (live.label) return `<span class="dot"></span>${esc(live.label)}`;
    return '<span class="dot"></span>Starting…';
  }
  // is the live search on X working? Numbers when it is, the reason in plain words when it isn't
  function healthLine() {
    if (!live.leader || !live.on) return '';
    const L = diag.last;
    const ops = L?.ops?.length ? ` title="X answered: ${esc(L.ops.join(', '))}"` : '';
    if (diag.searches >= 2 && !diag.withPosts && diag.problem) return `<div class="health bad"${ops}>${F.icon('alert', 12)} Live search on X isn’t working yet: ${esc(diag.problem)}</div>`;
    if (!diag.searches && !diag.trendsAt) return '';
    const parts = [];
    if (diag.searches) parts.push(`X search: ${diag.withPosts}/${diag.searches} with posts, ${F.fmtNum(diag.posts)} read`);
    if (diag.trendsAt) parts.push(`${diag.trends} crypto trends on X`);
    if (diag.lookups) parts.push(`${diag.lookups} accounts looked up, ${diag.lookFound || 0} with a $ticker`);
    if (L) parts.push(`last “${esc(L.q)}”: ${L.n}`);
    return `<div class="health"${ops}>${parts.join(' · ')}</div>`;
  }
  // ---------- free plan (store builds only; unpacked builds have everything)
  const pro = () => !self.SyferPro || SyferPro.can();
  const lockedRange = (r) => r !== '24h' && !pro();
  function rows(list) {
    const cap = self.SyferPro ? SyferPro.cap('radar') : Infinity;
    if (list.length <= cap) return list.map(row).join('');
    return list.slice(0, cap).map(row).join('') + `<button class="pro-more" data-a="pro" data-why="radar"><b>+${list.length - cap} more tickers on the radar</b><span>See every ticker X talks about with Flock Pro →</span></button>`;
  }
  function radarHTML() {
    const r = ui.radar;
    const all = r?.tokens || [];
    const list = sorted(filtered(all));
    const body = !r ? `<div class="empty">${F.mascot('working')}<h3>Warming up…</h3></div>`
      : !all.length ? `<div class="empty">${F.mascot('working')}<h3>Listening to X…</h3><p>Flock searches X by itself and measures every ticker people talk about. The first ones show up within a minute.</p></div>`
      : !list.length ? `<div class="empty">${F.mascot('sleep')}<h3>Nothing here yet</h3><p>No ticker matches this filter right now.</p></div>`
      : rows(list);
    return `<div class="hd">${F.mascot(live.leader && live.on ? 'working' : 'idle')}<div class="t"><b>Flock<i>.</i></b><small class="live">${liveLine()}</small></div>
      <button class="btn gold" data-a="sweep" title="Run a burst of searches now">${F.icon('search', 14)} Scan X</button>
      <button class="ib" data-a="live" title="${live.on ? 'Pause the live scan' : 'Resume the live scan'}">${F.icon(live.on ? 'pause' : 'play', 15, true)}</button>
      <button class="ib" data-a="close" title="Close (Esc)">${F.icon('x', 18)}</button></div>
      <div class="bar"><div class="seg">${[['all', 'All'], ['memes', 'Memes'], ['majors', 'Majors'], ['early', 'Early']].map(([k, l]) => `<button data-f="${k}" class="${ui.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sp"></span>
      <select class="sort" title="Sort">${SORTS.map(([k, l]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${ui.flash ? `<div class="note">${esc(ui.flash)}</div>` : ''}
      ${ui.locked && !pro() ? `<button class="note pro-note" data-a="pro" data-why="alert">${ui.locked} alert${ui.locked > 1 ? 's' : ''} locked today. <b>Flock Pro shows every alert →</b></button>` : ''}
      <div class="sum">${r ? `${all.length} tickers · ${r.measured} measured on X · ${F.fmtNum(r.posts)} posts read` : ''}</div>
      ${healthLine()}
      <div class="body">${body}</div>
      <div class="foot">Posts per hour measured on X’s latest results; public market data. Not advice: most new tokens go to zero.</div>`;
  }
  function cell(label, value, extra = '') {
    return `<div class="cell"><span>${label}</span><b>${value}</b>${extra}</div>`;
  }
  function detailHTML() {
    const t = ui.detail;
    if (!t) return `<div class="hd"><button class="ib" data-a="back">${F.icon('back', 18)}</button><div class="t"><b>Flock<i>.</i></b></div><button class="ib" data-a="close">${F.icon('x', 18)}</button></div><div class="empty">${F.mascot('sleep')}<h3>Gone from the radar</h3></div>`;
    const mk = t.market || {};
    const growth = (x) => (x == null ? '' : `<small class="${x < 0 ? 'neg' : ''}">${x > 0 ? '+' : ''}${Math.round(x * 100)}%</small>`); // a fraction: 0.12 = +12%
    const P = t.parts;
    const bars = [['Momentum', P.momentum, 25], ['Breadth', P.breadth, 20], ['Identity', P.identity, 25], ['Influence', P.influence, 15], ['Raids', P.raids, 10], ['Organic', P.organic, 100]]
      .map(([l, v, max]) => `<span>${l}</span><i><b style="width:${Math.round((v / max) * 100)}%"></b></i>`).join('');
    const links = [
      mk.url ? `<a href="${esc(mk.url)}" target="_blank" rel="noopener">${F.icon('external', 12)} ${/coingecko/.test(mk.url) ? 'CoinGecko' : 'DexScreener'}</a>` : '',
      t.chain === 'solana' && /pump$/.test(t.address) ? `<a href="https://pump.fun/coin/${esc(t.address)}" target="_blank" rel="noopener">${F.icon('external', 12)} pump.fun</a>` : '',
      t.ticker ? `<a href="/search?q=${encodeURIComponent('$' + t.ticker)}&f=live">${F.icon('search', 12)} $${esc(t.ticker)} on X</a>` : '',
      mk.twitter ? `<a href="/${esc(mk.twitter)}">@${esc(mk.twitter)}</a>` : '',
      mk.website ? `<a href="${esc(mk.website)}" target="_blank" rel="noopener">${F.icon('external', 12)} Website</a>` : '',
    ].join('');
    const accounts = t.talkers.map((a) => `<a class="acc" href="/${esc(a.handle)}">${a.avatar ? `<img src="${esc(a.avatar)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : '<div class="ph"></div>'}<div><b>${esc(a.name || a.handle)}</b><small>@${esc(a.handle)} · ${F.fmtNum(a.followers)} followers</small></div><em>${a.posts} post${a.posts > 1 ? 's' : ''}</em></a>`).join('');
    const posts = (t.posts || []).map((p) => `<a class="post" href="/i/status/${esc(p.id)}"><div class="ph"><b>${esc(p.author?.name || '')}</b>@${esc(p.author?.handle || '')} · ${F.fmtAge(p.t)}${p.reply ? ' · reply' : ''}</div><p>${esc(p.text)}</p></a>`).join('');
    const tk = t.talk;
    return `<div class="hd"><button class="ib" data-a="back" title="Back">${F.icon('back', 18)}</button><div class="t"><b>Flock<i>.</i></b><small class="live">${liveLine()}</small></div><button class="ib" data-a="close" title="Close (Esc)">${F.icon('x', 18)}</button></div>
      <div class="body">
      <div class="dhd">${logo(t)}<div><b>${t.ticker ? `$${esc(t.ticker)}` : esc(short(t.address))}</b> <span class="chip">${t.major ? 'Major' : esc(CHAIN[t.chain] || (t.chain || '').toUpperCase() || '?')}</span>${t.guessed ? ' <span class="chip g" title="Several tokens use this ticker: Flock picked the busiest one">best match</span>' : ''}
        ${t.address ? `<div class="addr">${esc(short(t.address))}${copyBtn(t.address, 13)}</div>` : `<div class="addr">${t.major ? 'native coin' : 'no contract posted yet'}</div>`}</div></div>
      <div class="links">${links}</div>
      <div class="sec"><h4>Chart</h4>${chartBlock(t.key, ui.range, 'page')}</div>
      <div class="sec"><h4>On X right now</h4><div class="grid">
        ${cell('Posts / hour', tk.perHour != null ? F.fmtNum(tk.perHour) : `~${F.fmtNum(tk.guess)}`, tk.trend != null ? `<small class="${tk.trend < 1 ? 'neg' : ''}">${tk.trend >= 1 ? '+' : ''}${Math.round((tk.trend - 1) * 100)}% vs earlier</small>` : '')}
        ${cell('People talking', tk.people ? F.fmtNum(tk.people) : tk.authors1h ? F.fmtNum(tk.authors1h) : '–', tk.people ? `<small style="color:var(--muted)">last ${dur(tk.span)}</small>` : tk.authors1h ? '<small style="color:var(--muted)">last hour</small>' : '')}
        ${cell('Seen today', F.fmtNum(tk.talkers24), '<small style="color:var(--muted)">accounts</small>')}
        ${t.xtrend ? cell('X trends', t.xtrend.posts ? F.fmtNum(t.xtrend.posts) : 'Yes', `<small style="color:var(--muted)">${t.xtrend.posts ? 'posts · ' : ''}${esc(t.xtrend.domain || 'trending')}</small>`) : ''}
      </div><p class="tiny">${tk.measuredAt ? `Measured on X’s latest posts ${F.fmtAge(tk.measuredAt)} ago.` : 'Not measured on X yet: Flock will search it soon.'}${t.source ? ` Found ${esc(t.source)}.` : ''}</p></div>
      <div class="hero"><div><div class="big ${t.stage}">${t.score}</div></div><div><div class="lbl">${F.STAGES[t.stage].label}</div><div class="sub">cult score · ${t.counts.authors24} accounts, ${t.counts.mentions24} posts seen today</div></div><div class="parts">${bars}</div></div>
      <div class="sec"><h4>Market</h4><div class="grid">
        ${cell('Market cap', F.fmtUSD(mk.mcap))}
        ${cell('Holders', F.fmtNum(mk.holders), t.holdersGrowth ? growth(t.holdersGrowth) : '')}
        ${cell('Launched', mk.launchedAt ? `${F.fmtAge(mk.launchedAt)} ago` : '–', mk.launchedAt ? `<small style="color:var(--muted)">${new Date(mk.launchedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small>` : '')}
        ${cell('Liquidity', F.fmtUSD(mk.liquidity))}
        ${cell('Volume 24h', F.fmtUSD(mk.vol24))}
        ${cell('Price 1h', mk.change1h != null ? `${mk.change1h > 0 ? '+' : ''}${mk.change1h}%` : '–')}
        ${cell('Top 10 hold', mk.top10 != null ? `${Math.round(mk.top10)}%` : '–')}
        ${cell('Dev holds', mk.devHolding != null ? `${Math.round(mk.devHolding)}%` : '–')}
        ${cell('Mint', mk.mintAuthority == null ? '–' : mk.mintAuthority ? 'Not renounced' : 'Renounced')}
      </div></div>
      ${t.why.length ? `<div class="sec"><h4>Why it’s forming</h4><ul class="list">${t.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      ${t.risks.length ? `<div class="sec"><h4>Careful</h4><ul class="list bad">${t.risks.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      <div class="sec"><h4>Who talks about it (${t.talkers.length})</h4>${accounts || '<p class="l2">Nobody seen today yet.</p>'}</div>
      <div class="sec"><h4>Latest posts</h4>${posts || '<p class="l2">None seen yet.</p>'}</div>
      <div class="more"><button class="btn gold" data-a="more">${F.icon('search', 14)} Find more posts on X</button></div>
      </div>
      <div class="foot">Posts per hour measured on X’s latest results; public market data. Not advice.</div>`;
  }
  function render() {
    if (!W) return;
    const forming = (ui.radar?.tokens || []).filter((t) => t.score >= 70).length;
    const em = W.tab.querySelector('em');
    em.hidden = !ui.unseen;
    em.textContent = ui.unseen > 99 ? '99+' : String(ui.unseen || '');
    W.tab.title = `Flock: live crypto radar${ui.unseen ? ` · ${ui.unseen} new alert${ui.unseen > 1 ? 's' : ''}` : ''}${forming ? ` · ${forming} cult${forming > 1 ? 's' : ''} forming` : ''} (drag to move it)`;
    W.tab.classList.toggle('hot', (!!forming || toasts.shown.length > 0) && !ui.open);
    W.tab.classList.toggle('scan', !!live.on);
    W.wrap.dataset.theme = themeOf();
    if (!ui.open) return;
    const top = W.drawer.querySelector('.body')?.scrollTop || 0;
    W.drawer.innerHTML = ui.view === 'detail' ? detailHTML() : radarHTML();
    const b = W.drawer.querySelector('.body');
    if (b && ui.keepScroll) b.scrollTop = top;
    ui.keepScroll = true;
  }
  function onClick(e) {
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      e.preventDefault();
      e.stopPropagation();
      return onCopy(cp);
    }
    const rg = e.target.closest('[data-range]');
    if (rg && lockedRange(rg.dataset.range)) return SyferPro.sheet('ranges');
    if (rg) {
      ui.range = rg.dataset.range;
      fetchChart(ui.key, ui.range);
      return refreshCharts(ui.key);
    }
    const tok = e.target.closest('.tok');
    if (tok) {
      ui.view = 'detail';
      ui.key = tok.dataset.key;
      ui.detail = null;
      ui.keepScroll = false;
      render();
      loadDetail(ui.key);
      return;
    }
    const f = e.target.closest('[data-f]');
    if (f) {
      ui.filter = f.dataset.f;
      ui.keepScroll = false;
      return render();
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'close') open(false);
    else if (a === 'back') {
      ui.view = 'radar';
      ui.keepScroll = false;
      render();
      loadRadar();
    } else if (a === 'sweep') {
      if (pro()) scanNow(DISCOVERY);
      else SyferPro.sheet('scan');
    } else if (a === 'pro') SyferPro.sheet(e.target.closest('[data-why]')?.dataset.why || '');
    else if (a === 'more' && ui.detail) {
      scanNow([ui.detail.ticker ? `$${ui.detail.ticker}` : '', ui.detail.address].filter(Boolean));
      ui.view = 'radar';
    } else if (a === 'live') {
      send({ type: 'setSettings', patch: { live: !live.on } }).then(() => {
        live.on = !live.on;
        live.label = live.on ? 'resuming…' : 'Live scan paused';
        render();
      });
    } else if (a === 'copy' && ui.detail?.address) {
      navigator.clipboard.writeText(ui.detail.address).catch(() => {});
      ui.flash = 'Contract copied.';
    }
  }

  // ---------------------------------------------------------------- a score next to $tickers in posts
  function paintBadges() {
    if (!ui.settings.badges || !ui.radar) return;
    const by = new Map();
    for (const t of ui.radar.tokens) if (t.ticker && !by.has(t.ticker)) by.set(t.ticker, t);
    // links not badged yet are looked at again each time the radar changes
    for (const a of document.querySelectorAll('a[href*="/search?q=%24"]:not([data-flock])')) {
      const m = decodeURIComponent(a.getAttribute('href')).match(/\$([A-Za-z][A-Za-z0-9]{1,11})/);
      const t = m && by.get(m[1].toUpperCase());
      if (!t) continue;
      a.dataset.flock = '1';
      const pill = document.createElement('span');
      pill.textContent = t.talk.perHour != null ? `🐦 ${F.fmtNum(t.talk.perHour)}/h` : `🐦 ${t.score}`;
      pill.addEventListener('mouseenter', () => showCardSoon(pill, { key: t.key, token: t }));
      pill.addEventListener('mouseleave', hideCardSoon);
      pill.style.cssText = `display:inline-block;margin-left:4px;padding:0 6px;border-radius:999px;font:700 11px/18px system-ui,sans-serif;vertical-align:1px;cursor:pointer;${t.score >= 70 ? 'background:#FFC233;color:#2A1A05' : 'background:rgba(255,184,0,.16);color:#B26B00'}`;
      pill.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openToken(t.key);
      });
      a.after(pill);
    }
  }
  function openToken(key) {
    hideCard();
    open(true);
    ui.view = 'detail';
    ui.key = key;
    ui.detail = null;
    ui.keepScroll = false;
    render();
    loadDetail(key);
  }

  // ---------------------------------------------------------------- the last token each account shilled, next to its name
  const shill = new Map(); // handle (lowercase) → { data, at }
  const shillWant = new Set();
  let shillT = 0;
  const NOT_HANDLES = new Set(['home', 'explore', 'notifications', 'messages', 'i', 'search', 'settings', 'compose', 'jobs', 'communities', 'premium_sign_up', 'hashtag']);
  function handleIn(box) {
    for (const a of box.querySelectorAll('a[href^="/"]')) {
      const m = (a.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]{1,15})$/);
      if (m && !NOT_HANDLES.has(m[1].toLowerCase())) return m[1];
    }
    return '';
  }
  function pillHTML(d, dark) {
    const t = d.last;
    const src = iconSrc(t.img || t.market?.image);
    const img = src ? `<img src="${esc(src)}" alt="" width="16" height="16" style="width:16px;height:16px;border-radius:50%;object-fit:cover;flex:none">` : '<span style="font-size:12px">🐦</span>';
    return `${img}<span>${t.ticker ? `$${esc(t.ticker)}` : esc(short(t.address))}</span><span style="opacity:.55;font-weight:600">${F.fmtAge(t.at)}</span>`;
  }
  // tweets (the name row of each post) and profile headers
  function paintShills(force = false) {
    if (ui.settings.shills === false) return;
    const at = Date.now();
    const dark = themeOf() === 'dark';
    for (const box of document.querySelectorAll('article [data-testid="User-Name"], [data-testid="UserName"]')) {
      const profile = box.matches('[data-testid="UserName"]');
      const h = profile ? (location.pathname.split('/')[1] || '') : handleIn(box);
      if (!h || NOT_HANDLES.has(h.toLowerCase())) continue;
      const k = h.toLowerCase();
      const c = shill.get(k);
      if (!c || at - c.at > (c.data ? 30000 : 10000)) shillWant.add(k); // fresh market data every 30 s; unknown accounts asked again soon
      let pill = box.querySelector('[data-flock-pill]');
      const d = c?.data;
      if (!d) {
        pill?.remove();
        continue;
      }
      const sig = `${d.last.key}|${d.last.at}|${iconCache.get(d.last.img || d.last.market?.image) ? 1 : 0}|${dark}`;
      if (pill && pill.dataset.sig === sig && pill.dataset.h === k && !force) continue;
      if (!pill) {
        pill = document.createElement('span');
        pill.setAttribute('data-flock-pill', '');
        pill.addEventListener('mouseenter', () => {
          const k = pill.dataset.h;
          if (card.anchor !== pill) card.alt = false;
          if (shill.get(k)?.data) showCardSoon(pill, { handle: k });
          const ask = (left) => send({ type: 'shills', handles: [k] }).then((r) => {
            const d = r.ok && r.data?.[k];
            if (!d) return;
            shill.set(k, { data: d, at: Date.now() });
            const showing = card.anchor === pill && card.data && !card.el.hidden;
            if (showing) paintCard();
            // the market data is being fetched right now: ask again while the card is open
            const m = d.last.market;
            const hovered = pill.matches(':hover') || (card.anchor === pill && !card.el.hidden);
            if (hovered && left > 0 && !d.last.stub && (!m || m.mcap == null || (d.last.address && m.holders == null))) setTimeout(() => ask(left - 1), 2500);
          });
          ask(5);
        });
        pill.addEventListener('mouseleave', hideCardSoon);
        pill.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const cur = shill.get(pill.dataset.h)?.data;
          if (cur) openToken(cur.last.key);
        });
        if (profile) {
          const at = [...box.querySelectorAll('span')].find((x) => /^@\w{1,15}$/.test(x.textContent.trim()));
          const row = at?.closest('div[dir="ltr"]')?.parentElement;
          (row && box.contains(row) ? row : box).appendChild(pill);
        } else {
          // right after the post's time ("@handle · 2h"), on the same line
          const tm = box.querySelector('time');
          const slot = tm ? (tm.closest('a') || tm).parentElement : null;
          if (slot && slot !== box && box.contains(slot)) slot.after(pill);
          else box.appendChild(pill);
        }
      }
      pill.dataset.h = k;
      pill.dataset.sig = sig;
      pill.style.cssText = `display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:0 8px 0 2px;height:20px;border-radius:999px;font:700 12px/20px -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;white-space:nowrap;flex:none;cursor:pointer;vertical-align:middle;align-self:center;-webkit-backdrop-filter:blur(12px) saturate(1.8);backdrop-filter:blur(12px) saturate(1.8);${dark ? 'background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,.06));border:1px solid rgba(255,255,255,.16);box-shadow:0 2px 8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);color:#E7E9EA' : 'background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(255,255,255,.6));border:1px solid rgba(15,20,25,.1);box-shadow:0 2px 8px rgba(15,20,25,.1),inset 0 1px 0 #fff;color:#0F1419'}`;
      pill.innerHTML = pillHTML(d, dark);
    }
    if (shillWant.size) {
      clearTimeout(shillT);
      shillT = setTimeout(loadShills, 250);
    }
  }
  async function loadShills() {
    const hs = [...shillWant];
    shillWant.clear();
    if (!hs.length) return;
    const at = Date.now();
    for (const k of hs) shill.set(k, { data: shill.get(k)?.data ?? null, at }); // asked: not again right away
    const r = await send({ type: 'shills', handles: hs });
    if (!r.ok) return;
    for (const k of hs) shill.set(k, { data: r.data?.[k] || null, at: Date.now() });
    paintShills();
  }

  // ---------------------------------------------------------------- the glass card (hover a pill or a ticker badge)
  const card = { host: null, el: null, data: null, anchor: null, showT: 0, hideT: 0, key: '', range: '6h', liveT: 0, alt: false };
  // free plan (store builds): the 1D chart, and how many alerts were locked today
  self.SyferPro?.ready().then(() => {
    if (SyferPro.can()) return;
    ui.range = '24h';
    card.range = '24h';
    send({ type: 'locked' }).then((r) => { if (r.ok) ui.locked = r.data; });
  });
  function cardMount() {
    if (card.host) return;
    const host = document.createElement('flock-card');
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;z-index:2147483000;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${self.FLOCK_CARD_CSS}</style><div class="card" hidden></div>`;
    document.documentElement.appendChild(host);
    card.host = host;
    card.el = root.querySelector('.card');
    card.el.addEventListener('pointermove', chartHover);
    card.el.addEventListener('pointerleave', chartHover);
    card.el.addEventListener('mouseenter', () => clearTimeout(card.hideT));
    card.el.addEventListener('mouseleave', hideCardSoon);
    card.el.addEventListener('click', (e) => {
      const cp = e.target.closest('[data-copy]');
      if (cp) return onCopy(cp);
      const rg = e.target.closest('[data-range]');
      if (rg && lockedRange(rg.dataset.range)) return SyferPro.sheet('ranges');
      if (rg) {
        card.range = rg.dataset.range;
        fetchChart(card.key, card.range);
        return refreshCharts(card.key);
      }
      const pk = e.target.closest('[data-pick]');
      if (pk && pk.dataset.pick === 'top' && !pro()) return SyferPro.sheet('most');
      if (pk) {
        card.alt = pk.dataset.pick === 'top';
        return paintCard();
      }
      const o = e.target.closest('[data-open]');
      if (o) openToken(o.dataset.open);
    });
  }
  function showCardSoon(anchor, data) {
    clearTimeout(card.hideT);
    clearTimeout(card.showT);
    card.showT = setTimeout(() => showCard(anchor, data), 160);
  }
  function hideCardSoon() {
    clearTimeout(card.showT);
    clearTimeout(card.hideT);
    card.hideT = setTimeout(hideCard, 280);
  }
  function hideCard() {
    clearTimeout(card.showT);
    if (card.el) card.el.hidden = true;
    card.data = null;
    clearInterval(card.liveT);
  }
  function showCard(anchor, data) {
    if (!anchor.isConnected) return;
    cardMount();
    card.anchor = anchor;
    card.data = data;
    paintCard();
    // the chart stays live while the card is open
    clearInterval(card.liveT);
    card.liveT = setInterval(() => {
      if (card.data && !card.el.hidden) fetchChart(card.key, card.range, true);
      else clearInterval(card.liveT);
    }, 20000);
  }
  function paintCard() {
    const D = card.data || {};
    const sh = D.handle ? shill.get(D.handle)?.data : D.shill;
    const t = D.handle ? (card.alt && sh?.top ? sh.top : sh?.last) : (D.key && ui.radar?.tokens.find((x) => x.key === D.key)) || D.token;
    if (!t) return;
    const pick = D.handle && sh?.top ? `<div class="pick"><button data-pick="last" class="${card.alt ? '' : 'on'}">Last · <b>$${esc(sh.last.ticker || '?')}</b> <small>${F.fmtAge(sh.last.at)}</small></button><button data-pick="top" class="${card.alt ? 'on' : ''}">Most shilled · <b>$${esc(sh.top.ticker || '?')}</b> <small>×${sh.top.n}</small></button></div>` : '';
    const others = sh ? [...(card.alt && sh.top ? [{ key: sh.last.key, ticker: sh.last.ticker, at: sh.last.at, n: sh.last.n }] : []), ...(sh.more || [])].filter((m) => m.key !== t.key).slice(0, 3) : [];
    const mk = t.market || {};
    const c = (label, value, extra = '') => `<div><span>${label}</span><b>${value}</b>${extra}</div>`;
    const chips = [
      t.major ? '<i>Major</i>' : t.chain ? `<i>${esc(CHAIN[t.chain] || t.chain.toUpperCase())}</i>` : '',
      t.marketStage === 'early' ? '<i class="early">Early</i>' : '',
      t.xtrend ? '<i class="x">X trend</i>' : '',
    ].join('');
    const people = peopleTxt(t.talk);
    card.el.dataset.theme = themeOf();
    card.key = t.key;
    fetchChart(t.key, card.range);
    card.el.innerHTML = `${pick}<div class="top">${logo(t, 'lg')}<div class="id"><div class="tk"><b>${t.ticker ? `$${esc(t.ticker)}` : esc(short(t.address))}</b>${chips}</div><div class="nm"><span>${esc(t.name || (t.address ? 'no name yet' : ''))}</span>${t.address ? `<span class="cad"><small>CA</small><code>${esc(short(t.address))}</code>${copyBtn(t.address, 11)}</span>` : ''}</div></div>${t.score >= 30 ? `<div class="sc ${t.stage}" title="Cult score: ${F.STAGES[t.stage].label}">🐦 ${t.score}</div>` : ''}</div>
      ${chartBlock(t.key, card.range)}
      <div class="grid">${t.major ? majorCells(t, c) : `
        ${c('Market cap', F.fmtUSD(mk.mcap))}${c('Holders', F.fmtNum(mk.holders))}${c('Liquidity', F.fmtUSD(mk.liquidity))}
        ${c('Volume 24h', F.fmtUSD(mk.vol24))}${c('Launched', mk.launchedAt ? `${F.fmtAge(mk.launchedAt)} ago` : '–', mk.launchedAt ? `<small title="${esc(new Date(mk.launchedAt).toLocaleString())}">${esc(launchTxt(mk.launchedAt))}</small>` : '')}${c('Top 10 hold', mk.top10 != null ? `${Math.round(mk.top10)}%` : '–', mk.devHolding != null ? `<small>dev ${Math.round(mk.devHolding)}%</small>` : '')}`}
      </div>
      ${(() => {
        const bits = [people, t.major ? '' : t.talk.perHour != null ? `${F.fmtNum(t.talk.perHour)} posts/h on X` : t.talk.guess >= 1 ? `~${F.fmtNum(t.talk.guess)} posts/h on X` : ''].filter(Boolean);
        return bits.length ? `<div class="ppl">${esc(bits.join(' · '))}</div>` : '';
      })()}
      ${sh ? `<div class="sh">${t.major ? 'Talked about by' : 'Shilled by'} <b>@${esc(sh.handle)}</b>${t.n > 1 ? ` · ${t.n} posts` : ''} · last ${F.fmtAge(t.at || sh.last.at)} ago${others.length ? `<span class="more">${others.map((m) => `<span data-open="${esc(m.key)}">$${esc(m.ticker || '?')} <small>${m.n > 1 ? `×${m.n} · ` : ''}${F.fmtAge(m.at)}</small></span>`).join('')}</span>` : ''}</div>` : ''}
      ${t.risks?.length ? `<div class="risk">${F.icon('alert', 12)}<span>${esc(t.risks.slice(0, 2).join(' · '))}</span></div>` : ''}
      <div class="act"><button data-open="${esc(t.key)}">Open in Flock</button>${mk.url ? `<a href="${esc(mk.url)}" target="_blank" rel="noopener">${/coingecko/.test(mk.url) ? 'CoinGecko' : 'DexScreener'} ${F.icon('external', 11)}</a>` : ''}</div>
      <div class="ft">${t.major ? 'Not financial advice.' : 'Not advice: most new tokens go to zero.'}</div>`;
    card.el.hidden = false;
    placeCard();
    if (!card.ro && self.ResizeObserver) {
      card.ro = new ResizeObserver(() => !card.el.hidden && card.anchor && placeCard());
      card.ro.observe(card.el);
    }
  }
  function placeCard() {
    // under the pill, or above it; on a short window, beside it (the card scrolls if it is still too tall)
    const r = card.anchor.getBoundingClientRect();
    const w = card.el.offsetWidth || 344;
    const h = Math.min(card.el.offsetHeight || 320, innerHeight - 16);
    let x = Math.min(Math.max(8, r.left - 10), innerWidth - w - 8);
    let y;
    if (r.bottom + 8 + h <= innerHeight - 8) y = r.bottom + 8;
    else if (r.top - h - 8 >= 8) y = r.top - h - 8;
    else {
      x = r.right + 12 + w <= innerWidth - 8 ? r.right + 12 : Math.max(8, r.left - w - 12);
      y = Math.min(Math.max(8, r.top - 40), innerHeight - h - 8);
    }
    card.el.style.left = `${x}px`;
    card.el.style.top = `${y}px`;
  }
  const pct = (v) => (v != null ? `<em class="${v < 0 ? 'neg' : 'pos'}">${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}%</em>` : '–');
  function majorCells(t, c) {
    const mk = t.market || {};
    const tk = t.talk || {};
    return `${c('Market cap', F.fmtUSD(mk.mcap))}${c('Volume 24h', F.fmtUSD(mk.vol24))}${c('Price', mk.priceUsd != null ? fmtPrice(mk.priceUsd) : '–')}
      ${c('Price 1h', pct(mk.change1h))}${c('Price 24h', pct(mk.change24))}${c('Posts / h on X', tk.perHour != null ? F.fmtNum(tk.perHour) : tk.guess >= 1 ? `~${F.fmtNum(tk.guess)}` : '–')}`;
  }
  addEventListener('scroll', () => { if (card.data) hideCard(); }, { passive: true });

  let badgeT = 0;
  new MutationObserver(() => {
    clearTimeout(badgeT);
    badgeT = setTimeout(() => {
      paintBadges();
      paintShills();
    }, 600);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---------------------------------------------------------------- live chart (glass card and token page)
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  function fmtPrice(p) {
    if (p == null || !Number.isFinite(p) || p <= 0) return '–';
    if (p >= 1000) return `$${Math.round(p).toLocaleString('en-US')}`;
    if (p >= 1) return `$${p.toFixed(2)}`;
    if (p >= 0.01) return `$${p.toFixed(4)}`;
    const z = Math.floor(-Math.log10(p)); // zeros after "0."
    const digits = String(Math.round(p * 10 ** (z + 4))).slice(0, 4);
    return z >= 4 ? `$0.0${String(z).split('').map((d) => SUB[d]).join('')}${digits}` : `$${p.toFixed(z + 4)}`;
  }
  const launchTxt = (ms) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', ...(Date.now() - ms > 300 * F.DAY ? { year: 'numeric' } : { hour: '2-digit', minute: '2-digit' }) });
  const charts = new Map(); // "key|range" → { at, data }
  const chartAsk = new Set();
  async function fetchChart(key, range, force = false) {
    if (!key) return;
    const ck = `${key}|${range}`;
    const c = charts.get(ck);
    if (chartAsk.has(ck) || (!force && c && !c.data.busy && Date.now() - c.at < 20000)) return;
    chartAsk.add(ck);
    const r = await send({ type: 'chart', key, range });
    chartAsk.delete(ck);
    const d = r.ok && r.data ? r.data : { none: true };
    if (!d.busy || !c || c.data.busy) charts.set(ck, { at: Date.now(), data: d });
    refreshCharts(key);
    if (d.busy) setTimeout(() => fetchChart(key, range, true), 8000); // GeckoTerminal is busy: try again soon
  }
  function refreshCharts(key) {
    if (card.el && card.data && !card.el.hidden && card.key === key) {
      const el = card.el.querySelector('[data-chart]');
      if (el) el.outerHTML = chartBlock(key, card.range);
    }
    if (W && ui.open && ui.view === 'detail' && ui.key === key) {
      const el = W.drawer.querySelector('[data-chart]');
      if (el) el.outerHTML = chartBlock(key, ui.range, 'page');
    }
  }
  const RANGE_LABEL = { '1h': '1H', '6h': '6H', '24h': '1D', '7d': '7D' };
  const CANDLE = { '1h': '1 min', '6h': '5 min', '24h': '15 min', '7d': '1 hour' };
  const chartGeo = new Map(); // drawn chart → its geometry, for the crosshair
  const axisP = (p) => fmtPrice(p).replace('$', '');
  const DAY_MS = 86400000;
  const tLabel = (ms, span, full = false) => {
    const d = new Date(ms);
    const day = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (span < 1.5 * DAY_MS) return hm;
    return full ? `${day} ${hm}` : day;
  };
  function chartSVG(d, gid, w = 300, h = 150) {
    const P = d.points || [];
    if (P.length < 2) return '';
    const TB = 16; // time axis at the bottom
    const top = 6;
    const ph = h - TB - top;
    const span = P[P.length - 1][0] - P[0][0];
    let lo = Infinity;
    let hi = -Infinity;
    let vmax = 0;
    for (const p of P) {
      lo = Math.min(lo, p[3]);
      hi = Math.max(hi, p[2]);
      vmax = Math.max(vmax, p[5] || 0);
    }
    const pad = (hi - lo) * 0.1 || hi * 0.01 || 1e-12;
    const L = lo - pad;
    const H = hi + pad;
    const y = (v) => top + (1 - (v - L) / (H - L)) * ph;
    const marks = [0.12, 0.37, 0.63, 0.88].map((q) => L + (H - L) * q);
    const longest = Math.max(...[...marks, P[P.length - 1][4], lo, hi].map((v) => axisP(v).length));
    const AX = Math.max(42, Math.min(72, Math.ceil(longest * 5.9 + 10))); // price axis on the right
    const pw = w - AX;
    const candles = d.kind === 'candles';
    const step = candles ? pw / P.length : pw / (P.length - 1);
    const xOf = (i) => (candles ? i * step + step / 2 : i * step);
    const f = (n) => n.toFixed(1);
    let out = '';
    // grid and axes
    for (const v of marks) {
      const yy = f(y(v));
      out += `<line x1="0" x2="${pw}" y1="${yy}" y2="${yy}" class="gl"/><text x="${pw + 5}" y="${f(y(v) + 3.3)}" class="ax">${esc(axisP(v))}</text>`;
    }
    for (const q of [0.14, 0.42, 0.7]) {
      const i = Math.min(P.length - 1, Math.round(q * (P.length - 1)));
      const xx = f(xOf(i));
      out += `<line x1="${xx}" x2="${xx}" y1="${top}" y2="${top + ph}" class="gl"/><text x="${xx}" y="${h - 4}" class="ax" text-anchor="middle">${esc(tLabel(P[i][0], span))}</text>`;
    }
    out += `<line x1="${pw}" x2="${pw}" y1="${top}" y2="${top + ph}" class="gl"/><line x1="0" x2="${pw}" y1="${top + ph}" y2="${top + ph}" class="gl"/>`;
    // volume at the bottom of the price pane
    if (vmax > 0) {
      const bw = Math.max(1, Math.min(6, step * 0.62));
      out += P.map((p, i) => {
        const vh = ((p[5] || 0) / vmax) * ph * 0.22;
        return vh < 0.5 ? '' : `<rect x="${f(xOf(i) - bw / 2)}" y="${f(top + ph - vh)}" width="${f(bw)}" height="${f(vh)}" fill="${p[4] >= p[1] ? 'var(--up)' : 'var(--down)'}" opacity=".22"/>`;
      }).join('');
    }
    if (candles) {
      const bw = Math.max(1, Math.min(6, step * 0.62));
      out += P.map((p, i) => {
        const x = xOf(i);
        const c = p[4] >= p[1] ? 'var(--up)' : 'var(--down)';
        const t0 = y(Math.max(p[1], p[4]));
        const b0 = y(Math.min(p[1], p[4]));
        return `<line x1="${f(x)}" x2="${f(x)}" y1="${f(y(p[2]))}" y2="${f(y(p[3]))}" stroke="${c}" stroke-width="1"/><rect x="${f(x - bw / 2)}" y="${f(t0)}" width="${f(bw)}" height="${f(Math.max(1, b0 - t0))}" fill="${c}"/>`;
      }).join('');
    } else {
      const pts = P.map((p, i) => `${f(xOf(i))},${f(y(p[4]))}`);
      const col = P[P.length - 1][4] >= P[0][4] ? 'var(--up)' : 'var(--down)';
      out += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".26"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="M0,${top + ph} L${pts.join(' L')} L${f(pw)},${top + ph} Z" fill="url(#${gid})"/><polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
    }
    // last price: dashed line and its tag on the axis
    const lp = P[P.length - 1];
    const ly = y(lp[4]);
    const lc = lp[4] >= (candles ? lp[1] : P[0][4]) ? 'var(--up)' : 'var(--down)';
    out += `<line x1="0" x2="${pw}" y1="${f(ly)}" y2="${f(ly)}" stroke="${lc}" stroke-opacity=".7" stroke-dasharray="2 3"/><rect x="${pw + 1}" y="${f(ly - 7.5)}" width="${AX - 2}" height="15" rx="3" fill="${lc}"/><text x="${pw + AX / 2}" y="${f(ly + 3.4)}" class="tg" text-anchor="middle">${esc(axisP(lp[4]))}</text>`;
    // crosshair, shown on hover
    out += `<g class="xh" visibility="hidden"><line class="xv" y1="${top}" y2="${top + ph}"/><line class="xy" x1="0" x2="${pw}"/><rect class="xpr" x="${pw + 1}" width="${AX - 2}" height="15" rx="3"/><text class="xpt" x="${pw + AX / 2}" text-anchor="middle"></text><rect class="xtr" y="${h - TB + 1}" width="${span < 1.5 * DAY_MS ? 40 : 76}" height="14" rx="3"/><text class="xtt" y="${h - 4.5}" text-anchor="middle"></text></g>`;
    chartGeo.set(gid, { P, xOf, step, pw, ph, top, L, H, w, h, TB, range: d.range, span, candles, tw: span < 1.5 * DAY_MS ? 40 : 76 });
    return `<svg data-g="${gid}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="display:block;width:100%;height:auto" aria-hidden="true">${out}</svg>`;
  }
  // the OHLC line above the chart: the last candle, or the one under the pointer
  function ohlcHTML(p, G) {
    if (!p) return '';
    if (!G.candles) return `<span>${esc(tLabel(p[0], G.span, true))}</span><span>Price <b>${esc(axisP(p[4]))}</b></span>`;
    const ch = p[1] ? ((p[4] - p[1]) / p[1]) * 100 : 0;
    const cls = ch < 0 ? 'neg' : 'pos';
    return `<span>O <b class="${cls}">${esc(axisP(p[1]))}</b></span><span>H <b class="${cls}">${esc(axisP(p[2]))}</b></span><span>L <b class="${cls}">${esc(axisP(p[3]))}</b></span><span>C <b class="${cls}">${esc(axisP(p[4]))}</b></span><span class="${cls}">${ch > 0 ? '+' : ''}${ch.toFixed(2)}%</span>${p[5] ? `<span>Vol <b>${F.fmtNum(Math.round(p[5]))}</b></span>` : ''}`;
  }
  function chartHover(e) {
    const root = e.currentTarget;
    const svg = e.type === 'pointerleave' ? null : e.target.closest?.('svg[data-g]');
    const G = svg && chartGeo.get(svg.dataset.g);
    let inside = false;
    if (G) {
      const r = svg.getBoundingClientRect();
      const xs = ((e.clientX - r.left) * G.w) / r.width;
      const ys = ((e.clientY - r.top) * G.h) / r.height;
      inside = xs >= 0 && xs <= G.pw && ys >= G.top && ys <= G.top + G.ph;
      if (inside) {
        const i = Math.max(0, Math.min(G.P.length - 1, G.candles ? Math.floor(xs / G.step) : Math.round(xs / G.step)));
        const p = G.P[i];
        const cx = G.xOf(i);
        const v = G.L + (1 - (ys - G.top) / G.ph) * (G.H - G.L);
        const q = (s) => svg.querySelector(s);
        q('.xh').setAttribute('visibility', 'visible');
        for (const [s, a] of [['.xv', ['x1', 'x2']], ['.xy', ['y1', 'y2']]]) for (const k of a) q(s).setAttribute(k, (s === '.xv' ? cx : ys).toFixed(1));
        q('.xpr').setAttribute('y', (ys - 7.5).toFixed(1));
        q('.xpt').setAttribute('y', (ys + 3.4).toFixed(1));
        q('.xpt').textContent = axisP(v);
        const half = G.tw / 2;
        const tx = Math.max(half, Math.min(G.pw - half, cx));
        q('.xtr').setAttribute('x', (tx - half).toFixed(1));
        q('.xtt').setAttribute('x', tx.toFixed(1));
        q('.xtt').textContent = tLabel(p[0], G.span, true);
        const o = svg.closest('.chart')?.querySelector('.ohlc');
        if (o) o.innerHTML = ohlcHTML(p, G);
      }
    }
    for (const s of root.querySelectorAll('svg[data-g]')) {
      if (inside && s === svg) continue;
      s.querySelector('.xh')?.setAttribute('visibility', 'hidden');
      const g = chartGeo.get(s.dataset.g);
      const o = s.closest('.chart')?.querySelector('.ohlc');
      if (g && o && o.dataset.live !== '1') {
        o.innerHTML = ohlcHTML(g.P[g.P.length - 1], g);
        o.dataset.live = '1';
      }
    }
    if (inside) svg.closest('.chart').querySelector('.ohlc').dataset.live = '0';
  }
  function chartBlock(key, range, size = 'card') {
    const c = charts.get(`${key}|${range}`)?.data;
    const P = c?.points || [];
    const first = P[0]?.[1];
    const lastP = P[P.length - 1]?.[4];
    const ch = first && lastP ? ((lastP - first) / first) * 100 : null;
    const seg = Object.keys(RANGE_LABEL).map((r) => `<button data-range="${r}" class="${r === range ? 'on' : ''}${lockedRange(r) ? ' lk' : ''}" ${lockedRange(r) ? 'title="With Flock Pro"' : ''}>${RANGE_LABEL[r]}</button>`).join('');
    const gid = `fc${size}${String(key).replace(/[^A-Za-z0-9]/g, '').slice(-10)}${range}`;
    const [w, h] = size === 'page' ? [392, 190] : [300, 136];
    const svg = P.length >= 2 ? chartSVG(c, gid, w, h) : '';
    const body = !c ? '<div class="ch-msg">Loading the chart…</div>'
      : c.busy && !P.length ? '<div class="ch-msg">Chart data is busy, trying again…</div>'
      : !svg ? '<div class="ch-msg">No chart for this token yet.</div>'
      : svg;
    const G = chartGeo.get(gid);
    return `<div class="chart tv" data-chart><div class="ch-hd"><b>${P.length ? fmtPrice(lastP) : ''}</b>${ch != null ? `<em class="${ch < 0 ? 'neg' : 'pos'}">${ch > 0 ? '+' : ''}${Math.abs(ch) >= 100 ? Math.round(ch) : ch.toFixed(1)}%</em>` : ''}<span class="seg">${seg}</span></div>${svg && G ? `<div class="ohlc" data-live="1">${ohlcHTML(P[P.length - 1], G)}</div>` : ''}<div class="ch-body">${body}</div>${P.length ? `<div class="ch-ft"><span class="live-dot"></span>Live · ${esc(c.source || '')}${c.kind === 'candles' ? ` · ${CANDLE[range] || ''} candles` : ''}</div>` : ''}</div>`;
  }
  // the token page's chart stays live too
  setInterval(() => {
    if (ui.open && ui.view === 'detail' && ui.key && !document.hidden) fetchChart(ui.key, ui.range, true);
  }, 20000);

  // ---------------------------------------------------------------- alerts, from Flock's golden button
  // Written out in full (token, why, posts an hour, people, market cap, holders, launch), so there's no need to open the radar.
  const KIND = { cult: 'Cult forming', surge: 'Talk is surging', top: 'Talked about right now', xtrend: 'Trending on X' };
  const toasts = { shown: [], pending: [], timers: new Map() };
  function toastHTML(a, still = false) {
    const t = a.token;
    const mk = t.market || {};
    const tk = t.talk || {};
    const l1 = [tk.perHour != null ? `${F.fmtNum(tk.perHour)} posts an hour on X` : '', peopleTxt(tk)].filter(Boolean).join(' · ');
    const l2 = [mk.mcap != null ? `${F.fmtUSD(mk.mcap)} mcap` : '', mk.holders != null ? `${F.fmtNum(mk.holders)} holders` : '', mk.launchedAt ? `launched ${F.fmtAge(mk.launchedAt)} ago` : ''].filter(Boolean).join(' · ');
    return `<div class="toast ${a.kind}${still ? ' still' : ''}" data-id="${esc(a.id)}">
      <div class="tt">${logo(t)}<div class="tn"><div><b>${t.ticker ? `$${esc(t.ticker)}` : esc(short(t.address))}</b><span class="k">${KIND[a.kind] || ''}</span></div><small>${esc(a.why || '')}</small></div><button class="tx" data-x title="Dismiss">${F.icon('x', 14)}</button></div>
      ${l1 ? `<p>${esc(l1)}</p>` : ''}${l2 ? `<p>${esc(l2)}</p>` : ''}
      <div class="ta"><button class="go" data-open="${esc(t.key)}">Open</button>${t.address ? `<span class="tca">${esc(short(t.address))}${copyBtn(t.address, 13)}</span>` : ''}<span class="ago">${F.fmtAge(a.at)} ago</span></div></div>`;
  }
  function paintToasts() {
    if (!W) return;
    W.wrap.dataset.theme = themeOf();
    W.tab.classList.toggle('hot', !!toasts.shown.length || W.tab.classList.contains('hot'));
    // keyed: a new toast slides in, one already there only changes in place (a logo that arrived)
    const have = new Map([...W.toasts.children].map((el) => [el.dataset.id, el]));
    for (const [id, el] of have) if (!toasts.shown.some((a) => a.id === id)) el.remove();
    for (const a of toasts.shown) {
      const el = have.get(a.id);
      if (!el) {
        W.toasts.insertAdjacentHTML('beforeend', toastHTML(a));
        W.toasts.lastElementChild.dataset.h = toastHTML(a, true);
        continue;
      }
      const html = toastHTML(a, true);
      if (el.dataset.h !== html) {
        el.outerHTML = html;
        W.toasts.querySelector(`.toast[data-id="${CSS.escape(a.id)}"]`).dataset.h = html;
      }
    }
    fitToasts();
  }
  // the stack opens from the button: beside it, growing up from a button low on the screen (down from a high one);
  // what doesn't fit waits its turn
  function fitToasts() {
    const els = [...W.toasts.querySelectorAll('.toast')];
    const height = () => els.slice(0, toasts.shown.length).reduce((s, el) => s + el.offsetHeight + 8, -8);
    while (toasts.shown.length > 1 && height() > innerHeight - 24) {
      const a = toasts.shown.pop();
      clearTimeout(toasts.timers.get(a.id));
      toasts.timers.delete(a.id);
      toasts.pending.unshift(a);
      els[toasts.shown.length]?.remove();
    }
    const H = Math.max(0, height());
    const w = W.toasts.offsetWidth || 336;
    const b = W.tab.getBoundingClientRect();
    let left;
    let top;
    if (ui.open) {
      left = W.drawer.getBoundingClientRect().left - 12 - w;
      top = 64;
    } else {
      const onRight = b.left + b.width / 2 > innerWidth / 2;
      left = onRight ? b.left - 12 - w : b.right + 12;
      top = b.top + b.height / 2 > innerHeight / 2 ? b.bottom - H : b.top;
      W.toasts.classList.toggle('from-left', !onRight);
    }
    W.toasts.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, left)))}px`;
    W.toasts.style.top = `${Math.round(Math.max(12, Math.min(innerHeight - 12 - H, top)))}px`;
  }


  function dropToast(id) {
    clearTimeout(toasts.timers.get(id));
    toasts.timers.delete(id);
    toasts.shown = toasts.shown.filter((a) => a.id !== id);
    if (toasts.pending.length && toasts.shown.length < 3) addToast(toasts.pending.shift());
    paintToasts();
    render();
  }
  function armToast(id, ms = 20000) {
    clearTimeout(toasts.timers.get(id));
    toasts.timers.set(id, setTimeout(() => dropToast(id), ms));
  }
  function addToast(a) {
    if (toasts.shown.some((x) => x.id === a.id)) return;
    if (toasts.shown.length >= 3) return void toasts.pending.push(a);
    toasts.shown.push(a);
    armToast(a.id);
  }
  function onAlerts(list) {
    mount();
    if (!ui.open) ui.unseen += list.length;
    render();
    for (const a of list) {
      if (Date.now() - a.at > 15 * 60000) continue;
      if (document.hidden) toasts.pending.push(a);
      else addToast(a);
    }
    paintToasts();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !toasts.pending.length) return;
    const wait = toasts.pending.splice(0).filter((a) => Date.now() - a.at < 15 * 60000);
    for (const a of wait) addToast(a);
    paintToasts();
  });
  function onToastClick(e) {
    const el = e.target.closest('.toast');
    if (!el) return;
    const id = el.dataset.id;
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      armToast(id);
      return onCopy(cp);
    }
    if (e.target.closest('[data-x]')) return dropToast(id);
    const o = e.target.closest('[data-open]');
    if (o) {
      dropToast(id);
      openToken(o.dataset.open);
    }
  }
  // hovering a toast keeps it open
  document.addEventListener('mouseover', (e) => {
    if (!W || !e.composedPath().includes(W.toasts)) return;
    const el = e.composedPath().find((n) => n.classList?.contains('toast'));
    if (el) armToast(el.dataset.id, 30000);
  }, true);

  // ---------------------------------------------------------------- boot
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg?.type === 'flock:open') {
      open(true);
      reply({ ok: true });
    } else if (msg?.type === 'flock:alerts' && Array.isArray(msg.alerts)) onAlerts(msg.alerts);
    else if (msg?.type === 'flock:locked') {
      ui.locked = msg.n;
      if (ui.open) render();
    }
    return false;
  });
  async function boot() {
    const s = await send({ type: 'settings' });
    if (s.ok) ui.settings = s.data;
    mount();
    W.wrap.dataset.theme = themeOf();
    const un = await send({ type: 'alertUnseen' });
    if (un.ok) ui.unseen = un.data || 0;
    loadRadar();
    setInterval(() => (ui.open ? loadRadar() : send({ type: 'radar' }).then((r) => {
      if (r.ok) {
        ui.radar = r.data;
        render();
        paintBadges();
        paintShills();
      }
    })), 20000);
    liveLoop();
    const got = await chrome.storage.local.get('flock:open');
    if (got['flock:open'] && Date.now() - got['flock:open'] < 60000) {
      await chrome.storage.local.set({ 'flock:open': 0 });
      open(true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
