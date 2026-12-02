/* Flock — runs in X's own page (MAIN world), and in Flock's hidden search frame.
   Reads what X already downloads: posts that talk about a token (with their author and links) and X's own
   trending lists ("Trending in Cryptocurrency · 12.1K posts"), and hands them to Flock's content script.
   Read-only: it never posts, likes or follows.
   In the hidden frame (?flock_frame=1) it runs Flock's searches on X: it replays X's own search request
   with a new query when X accepts that, and otherwise loads the search page itself. */
(() => {
  if (window.__flockHook) return;
  window.__flockHook = true;

  const FRAME = window.top !== window && /[?&]flock_frame=1/.test(location.search);
  const post = (msg) => {
    try { (FRAME ? window.top : window).postMessage(msg, location.origin); } catch (_) { /* ignore */ }
  };
  const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const num = (...v) => {
    for (const x of v) if (typeof x === 'number' && Number.isFinite(x)) return x;
    return null;
  };
  // a field by name wherever X keeps it this week (it moves them between releases); stays inside the user
  const SKIP = new Set(['pinned_tweet', 'tweet_results', 'affiliates_highlighted_label', 'highlighted_label', 'professional', 'entities']);
  function dig(n, names, kind = 'number', depth = 0) {
    if (!n || typeof n !== 'object' || depth > 3) return null;
    for (const k of names) {
      const v = n[k];
      if (kind === 'number' && typeof v === 'number' && Number.isFinite(v)) return v;
      if (kind === 'string' && typeof v === 'string' && v) return v;
      if (kind === 'bool' && typeof v === 'boolean') return v;
    }
    for (const [k, v] of Object.entries(n)) {
      if (SKIP.has(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const r = dig(v, names, kind, depth + 1);
      if (r != null) return r;
    }
    return null;
  }
  function author(u) {
    const L = u.legacy || {}, c = u.core || {}, rc = u.relationship_counts || {};
    const avatar = u.avatar?.image_url || L.profile_image_url_https || '';
    return {
      id: u.rest_id,
      handle: c.screen_name || L.screen_name || dig(u, ['screen_name'], 'string') || '',
      name: c.name || L.name || '',
      bio: u.profile_bio?.description ?? L.description ?? dig(u, ['description'], 'string') ?? '',
      followers: num(L.followers_count, rc.followers) ?? dig(u, ['followers_count']) ?? 0,
      following: num(L.friends_count, rc.following) ?? dig(u, ['friends_count', 'following_count']) ?? 0,
      created: Date.parse(c.created_at || L.created_at || dig(u, ['created_at'], 'string') || '') || 0,
      defaultAvatar: !!(L.default_profile_image ?? dig(u, ['default_profile_image'], 'bool') ?? /default_profile/.test(avatar)),
      verified: !!(u.is_blue_verified || L.verified || u.verification?.verified),
      avatar,
    };
  }
  function pick(n) {
    const L = n.legacy;
    if (L.retweeted_status_result || /^RT @\w+:/.test(L.full_text || '')) return null; // the original is read on its own
    const u = n.core?.user_results?.result;
    if (!u?.rest_id) return null;
    const note = n.note_tweet?.note_tweet_results?.result;
    let text = note?.text || L.full_text || '';
    const ents = [...(note?.entity_set?.urls || []), ...(L.entities?.urls || [])];
    const urls = ents.map((e) => e.expanded_url || e.display_url).filter(Boolean);
    for (const e of ents) if (e.url && e.expanded_url) text = text.split(e.url).join(e.expanded_url);
    return {
      id: n.rest_id,
      text: decode(text),
      urls,
      createdAt: Date.parse(L.created_at) || Date.now(),
      reply: !!L.in_reply_to_status_id_str,
      likes: L.favorite_count || 0,
      user: author(u),
    };
  }
  function walk(node, out, depth) {
    if (!node || typeof node !== 'object' || depth > 60) return;
    if (Array.isArray(node)) {
      for (const v of node) walk(v, out, depth + 1);
      return;
    }
    if (node.rest_id && node.legacy && typeof node.legacy.full_text === 'string') {
      try {
        const t = pick(node);
        if (t) out.push(t);
      } catch (_) { /* an unexpected shape: skip it */ }
    }
    for (const k in node) {
      const v = node[k];
      if (v && typeof v === 'object') walk(v, out, depth + 1);
    }
  }

  // ---- X's trending lists (the "What's happening" sidebar, Explore › Trending): name, category, post count
  // "12.1K posts", "1,234 posts", "12,1 k posts" (French), "2.3M posts"
  function count(s) {
    const m = String(s || '').replace(/[  ]/g, ' ').match(/(\d+(?:[.,\s]\d+)*)\s*([KkMm])?(?![a-z])/);
    if (!m) return null;
    const suf = (m[2] || '').toUpperCase();
    const raw = suf ? m[1].replace(/\s/g, '').replace(',', '.') : m[1].replace(/[.,\s]/g, '');
    const n = parseFloat(raw);
    return Number.isFinite(n) ? Math.round(n * (suf === 'K' ? 1e3 : suf === 'M' ? 1e6 : 1)) : null;
  }
  function trendsIn(node, out, depth) {
    if (!node || typeof node !== 'object' || depth > 40) return;
    if (Array.isArray(node)) {
      for (const v of node) trendsIn(v, out, depth + 1);
      return;
    }
    const name = typeof node.name === 'string' ? node.name.trim() : '';
    const meta = node.trend_metadata || node.trendMetadata;
    if (name && (node.__typename === 'TimelineTrend' || node.itemType === 'TimelineTrend' || meta || node.trend_url)) {
      const m = meta || {};
      const desc = String(m.meta_description || m.metaDescription || '');
      out.push({
        name,
        domain: String(m.domain_context || m.domainContext || ''),
        posts: /post|tweet|publi|beitr/i.test(desc) ? count(desc) : null,
      });
    }
    for (const k in node) {
      const v = node[k];
      if (v && typeof v === 'object') trendsIn(v, out, depth + 1);
    }
  }

  // only posts that talk about a token travel to Flock: a ticker, a contract or a token link
  const TOKENISH = /\$[A-Za-z][A-Za-z0-9]{1,11}\b|0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44}|pump\.fun|dexscreener|birdeye|gmgn\.ai|dextools|photon-sol|axiom\.trade/;
  const opOf = (url) => (String(url).match(/\/graphql\/[^/]+\/(\w+)/) || [])[1] || '';
  const isSearch = (op) => /^Search/i.test(op);
  let seen = 0; // posts read in this page
  let sseen = 0; // of which from X's search
  let last = 0;
  let answered = 0; // X's search answers since the current search began
  let trendsAt = 0;
  function handle(json, op) {
    const out = [];
    walk(json, out, 0);
    seen += out.length;
    last = Date.now();
    const keep = out.filter((t) => TOKENISH.test(t.text) || t.urls.some((u) => TOKENISH.test(u)));
    if (keep.length) post({ __flock: 'tweets', tweets: keep, frame: FRAME });
    const tr = [];
    trendsIn(json, tr, 0);
    if (tr.length) {
      trendsAt = Date.now();
      post({ __flock: 'trends', trends: tr.slice(0, 80), frame: FRAME });
    }
    if (isSearch(op)) {
      sseen += out.length;
      answered++;
    }
    if (FRAME && Array.isArray(json?.errors) && json.errors.some((e) => e?.code === 88)) post({ __flock: 'frame-rate', reset: 0 });
    return { n: out.length, kept: keep.length, trends: tr.length };
  }

  // ---- X's own search request, kept so the next searches can replay it with another query
  let lastSearch = null; // { url, method, headers, body }
  const headersOf = (h) => {
    const o = {};
    try {
      if (!h) return o;
      if (typeof h.forEach === 'function' && !Array.isArray(h)) h.forEach((v, k) => { o[k] = v; });
      else if (Array.isArray(h)) for (const [k, v] of h) o[k] = v;
      else Object.assign(o, h);
    } catch (_) { /* ignore */ }
    return o;
  };
  const keepSearch = (url, method, headers, body) => {
    if (!FRAME) return;
    try { lastSearch = { url: new URL(url, location.href).href, method: (method || 'GET').toUpperCase(), headers, body: typeof body === 'string' ? body : null }; } catch (_) { /* ignore */ }
  };
  // what X answered, for Flock's health line (op name, HTTP status, posts read)
  const report = (op, status, r, via) => {
    if (FRAME && op) post({ __flock: 'frame-op', op, status, n: r ? r.n : 0, via: via || 'page' });
  };

  const isGraphQL = (url) => typeof url === 'string' && url.includes('/graphql/');
  const xhrOpen = XMLHttpRequest.prototype.open;
  const xhrSend = XMLHttpRequest.prototype.send;
  const xhrHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__flockUrl = String(url);
    this.__flockMethod = method;
    this.__flockH = {};
    return xhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    if (this.__flockH) this.__flockH[k] = v;
    return xhrHeader.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    if (isGraphQL(this.__flockUrl)) {
      const op = opOf(this.__flockUrl);
      if (isSearch(op)) keepSearch(this.__flockUrl, this.__flockMethod, { ...this.__flockH }, body);
      this.addEventListener('load', () => {
        if (FRAME && this.status === 429 && isSearch(op)) post({ __flock: 'frame-rate', reset: Number(this.getResponseHeader('x-rate-limit-reset')) || 0 });
        let r = null;
        try {
          if (this.responseType === 'json') r = handle(this.response, op);
          else if (!this.responseType || this.responseType === 'text') r = handle(JSON.parse(this.responseText), op);
        } catch (_) { /* not JSON */ }
        report(op, this.status, r);
      });
    }
    return xhrSend.apply(this, arguments);
  };
  const nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    const p = nativeFetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
      if (isGraphQL(url)) {
        const op = opOf(url);
        if (isSearch(op)) {
          const h = { ...headersOf(typeof input === 'object' && input?.headers), ...headersOf(init?.headers) };
          keepSearch(url, init?.method || input?.method, h, init?.body);
        }
        p.then((res) => {
          if (FRAME && res.status === 429 && isSearch(op)) post({ __flock: 'frame-rate', reset: Number(res.headers.get('x-rate-limit-reset')) || 0 });
          return res.clone().json().then((j) => report(op, res.status, handle(j, op)), () => report(op, res.status, null));
        }).catch(() => {});
      }
    } catch (_) { /* never break X */ }
    return p;
  };

  if (!FRAME) return;

  // ---- the hidden search frame. Flock's content script (in the top page) sends one job at a time:
  // { kind: 'search', q, pages } or { kind: 'trends' }. Each job ends with a 'frame-done' message.
  const P = new URLSearchParams(location.search);
  const job = { kind: P.get('flock_kind') || 'search', q: P.get('q') || '', pages: Number(P.get('flock_pages')) || 1, from: 0, startAt: Date.now(), scrolls: 0, idle: 0, prev: 0, done: false, busy: false, via: 'page', status: 0 };
  let replayOK = null; // null: not tried yet; true: X accepts replays; false: it doesn't (load pages instead)
  // a refusal is remembered across page loads for 30 minutes, so Flock doesn't knock twice for every search
  let noReplayAt = Number(P.get('flock_noreplay')) || 0;
  const replayAllowed = () => replayOK === true || (replayOK === null && Date.now() - noReplayAt > 30 * 60000);
  post({ __flock: 'frame-hello', kind: job.kind, q: job.q });

  const finish = () => {
    if (job.done) return;
    job.done = true;
    post({ __flock: 'frame-done', kind: job.kind, q: job.q, seen: sseen - job.from, answered, via: job.via, status: job.status, replay: replayOK ?? (noReplayAt && Date.now() - noReplayAt < 30 * 60000 ? false : null) });
  };
  const pageURL = (kind, q, pages) => (kind === 'trends'
    ? '/explore/tabs/trending?flock_frame=1&flock_kind=trends'
    : `/search?q=${encodeURIComponent(q)}&src=typed_query&f=live&flock_frame=1&flock_pages=${pages}`);
  // the bottom cursor of a search answer: the next page of results
  function cursorIn(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 30) return null;
    if (Array.isArray(node)) {
      for (const v of node) {
        const c = cursorIn(v, depth + 1);
        if (c) return c;
      }
      return null;
    }
    if (node.cursorType === 'Bottom' && typeof node.value === 'string') return node.value;
    for (const k in node) {
      const v = node[k];
      if (v && typeof v === 'object') {
        const c = cursorIn(v, depth + 1);
        if (c) return c;
      }
    }
    return null;
  }
  // X's own last search request, with another query (and the next page's cursor)
  function replay(q, cursor) {
    const L = lastSearch;
    const fix = (v) => {
      const o = { ...(v || {}), rawQuery: q, count: 20, querySource: 'typed_query', product: 'Latest' };
      if (cursor) o.cursor = cursor;
      else delete o.cursor;
      return o;
    };
    const u = new URL(L.url);
    let body = null;
    if (L.method !== 'GET' && L.body) {
      const b = JSON.parse(L.body);
      b.variables = fix(b.variables);
      body = JSON.stringify(b);
    } else u.searchParams.set('variables', JSON.stringify(fix(JSON.parse(u.searchParams.get('variables') || '{}'))));
    return nativeFetch.call(window, u.href, { method: L.method, headers: L.headers, body, credentials: 'include' });
  }
  async function viaReplay(q, pages) {
    let cursor = null;
    for (let p = 0; p < pages; p++) {
      const res = await replay(q, cursor);
      job.status = res.status;
      if (res.status === 429) {
        post({ __flock: 'frame-rate', reset: Number(res.headers.get('x-rate-limit-reset')) || 0 });
        return 'rate';
      }
      let j = null;
      try { j = await res.json(); } catch (_) { /* not JSON */ }
      if (!res.ok || !j || !j.data) {
        report('SearchTimeline', res.status, null, 'replay');
        return p ? 'ok' : 'refused'; // a later page refused: keep what came
      }
      const r = handle(j, 'SearchTimeline');
      report('SearchTimeline', res.status, r, 'replay');
      if (Array.isArray(j.errors) && j.errors.some((e) => e?.code === 88)) return 'rate';
      cursor = cursorIn(j);
      if (!cursor || !r.n) break;
    }
    return 'ok';
  }
  async function start(kind, q, pages) {
    Object.assign(job, { kind, q, pages, from: sseen, startAt: Date.now(), scrolls: 0, idle: 0, prev: sseen, done: false, busy: true, via: 'page', status: 0 });
    answered = 0;
    if (kind === 'search' && lastSearch && replayAllowed()) {
      job.via = 'replay';
      let r = 'refused';
      try { r = await viaReplay(q, pages); } catch (_) { r = 'refused'; }
      if (r === 'ok' || r === 'rate') {
        replayOK = true;
        job.busy = false;
        return finish();
      }
      replayOK = false; // X wants its own fresh request each time: load the search page instead
      noReplayAt = Date.now();
    }
    job.via = 'page';
    location.replace(pageURL(kind, q, pages) + (noReplayAt ? `&flock_noreplay=${noReplayAt}` : '')); // a full load of X's page in this frame: X runs the search itself
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window.top || e.origin !== location.origin || !e.data || e.data.__flock !== 'go') return;
    start(e.data.kind === 'trends' ? 'trends' : 'search', String(e.data.q || ''), Math.max(1, Number(e.data.pages) || 1));
  });
  // a page load: wait for X's answer, scroll for more pages if asked, then say it's done
  setInterval(() => {
    if (job.done || job.busy) return;
    const t = Date.now() - job.startAt;
    if (job.kind === 'trends') {
      if ((trendsAt && Date.now() - trendsAt > 1500) || t > 20000) finish();
      return;
    }
    if (!answered) {
      if (t > 25000) finish(); // X never ran the search: Flock's health line says so
      return;
    }
    const got = sseen - job.from;
    if (!got) return finish(); // X answered: no posts
    if (job.scrolls < job.pages - 1) {
      const el = document.scrollingElement || document.documentElement;
      el.scrollTop = el.scrollHeight;
      window.dispatchEvent(new Event('scroll'));
      job.scrolls++;
    }
    job.idle = sseen === job.prev && Date.now() - last > 1200 ? job.idle + 1 : 0;
    job.prev = sseen;
    if ((job.scrolls >= job.pages - 1 && Date.now() - last > 1200) || job.idle >= 5) finish();
  }, 600);
})();
