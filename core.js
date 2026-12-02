/* Flock — the brain, in the background worker. Keeps every token mention seen on X, ties tickers to
   their contracts, fetches market data (DexScreener for market cap, liquidity, volume and launch time;
   GeckoTerminal for holders and on-chain risks) and ranks the radar. Read-only: it never trades. */
(function (root) {
  'use strict';
  const F = root.Flock;
  const { DAY, HOUR } = F;
  const KEEP = 7 * DAY;
  const MAX_MENTIONS = 3000; // per token
  const MAX_TOKENS = 600;
  const STORE_KEY = 'flock:state';
  const DEX = 'https://api.dexscreener.com';
  const GT = 'https://api.geckoterminal.com/api/v2';
  // DexScreener chain id → GeckoTerminal network id
  const GT_NET = { solana: 'solana', ethereum: 'eth', base: 'base', bsc: 'bsc', arbitrum: 'arbitrum', polygon: 'polygon_pos', avalanche: 'avax', sui: 'sui-network', ton: 'ton', tron: 'tron', abstract: 'abstract', blast: 'blast', optimism: 'optimism', sonic: 'sonic', hyperevm: 'hyperevm' };

  let S = { tokens: {}, links: {}, authors: {}, seen: [], v: 1 };
  let seenSet = new Set();
  let loaded = null;
  let saveT = 0;
  const now = () => Date.now();

  async function load() {
    if (loaded) return loaded;
    loaded = (async () => {
      const got = await chrome.storage.local.get(STORE_KEY);
      if (got[STORE_KEY]?.v === 1) S = got[STORE_KEY];
      seenSet = new Set(S.seen);
      if (!S.fix13) {
        for (const tok of Object.values(S.tokens)) {
          if (tok.rate && !tok.rate.n) {
            delete tok.rate;
            delete tok.rateLog;
          }
        }
        S.fix13 = 1;
      }
      if (!S.byAuthor || S.byAuthorV !== 3) indexAuthors();
    })();
    return loaded;
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      S.seen = [...seenSet].slice(-50000);
      chrome.storage.local.set({ [STORE_KEY]: S });
    }, 1500);
  }

  // ---------- ingest: posts seen on X (timeline, search, threads, the hidden search frame)
  const tokenKey = (address) => `ca:${address}`;
  function ensure(key, base) {
    if (!S.tokens[key]) S.tokens[key] = { key, mentions: [], firstSeen: now(), ...base };
    return S.tokens[key];
  }
  function bestLink(ticker) {
    const l = S.links[ticker];
    if (!l) return null;
    let best = null;
    let n = 0;
    for (const [addr, c] of Object.entries(l)) if (c > n) { n = c; best = addr; }
    return n >= 1 ? best : null;
  }
  /** tweets: [{ id, text, urls, createdAt, reply, likes, user: { id, handle, name, bio, followers, following, created, defaultAvatar, verified, avatar } }] */
  // ---------- each account's latest tokens (for the pill next to their name on X)
  // S.byAuthor[authorId] = [[tokenKey, ticker, time], …] newest first, a few distinct tokens
  function remember(aid, keys, t) {
    S.byAuthor = S.byAuthor || {};
    let list = S.byAuthor[aid] || [];
    for (const [key, base] of keys) {
      const old = list.find((x) => x[0] === key);
      list = [[key, base.ticker || old?.[1] || '', Math.max(t, old?.[2] || 0), base.major ? 1 : 0, (old?.[4] || (old ? 1 : 0)) + 1], ...list.filter((x) => x !== old)];
    }
    // the newest 8, plus the one posted about most if it is older
    const byTime = list.sort((a, b) => b[2] - a[2]);
    const most = byTime.reduce((m, x) => ((x[4] || 1) > (m?.[4] || 1) ? x : m), null);
    S.byAuthor[aid] = most && !byTime.slice(0, 8).includes(most) ? [...byTime.slice(0, 7), most] : byTime.slice(0, 8);
  }
  function indexAuthors() {
    const prev = S.byAuthor || {};
    S.byAuthor = {};
    S.byAuthorV = 3;
    for (const tok of Object.values(S.tokens)) {
      for (const m of tok.mentions) {
        const list = S.byAuthor[m.a] || (S.byAuthor[m.a] = []);
        const old = list.find((x) => x[0] === tok.key);
        if (old) {
          old[2] = Math.max(old[2], m.t);
          old[4] = (old[4] || 1) + 1;
        } else list.push([tok.key, tok.ticker || '', m.t, tok.major ? 1 : 0, 1]);
      }
    }
    // keep what was known about accounts whose posts are gone (older than a week)
    for (const [id, list] of Object.entries(prev)) if (!S.byAuthor[id]) S.byAuthor[id] = list.map((x) => [x[0], x[1], x[2], x[3] || 0, x[4] || 1]);
    for (const id of Object.keys(S.byAuthor)) S.byAuthor[id] = S.byAuthor[id].sort((a, b) => b[2] - a[2]).slice(0, 8);
  }
  async function ingest(tweets) {
    await load();
    let added = 0;
    for (const tw of tweets || []) {
      if (!tw || !tw.id || seenSet.has(tw.id) || !tw.user?.id) continue;
      const found = F.tokensIn(tw.text, tw.urls);
      if (!found.cashtags.length && !found.addresses.length) continue;
      seenSet.add(tw.id);
      const u = tw.user;
      S.authors[u.id] = { handle: u.handle, name: u.name, bio: (u.bio || '').slice(0, 200), followers: u.followers || 0, following: u.following || 0, created: u.created || 0, defaultAvatar: !!u.defaultAvatar, verified: !!u.verified, avatar: u.avatar || '', at: now() };
      // a post that gives one contract and tickers ties them together
      if (found.addresses.length === 1) {
        for (const t of found.cashtags) {
          if (F.MAJORS.has(t)) continue;
          S.links[t] = S.links[t] || {};
          S.links[t][found.addresses[0].address] = (S.links[t][found.addresses[0].address] || 0) + 1;
        }
      }
      const keys = new Map();
      for (const a of found.addresses) keys.set(tokenKey(a.address), { address: a.address, chain: a.chain, kind: a.kind });
      for (const t of found.cashtags) {
        if (F.MAJORS.has(t)) {
          keys.set(`$${t}`, { ticker: t, major: true });
          continue;
        }
        const addr = bestLink(t);
        if (addr) {
          if (!keys.has(tokenKey(addr))) keys.set(tokenKey(addr), { address: addr, ticker: t });
          else keys.get(tokenKey(addr)).ticker = t;
        } else if (!found.addresses.length) keys.set(`$${t}`, { ticker: t });
      }
      remember(u.id, keys, tw.createdAt || now());
      const read = F.readMention(tw.text);
      const m = { id: tw.id, t: tw.createdAt || now(), a: u.id, reply: !!tw.reply, likes: tw.likes || 0, text: String(tw.text || '').slice(0, 220), ...read };
      for (const [key, base] of keys) {
        const tok = ensure(key, { address: base.address || '', chain: base.chain || '', kind: base.kind || '', ticker: base.ticker || '', major: !!base.major });
        if (base.ticker && !tok.ticker) tok.ticker = base.ticker;
        if (base.chain && !tok.chain) tok.chain = base.chain;
        if (!tok.mentions.some((x) => x.id === m.id)) {
          tok.mentions.push(m);
          tok.lastSeen = now();
          added++;
        }
      }
      // a ticker that now has a contract: move its earlier mentions there
      for (const t of found.cashtags) {
        const addr = bestLink(t);
        if (addr && S.tokens[`$${t}`]) merge(`$${t}`, tokenKey(addr));
      }
    }
    if (added) {
      prune();
      save();
    }
    return { added };
  }
  function merge(from, to) {
    const a = S.tokens[from];
    if (!a || from === to) return;
    const b = ensure(to, { address: to.slice(3), ticker: a.ticker || '' });
    const ids = new Set(b.mentions.map((m) => m.id));
    for (const m of a.mentions) if (!ids.has(m.id)) b.mentions.push(m);
    b.mentions.sort((x, y) => x.t - y.t);
    b.firstSeen = Math.min(b.firstSeen, a.firstSeen);
    b.lastSeen = Math.max(b.lastSeen || 0, a.lastSeen || 0);
    if (!b.ticker) b.ticker = a.ticker;
    // what Flock learned while it only knew the ticker: where it was found, X's trend, its measured pace
    const newer = (k) => {
      if (a[k] && (!b[k] || (a[k].at || 0) > (b[k].at || 0))) b[k] = a[k];
    };
    newer('cand');
    newer('xtrend');
    newer('rate');
    if (a.rateLog) b.rateLog = [...(b.rateLog || []), ...a.rateLog].sort((x, y) => x[0] - y[0]).slice(-60);
    b.askedAt = Math.max(b.askedAt || 0, a.askedAt || 0) || undefined;
    for (const k of ['cgId', 'name']) if (a[k] && !b[k]) b[k] = a[k];
    b.ref = Math.max(b.ref || 0, a.ref || 0) || undefined;
    delete S.tokens[from];
  }
  function prune() {
    const cut = now() - KEEP;
    for (const [k, tok] of Object.entries(S.tokens)) {
      tok.mentions = tok.mentions.filter((m) => m.t >= cut).slice(-MAX_MENTIONS);
      const keep = tok.mentions.length || (tok.cand && now() - tok.cand.at < DAY) || (tok.rate && now() - tok.rate.at < DAY) || (tok.ref && now() - tok.ref < DAY);
      if (!keep) delete S.tokens[k];
    }
    const keys = Object.keys(S.tokens);
    if (keys.length > MAX_TOKENS) {
      keys.sort((x, y) => (S.tokens[x].lastSeen || 0) - (S.tokens[y].lastSeen || 0));
      for (const k of keys.slice(0, keys.length - MAX_TOKENS)) delete S.tokens[k];
    }
    if (Object.keys(S.authors).length > 40000) {
      const used = new Set();
      for (const tok of Object.values(S.tokens)) for (const m of tok.mentions) used.add(m.a);
      for (const id of Object.keys(S.authors)) if (!used.has(id)) delete S.authors[id];
    }
  }

  // ---------- market data
  async function getJSON(url, ms = 12000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      if (r.status === 429) return { rate: true };
      if (!r.ok) return { error: r.status };
      return { json: await r.json() };
    } catch (e) {
      return { error: e.name === 'AbortError' ? 'timeout' : 'network' };
    } finally {
      clearTimeout(timer);
    }
  }
  // the main pair of a token: the one with the most liquidity; launch = its oldest pair
  function fromPairs(pairs, address) {
    const mine = (pairs || []).filter((p) => p && p.baseToken && (!address || String(p.baseToken.address).toLowerCase() === String(address).toLowerCase()));
    if (!mine.length) return null;
    mine.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const p = mine[0];
    return {
      chain: p.chainId, address: p.baseToken.address, symbol: p.baseToken.symbol, name: p.baseToken.name,
      priceUsd: Number(p.priceUsd) || null, mcap: p.marketCap ?? p.fdv ?? null, fdv: p.fdv ?? null, liquidity: p.liquidity?.usd ?? null,
      vol24: p.volume?.h24 ?? null, vol1h: p.volume?.h1 ?? null, change1h: p.priceChange?.h1 ?? null, change24: p.priceChange?.h24 ?? null,
      buys1h: p.txns?.h1?.buys ?? null, sells1h: p.txns?.h1?.sells ?? null,
      launchedAt: Math.min(...mine.map((x) => x.pairCreatedAt || Infinity)) || null, dex: p.dexId, url: p.url, pair: p.pairAddress || '',
      image: p.info?.imageUrl || '', socials: (p.info?.socials || []).map((s) => ({ type: s.type, url: s.url })).slice(0, 4), website: p.info?.websites?.[0]?.url || '',
      at: now(),
    };
  }
  // DexScreener: up to 30 tokens of one chain per call
  async function refreshDex(tokens) {
    const byChain = new Map();
    for (const t of tokens) {
      if (!t.address) continue;
      if (!t.chain) { // a 0x address: which chain? DexScreener's search knows
        const r = await getJSON(`${DEX}/latest/dex/search?q=${encodeURIComponent(t.address)}`);
        const mk = r.json && fromPairs(r.json.pairs, t.address);
        if (mk) {
          t.chain = mk.chain;
          t.market = { ...t.market, ...mk };
        }
        continue;
      }
      if (!byChain.has(t.chain)) byChain.set(t.chain, []);
      byChain.get(t.chain).push(t);
    }
    for (const [chain, list] of byChain) {
      for (let i = 0; i < list.length; i += 30) {
        const part = list.slice(i, i + 30);
        const r = await getJSON(`${DEX}/tokens/v1/${chain}/${part.map((t) => t.address).join(',')}`);
        if (!r.json) continue;
        for (const t of part) {
          const mk = fromPairs(r.json, t.address);
          if (mk) t.market = { ...t.market, ...mk };
          else if (t.kind === 'pair' || t.kind === 'any') await resolvePair(t, chain);
          else t.market = { ...(t.market || {}), at: now(), none: true };
        }
      }
    }
  }
  // a link to a pair (DexScreener, DEXTools, Photon, Axiom): find the token behind it
  async function resolvePair(t, chain) {
    const r = await getJSON(`${DEX}/latest/dex/pairs/${chain}/${t.address}`);
    const p = r.json?.pairs?.[0] || r.json?.pair;
    if (!p?.baseToken?.address) return;
    const to = tokenKey(p.baseToken.address.startsWith('0x') ? p.baseToken.address.toLowerCase() : p.baseToken.address);
    merge(t.key, to);
    const tok = S.tokens[to];
    if (tok) {
      tok.chain = chain;
      tok.market = { ...tok.market, ...fromPairs([p], p.baseToken.address) };
    }
  }
  // a ticker nobody posted the contract of: DexScreener's best match (same symbol, most volume today)
  async function resolveTicker(tok) {
    tok.triedAt = now();
    const r = await getJSON(`${DEX}/latest/dex/search?q=${encodeURIComponent(tok.ticker)}`);
    const pairs = (r.json?.pairs || []).filter((p) => String(p.baseToken?.symbol || '').toUpperCase() === tok.ticker);
    if (!pairs.length) return;
    const byToken = new Map();
    for (const p of pairs) {
      const k = String(p.baseToken.address);
      byToken.set(k, (byToken.get(k) || 0) + (p.volume?.h24 || 0));
    }
    const [addr] = [...byToken.entries()].sort((a, b) => b[1] - a[1])[0];
    const key = tokenKey(addr.startsWith('0x') ? addr.toLowerCase() : addr);
    merge(tok.key, key);
    if (!F.MAJORS.has(tok.ticker)) {
      S.links[tok.ticker] = S.links[tok.ticker] || {};
      const a = addr.startsWith('0x') ? addr.toLowerCase() : addr;
      S.links[tok.ticker][a] = Math.max(S.links[tok.ticker][a] || 0, 1);
    }
    const t = S.tokens[key];
    if (t) {
      t.guessed = byToken.size > 1; // several tokens share this ticker: Flock picked the busiest
      t.market = { ...t.market, ...fromPairs(pairs, addr) };
      t.chain = t.market.chain;
    }
  }
  // Launch time: the oldest of all its pairs (the token endpoint only returns some of them). Once per token.
  async function refreshLaunch(t) {
    if (!t.chain || !t.address || t.launchChecked) return;
    const r = await getJSON(`${DEX}/token-pairs/v1/${t.chain}/${t.address}`);
    if (!Array.isArray(r.json)) return;
    const ts = r.json.map((p) => p.pairCreatedAt).filter(Boolean);
    if (ts.length) t.launch = Math.min(...ts);
    t.launchChecked = now();
  }
  // GeckoTerminal: holders, top-10 share, mint and freeze authority, honeypot, dev holding.
  // About 30 calls a minute for everyone: one at a time, and only for the tokens on top of the radar.
  let gtNext = 0;
  async function refreshHolders(t) {
    const net = GT_NET[t.chain];
    if (!net || !t.address) return;
    if (now() < gtNext) return;
    gtNext = now() + 2500;
    const r = await getJSON(`${GT}/networks/${net}/tokens/${t.address}/info`);
    if (r.rate) {
      gtNext = now() + 60000;
      return;
    }
    const a = r.json?.data?.attributes;
    if (!a) {
      t.holdersAt = now();
      return;
    }
    if (a.image_url && !/missing/i.test(a.image_url)) t.gtImage = a.image_url;
    const top10 = Number(a.holders?.distribution_percentage?.top_10);
    t.market = {
      ...t.market,
      holders: a.holders?.count ?? null,
      top10: Number.isFinite(top10) ? top10 : null,
      mintAuthority: a.mint_authority && a.mint_authority !== 'no' ? true : a.mint_authority === 'no' ? false : null,
      freezeAuthority: a.freeze_authority && a.freeze_authority !== 'no' ? true : a.freeze_authority === 'no' ? false : null,
      honeypot: a.is_honeypot === 'yes' || a.is_honeypot === true,
      devHolding: a.developer_holding_percentage != null ? Number(a.developer_holding_percentage) : null,
      twitter: a.twitter_handle || '',
    };
    const prev = t.holdersLog || [];
    if (a.holders?.count != null) t.holdersLog = [...prev, [now(), a.holders.count]].slice(-48);
    t.holdersAt = now();
  }

  // ---------- live: how much X talks about each ticker right now
  // Flock searches X for "$TICKER" (latest posts). The newest page of results tells the real pace:
  // 20 posts over 6 minutes ≈ 200 posts an hour. That's X's whole volume, not just what Flock saw.
  function findByTicker(t) {
    if (!t) return null;
    if (F.MAJORS.has(t)) return S.tokens[`$${t}`] || null;
    const addr = bestLink(t);
    if (addr && S.tokens[tokenKey(addr)]) return S.tokens[tokenKey(addr)];
    if (S.tokens[`$${t}`]) return S.tokens[`$${t}`];
    let best = null;
    for (const tok of Object.values(S.tokens)) {
      if ((tok.ticker || tok.market?.symbol || '').toUpperCase() !== t) continue;
      if (!best || (tok.market?.vol24 || 0) > (best.market?.vol24 || 0)) best = tok;
    }
    return best;
  }
  /** sample = { key, ticker, posts: [{ id, t, a }] } from one "$TICKER" search */
  async function measure(sample) {
    await load();
    const tok = (sample.key && S.tokens[sample.key]) || findByTicker(sample.ticker);
    if (!tok) return null;
    const at = now();
    const posts = (sample.posts || []).filter((p) => p && p.t).sort((a, b) => b.t - a.t);
    const hourAgo = at - HOUR;
    const inHour = posts.filter((p) => p.t >= hourAgo);
    let perHour = 0;
    if (posts.length >= 2 && posts[posts.length - 1].t >= hourAgo) {
      // the whole page is within the last hour: the pace keeps going past it
      const span = Math.max(60000, posts[0].t - posts[posts.length - 1].t);
      perHour = Math.round(((posts.length - 1) / span) * HOUR);
    } else perHour = inHour.length; // the page reaches back past the hour: count what's inside it
    const prev = (tok.rateLog || []).filter(([t]) => at - t >= 25 * 60000 && at - t <= 3 * HOUR).pop();
    // people: distinct accounts in the newest posts X showed, over the time those posts cover
    const people = new Set(posts.map((p) => p.a).filter(Boolean)).size;
    const span = posts.length >= 2 ? posts[0].t - posts[posts.length - 1].t : 0;
    tok.rate = { perHour, authors: new Set(inHour.map((p) => p.a)).size, people, span, n: posts.length, at, newest: posts[0]?.t || 0, prev: prev ? prev[1] : null };
    if (posts.length) tok.rateLog = [...(tok.rateLog || []), [at, perHour]].slice(-60);
    const ids = new Set(posts.map((p) => p.id));
    for (const m of tok.mentions) if (ids.has(m.id)) m.s = 1; // pulled by Flock's search, not seen in the wild
    tok.askedAt = 0;
    save();
    return tok.rate;
  }
  // Markets' own "trending" lists: candidates whose X chatter Flock then measures.
  const NET_CHAIN = { solana: 'solana', eth: 'ethereum', base: 'base', bsc: 'bsc', arbitrum: 'arbitrum', polygon_pos: 'polygon', avax: 'avalanche', 'sui-network': 'sui', ton: 'ton', tron: 'tron' };
  function addCandidate({ ticker, address, chain, source, cgId, name }) {
    const T = ticker ? String(ticker).toUpperCase().replace(/^\$/, '') : '';
    if (T && (F.NOT_TOKENS.has(T) || !/^[A-Z][A-Z0-9]{1,11}$/.test(T))) return;
    const addr = address ? (String(address).startsWith('0x') ? String(address).toLowerCase() : String(address)) : '';
    let tok = addr ? S.tokens[tokenKey(addr)] : null;
    if (!tok && T) tok = findByTicker(T);
    if (!tok) tok = ensure(addr ? tokenKey(addr) : `$${T}`, { address: addr, chain: chain || '', ticker: T, major: F.MAJORS.has(T) });
    if (T && !tok.ticker) tok.ticker = T;
    if (chain && !tok.chain) tok.chain = chain;
    if (cgId && !tok.cgId) tok.cgId = cgId;
    if (name && !tok.name) tok.name = name;
    tok.cand = { source, at: now() };
    if (T && addr && !F.MAJORS.has(T)) {
      S.links[T] = S.links[T] || {};
      S.links[T][addr] = Math.max(S.links[T][addr] || 0, 1);
    }
  }
  async function refreshTrending() {
    if (now() - (S.trendAt || 0) < 5 * 60000) return;
    S.trendAt = now();
    const d = await getJSON(`${DEX}/token-boosts/top/v1`);
    for (const x of (Array.isArray(d.json) ? d.json : []).slice(0, 30)) addCandidate({ address: x.tokenAddress, chain: x.chainId, source: 'boosted on DexScreener' });
    const c = await getJSON('https://api.coingecko.com/api/v3/search/trending');
    for (const it of c.json?.coins || []) addCandidate({ ticker: it.item?.symbol, cgId: it.item?.id, name: it.item?.name, source: 'trending on CoinGecko' });
    if (now() >= gtNext) {
      gtNext = now() + 2500;
      const g = await getJSON(`${GT}/networks/trending_pools?page=1`);
      if (g.rate) gtNext = now() + 60000;
      for (const p of g.json?.data || []) {
        const id = p.relationships?.base_token?.data?.id || '';
        const cut = id.indexOf('_');
        if (cut < 0) continue;
        const chain = NET_CHAIN[id.slice(0, cut)];
        const sym = String(p.attributes?.name || '').split(' / ')[0];
        if (chain) addCandidate({ ticker: sym, address: id.slice(cut + 1), chain, source: 'trending on GeckoTerminal' });
      }
    }
  }
  // Majors (and CoinGecko-only coins): price, market cap and volume from CoinGecko, every 3 minutes.
  async function refreshMajors(list) {
    const ids = [...new Set(list.map((t) => t.cgId || F.MAJOR_IDS[t.ticker]).filter(Boolean))].slice(0, 120);
    if (!ids.length || now() - (S.cgAt || 0) < 3 * 60000) return;
    S.cgAt = now();
    const r = await getJSON(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids.join(',')}&price_change_percentage=1h,24h`);
    if (!Array.isArray(r.json)) return;
    const byId = new Map(r.json.map((c) => [c.id, c]));
    for (const t of list) {
      const c = byId.get(t.cgId || F.MAJOR_IDS[t.ticker]);
      if (!c || (t.address && t.market?.mcap != null && !t.major)) continue; // DEX data wins for tokens with a contract
      t.market = { ...t.market, symbol: String(c.symbol).toUpperCase(), name: c.name, priceUsd: c.current_price, mcap: c.market_cap, vol24: c.total_volume, change1h: c.price_change_percentage_1h_in_currency != null ? Math.round(c.price_change_percentage_1h_in_currency * 10) / 10 : null, change24: c.price_change_percentage_24h, image: c.image, url: `https://www.coingecko.com/en/coins/${c.id}`, at: now() };
    }
  }

  // What to search next on X: a never-measured ticker first, then the most talked whose number is
  // getting old (the hotter, the more often), and every third time a broad search to find new ones.
  // broad searches: each one brings back a page of the newest posts with many tickers in them
  const DISCOVER = ['pump.fun OR dexscreener OR gmgn', '"CA:" OR "ca:" OR "contract:"', 'memecoin OR "just launched" OR CTO', '$SOL OR $ETH OR $BTC', '"new ticker" OR "bonding curve" OR aped', 'solana gem OR "base chain" OR 100x', '"cult coin" OR "community takeover"', '"dev sold" OR jeets OR "ape in"'];

  // ---------- X's own trending lists ("Trending in Cryptocurrency · 12.1K posts")
  const CRYPTO_CTX = /crypto|bitcoin|blockchain|web3|nft|defi|memecoin|token|cryptomonnaie|krypto/i;
  const NAME_TICKER = (() => {
    const o = {};
    for (const [T, id] of Object.entries(F.MAJOR_IDS || {})) o[id.replace(/-\d+$/, '').replace(/-/g, ' ')] = T;
    Object.assign(o, { xrp: 'XRP', bnb: 'BNB', 'shiba inu': 'SHIB', shib: 'SHIB', eth: 'ETH', btc: 'BTC', sol: 'SOL', doge: 'DOGE', pepe: 'PEPE', hyperliquid: 'HYPE', polygon: 'POL', avalanche: 'AVAX', toncoin: 'TON' });
    return o;
  })();
  const SURE_NAMES = new Set(['bitcoin', 'ethereum', 'solana', 'dogecoin', 'ripple', 'xrp', 'cardano', 'binancecoin', 'bnb', 'shiba inu', 'litecoin', 'chainlink', 'polkadot', 'hyperliquid', 'btc', 'eth', 'sol', 'doge', 'shib', 'toncoin', 'bitcoin cash', 'ethereum classic', 'monero', 'kaspa', 'bittensor']);
  function trendTicker(tr) {
    const name = String(tr.name || '').trim();
    const m = name.match(/^\$([A-Za-z][A-Za-z0-9]{1,11})$/);
    if (m) return m[1].toUpperCase(); // "$PENGU" is a ticker whatever the category
    const bare = name.replace(/^#/, '');
    const byName = NAME_TICKER[bare.toLowerCase()];
    // "Bitcoin", "#Solana"; everyday words (Cosmos, Stellar, Pepe the footballer…) only when X files them under crypto
    if (byName && (SURE_NAMES.has(bare.toLowerCase()) || CRYPTO_CTX.test(tr.domain || ''))) return byName;
    if (/^[A-Z][A-Z0-9]{1,9}$/.test(bare) && (F.MAJORS.has(bare) || CRYPTO_CTX.test(tr.domain || ''))) return bare; // "PEPE" trending in crypto
    return '';
  }
  async function trends(list) {
    await load();
    const at = now();
    let crypto = 0;
    for (const tr of (Array.isArray(list) ? list : []).slice(0, 120)) {
      const T = trendTicker(tr);
      if (!T || F.NOT_TOKENS.has(T)) continue;
      addCandidate({ ticker: T, source: 'trending on X' });
      const tok = findByTicker(T) || S.tokens[`$${T}`];
      if (!tok) continue;
      tok.xtrend = { name: String(tr.name).slice(0, 40), domain: String(tr.domain || '').slice(0, 60), posts: Number.isFinite(tr.posts) ? tr.posts : null, at };
      crypto++;
    }
    if (crypto) save();
    return { crypto };
  }
  let slot = 0;
  let dIdx = 0;
  function talkGuess(t, at) {
    if (t.rate) return t.rate.perHour;
    const xt = t.xtrend && at - t.xtrend.at < 3 * HOUR ? t.xtrend : null; // X's trend count: roughly a day of posts
    return Math.max(t.mentions.filter((m) => at - m.t < HOUR).length * 3 + t.mentions.filter((m) => at - m.t < DAY).length * 0.2 + (t.cand ? 1 : 0), xt?.posts ? xt.posts / 24 : xt ? 20 : 0);
  }
  async function nextQuery() {
    await load();
    slot++;
    const discover = () => ({ kind: 'discover', q: DISCOVER[dIdx++ % DISCOVER.length], pages: 3 });
    const at = now();
    // X's trending list first, then every 10 minutes: what all of X talks about, with post counts
    if (at - (S.xTrendsAt || 0) > 10 * 60000) {
      S.xTrendsAt = at;
      return { kind: 'trends', q: 'X trends', pages: 1 };
    }
    // every other search looks up accounts on screen that Flock knows nothing about
    if (lookQ.size && slot % 3 !== 0) {
      const handles = [...lookQ.keys()].slice(-10).reverse();
      for (const h of handles) lookQ.delete(h);
      return { kind: 'lookup', q: `(${handles.map((h) => `from:${h}`).join(' OR ')}) filter:cashtags`, handles, pages: 1 };
    }
    if (slot % 3 === 0 && (!lookQ.size || slot % 6 === 0)) return discover();
    const due = [];
    for (const t of Object.values(S.tokens)) {
      const tick = t.ticker || t.market?.symbol;
      if (!tick || !/^[A-Z][A-Z0-9]{1,11}$/i.test(tick)) continue;
      if (t.askedAt && at - t.askedAt < 5 * 60000) continue;
      const alive = t.mentions.some((m) => at - m.t < DAY) || (t.cand && at - t.cand.at < DAY);
      if (!alive) continue;
      const hot = talkGuess(t, at);
      const age = t.rate ? at - t.rate.at : Infinity;
      const every = hot >= 200 ? 6 * 60000 : hot >= 40 ? 12 * 60000 : hot >= 8 ? 25 * 60000 : 60 * 60000;
      if (age < every) continue;
      due.push({ t, tick, prio: age === Infinity ? 1e6 + hot : hot + age / 60000 });
    }
    if (!due.length) return discover();
    due.sort((a, b) => b.prio - a.prio);
    const { t, tick } = due[0];
    t.askedAt = at;
    return { kind: 'measure', q: `$${String(tick).toUpperCase()}`, key: t.key, ticker: String(tick).toUpperCase(), pages: 1 };
  }

  // ---------- the radar
  function scored(tok, at = now()) {
    const pace = tok.rate ? { now: tok.rate.perHour, prev: tok.rate.prev } : null;
    const c = F.cultScore({ ticker: tok.ticker || tok.market?.symbol, name: tok.market?.name, mentions: tok.mentions, authors: S.authors, pace }, at);
    if (tok.major) return { ...c, score: 0, stage: 'quiet', why: [] }; // a cult score means nothing for Bitcoin
    return c;
  }
  function summary(tok, at = now()) {
    const c = scored(tok, at);
    const mk = tok.market ? { ...tok.market, launchedAt: tok.launch || tok.market.launchedAt || null } : null;
    const day = tok.mentions.filter((m) => at - m.t < DAY);
    const per = new Map();
    for (const m of day) per.set(m.a, (per.get(m.a) || 0) + 1);
    const talkers = [...per.keys()].map((id) => ({ id, ...S.authors[id], posts: per.get(id) })).filter((a) => a.handle).sort((a, b) => (b.followers || 0) - (a.followers || 0));
    const spark = Array.from({ length: 12 }, (_, i) => day.filter((m) => at - m.t >= (11 - i) * 2 * HOUR && at - m.t < (12 - i) * 2 * HOUR).length);
    const talk = {
      perHour: tok.rate ? tok.rate.perHour : null, // measured on X: its whole volume
      authors1h: tok.rate && tok.rate.n ? tok.rate.authors : null,
      people: tok.rate && tok.rate.n && tok.rate.people != null && at - tok.rate.at < 6 * HOUR ? tok.rate.people : null,
      span: tok.rate && tok.rate.n && tok.rate.newest ? tok.rate.at - tok.rate.newest + (tok.rate.span || 0) : 0, // from the oldest of those posts to the measure
      measuredAt: tok.rate ? tok.rate.at : 0,
      trend: tok.rate && tok.rate.prev != null ? (tok.rate.perHour + 1) / (tok.rate.prev + 1) : null,
      talkers24: per.size, // distinct accounts Flock saw in 24h
      guess: Math.round(talkGuess(tok, at)),
    };
    const hl = tok.holdersLog || [];
    const holdersGrowth = hl.length >= 2 && hl[0][1] ? (hl[hl.length - 1][1] - hl[0][1]) / hl[0][1] : null;
    return {
      key: tok.key, ticker: tok.ticker || mk?.symbol || '', name: mk?.name || tok.name || '', major: !!tok.major, source: tok.cand?.source || '', talk, chain: tok.chain || mk?.chain || '', address: tok.address || '',
      xtrend: tok.xtrend && at - tok.xtrend.at < 6 * HOUR ? tok.xtrend : null,
      img: mk?.image || tok.gtImage || '',
      guessed: !!tok.guessed, unresolved: tok.key.startsWith('$') && !tok.major && !tok.cgId,
      score: c.score, stage: c.stage, parts: c.parts, why: c.why, counts: c.counts,
      risks: [...c.risks, ...F.marketRisks(mk, at)], market: mk, marketStage: F.marketStage(mk, at), holdersGrowth,
      talkers: talkers.slice(0, 40), spark, firstSeen: tok.firstSeen,
    };
  }
  async function radar({ limit = 150 } = {}) {
    await load();
    const at = now();
    const list = [];
    for (const tok of Object.values(S.tokens)) {
      const measured = tok.rate && at - tok.rate.at < 6 * HOUR && tok.rate.perHour > 0;
      const cand = tok.cand && at - tok.cand.at < DAY && (tok.market || tok.major || (tok.xtrend && at - tok.xtrend.at < 6 * HOUR));
      if (!measured && !cand && tok.mentions.filter((m) => at - m.t < DAY).length < 2) continue;
      const sm = summary(tok, at);
      sm.talkers = sm.talkers.slice(0, 6);
      list.push(sm);
    }
    const pace = (t) => (t.talk.perHour != null ? t.talk.perHour : t.talk.guess);
    list.sort((a, b) => pace(b) - pace(a) || b.score - a.score || (b.market?.vol24 || 0) - (a.market?.vol24 || 0));
    const measuredN = list.filter((t) => t.talk.perHour != null).length;
    return { tokens: list.slice(0, limit), total: list.length, measured: measuredN, posts: seenSet.size, at };
  }
  let handles = { at: 0, n: -1, map: new Map() };
  function handleMap() {
    const n = Object.keys(S.authors).length;
    if (now() - handles.at > 30000 || n !== handles.n) {
      const map = new Map();
      for (const [id, a] of Object.entries(S.authors)) if (a.handle) map.set(a.handle.toLowerCase(), id);
      handles = { at: now(), n, map };
    }
    return handles.map;
  }
  // An account Flock never saw posting about a token gets looked up on X: one search for up to 10 accounts,
  // "(from:a OR from:b …) filter:cashtags", newest first. Each account is looked up at most every 12 hours.
  const lookQ = new Map(); // handle (lowercase) → when it was asked
  const retried = new Set();
  const LOOK_EVERY = 12 * HOUR;
  const firstAsk = new Map();
  function wantLookup(k) {
    if (!/^[a-z0-9_]{1,15}$/.test(k)) return;
    if (S.looked?.[k] && now() - S.looked[k] < LOOK_EVERY) return;
    const f = firstAsk.get(k);
    if (!f) {
      firstAsk.set(k, now());
      if (firstAsk.size > 600) firstAsk.delete(firstAsk.keys().next().value);
      return;
    }
    if (now() - f < 5000) return;
    firstAsk.delete(k);
    lookQ.delete(k);
    lookQ.set(k, now());
    while (lookQ.size > 60) lookQ.delete(lookQ.keys().next().value);
  }
  function lookedUp({ handles, found, full }) {
    S.looked = S.looked || {};
    const at = now();
    const got = new Set((found || []).map((h) => String(h).toLowerCase()));
    for (const h of handles || []) {
      const k = String(h).toLowerCase();
      // a full page may be one busy account's posts only: the others get one more try on their own
      if (!got.has(k) && full && !retried.has(k)) {
        retried.add(k);
        lookQ.set(k, at);
        continue;
      }
      S.looked[k] = at;
      retried.delete(k);
    }
    const keys = Object.keys(S.looked);
    if (keys.length > 6000) for (const k of keys.sort((a, b) => S.looked[a] - S.looked[b]).slice(0, keys.length - 6000)) delete S.looked[k];
    save();
    return true;
  }
  const wantMkt = new Set();
  let wantBusy = false;
  async function fillWanted() {
    if (wantBusy || !wantMkt.size) return;
    wantBusy = true;
    try {
      const at = now();
      const keys = [...wantMkt].slice(0, 8);
      for (const k of keys) wantMkt.delete(k);
      const list = [];
      for (const k of keys) {
        let t = S.tokens[k];
        if (!t) continue;
        if (t.major) {
          if (!t.market?.at || at - t.market.at > 5 * 60000) await refreshMajors([t]);
          continue;
        }
        if (!t.address && t.ticker && (!t.triedAt || at - t.triedAt > 10 * 60000)) {
          await resolveTicker(t);
          t = findByTicker(t.ticker) || t;
        }
        if (t.address) list.push(t);
      }
      await refreshDex(list.filter((t) => !t.market?.at || at - t.market.at > 2 * 60000));
      for (const t of list) {
        await refreshLaunch(t);
        if (!t.holdersAt || at - t.holdersAt > 15 * 60000) {
          const w = gtNext - now(); // GeckoTerminal is shared with the minute refresh and the charts: wait a moment
          if (w > 0 && w < 8000) await new Promise((r) => setTimeout(r, w));
          await refreshHolders(t);
        }
      }
      save();
    } catch (e) {
      console.warn('[Flock] market on demand', e);
    } finally {
      wantBusy = false;
      if (wantMkt.size) setTimeout(fillWanted, 3000);
    }
  }
  // a token Flock no longer keeps (its posts are older than a week): the ticker alone
  const stub = (ticker, major) => ({ key: `$${ticker}`, ticker, name: '', major: !!major, stub: true, talk: { perHour: null }, market: null, score: 0, stage: 'quiet', why: [], risks: [], parts: {}, talkers: [], spark: [] });

  async function shills(list) {
    await load();
    if (!S.byAuthor || S.byAuthorV !== 3) indexAuthors();
    const at = now();
    const map = handleMap();
    const out = {};
    for (const h of (Array.isArray(list) ? list : []).slice(0, 80)) {
      const k = String(h).toLowerCase();
      const id = map.get(k);
      // the last token the account talked about: a small one first, a major ($BTC…) only when there's nothing else
      const all = [];
      for (const [key, ticker, t, major, n] of (id && S.byAuthor?.[id]) || []) {
        // a token whose posts were dropped (older than a week) comes back as a reference, to show its market
        const tok = S.tokens[key] || (ticker ? findByTicker(ticker) : null) || (ticker && all.length < 1 ? ensure(`$${ticker}`, { ticker, major: !!major, ref: at }) : null) || (ticker ? { stub: stub(ticker, major), major: !!major, key: `$${ticker}`, ticker } : null);
        if (!tok) continue;
        const same = all.find((x) => x.tok === tok || (x.tok.ticker && x.tok.ticker === tok.ticker));
        if (same) {
          same.n += n || 1;
          continue;
        }
        all.push({ tok, t, n: n || 1 });
      }
      const toks = [...all.filter((x) => !x.tok.major), ...all.filter((x) => x.tok.major)];
      if (!toks.length) {
        out[k] = null;
        wantLookup(k);
        continue;
      }
      const lead = toks[0].tok;
      if (!lead.stub) {
        lead.ref = at;
        if (!lead.market?.at || at - lead.market.at > 2 * 60000 || (lead.address && !lead.holdersAt)) wantMkt.add(lead.key);
      }
      const first = lead.stub ? { ...lead.stub } : summary(lead, at);
      first.talkers = [];
      // the token this account posted about most (small tokens first), when it isn't the last one
      const small = toks.filter((x) => !x.tok.major);
      const pool = small.length ? small : toks;
      const best = pool.reduce((m, x) => (x.n > m.n ? x : m), pool[0]);
      let top = null;
      if (best !== toks[0] && best.n >= 2 && best.n > toks[0].n) {
        const bt = best.tok;
        if (!bt.stub) {
          bt.ref = at;
          if (!bt.market?.at || at - bt.market.at > 2 * 60000 || (bt.address && !bt.holdersAt)) wantMkt.add(bt.key);
        }
        top = { ...(bt.stub ? { ...bt.stub } : summary(bt, at)), talkers: [], at: best.t, n: best.n };
      }
      out[k] = {
        handle: S.authors[id].handle,
        last: { ...first, at: toks[0].t, n: toks[0].n },
        top,
        more: toks.slice(1, 4).map(({ tok, t, n }) => ({ key: tok.key, ticker: tok.ticker || tok.market?.symbol || '', at: t, n })),
      };
    }
    if (wantMkt.size) setTimeout(fillWanted, 0);
    return out;
  }
  async function detail(key) {
    await load();
    const tok = S.tokens[key];
    if (!tok) return null;
    const s = summary(tok);
    s.posts = tok.mentions.slice(-40).reverse().map((m) => ({ id: m.id, t: m.t, text: m.text, likes: m.likes, reply: m.reply, author: S.authors[m.a] ? { handle: S.authors[m.a].handle, name: S.authors[m.a].name, avatar: S.authors[m.a].avatar, followers: S.authors[m.a].followers } : null }));
    return s;
  }

  // Every minute: tickers to resolve, market data for what's on top, holders for the very top.
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await load();
      const at = now();
      await refreshTrending();
      const alive = Object.values(S.tokens).filter((t) => t.mentions.some((m) => at - m.t < DAY) || (t.cand && at - t.cand.at < DAY) || (t.rate && at - t.rate.at < DAY));
      const ranked = alive.map((t) => ({ t, s: Math.max(scored(t, at).score, talkGuess(t, at)) })).sort((a, b) => b.s - a.s);
      await refreshMajors(alive.filter((t) => t.major || (t.cgId && !t.address)));
      for (const { t } of ranked.filter(({ t }) => t.key.startsWith('$') && !t.major && (!t.triedAt || at - t.triedAt > 30 * 60000) && (new Set(t.mentions.map((m) => m.a)).size >= 2 || t.cand)).slice(0, 8)) await resolveTicker(t);
      const top = ranked.map(({ t }) => S.tokens[t.key] || S.tokens[`ca:${t.address}`]).filter((t) => t && t.address);
      await refreshDex(top.filter((t) => !t.market?.at || at - t.market.at > 2 * 60000).slice(0, 60));
      for (const t of top.slice(0, 20)) await refreshLaunch(t);
      for (const t of top.slice(0, 12)) if (!t.holdersAt || at - t.holdersAt > 15 * 60000) await refreshHolders(t);
      save();
    } finally {
      busy = false;
    }
  }
  // ---------- live chart: candles from GeckoTerminal (DEX tokens), prices from CoinGecko (majors)
  const RANGES = {
    '1h': { tf: 'minute', agg: 1, limit: 60, span: HOUR },
    '6h': { tf: 'minute', agg: 5, limit: 72, span: 6 * HOUR },
    '24h': { tf: 'minute', agg: 15, limit: 96, span: DAY },
    '7d': { tf: 'hour', agg: 1, limit: 168, span: 7 * DAY },
  };
  const chartCache = new Map();
  let chartNext = 0;
  async function chart(key, range = '6h') {
    await load();
    const tok = S.tokens[key];
    if (!tok) return { none: true };
    const R = RANGES[range] || RANGES['6h'];
    const ck = `${key}|${range}`;
    const hit = chartCache.get(ck);
    if (hit && now() - hit.at < 20000) return hit.data;
    const stale = () => (hit ? hit.data : { busy: true });
    const cg = tok.cgId || (tok.major ? F.MAJOR_IDS[tok.ticker] : '');
    const pool = tok.market?.pair;
    const net = GT_NET[tok.chain || tok.market?.chain];
    let data = null;
    if (pool && net) {
      // GeckoTerminal allows about 30 calls a minute for everyone: a chart waits its turn
      const wait = Math.max(gtNext, chartNext) - now();
      if (wait > 6000) return stale();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      chartNext = now() + 2000;
      gtNext = Math.max(gtNext, now() + 1500);
      const r = await getJSON(`${GT}/networks/${net}/pools/${pool}/ohlcv/${R.tf}?aggregate=${R.agg}&limit=${R.limit}&currency=usd&token=base`);
      if (r.rate) {
        gtNext = now() + 30000;
        return stale();
      }
      const list = r.json?.data?.attributes?.ohlcv_list;
      if (Array.isArray(list) && list.length) data = { kind: 'candles', source: 'GeckoTerminal', points: list.map((x) => [x[0] * 1000, +x[1], +x[2], +x[3], +x[4], +x[5]]).sort((a, b) => a[0] - b[0]) };
    } else if (cg) {
      const r = await getJSON(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(cg)}/market_chart?vs_currency=usd&days=${range === '7d' ? 7 : 1}`);
      if (r.rate) return stale();
      const from = now() - R.span;
      const prices = (r.json?.prices || []).filter(([t]) => t >= from);
      if (prices.length) data = { kind: 'line', source: 'CoinGecko', points: prices.map(([t, p]) => [t, p, p, p, p, 0]) };
    }
    if (!data) return hit ? hit.data : { none: true };
    data.range = range;
    data.at = now();
    chartCache.set(ck, { at: now(), data });
    if (chartCache.size > 80) chartCache.delete(chartCache.keys().next().value);
    return data;
  }

  // ---------- alerts: a token becomes a cult, X suddenly talks about it, it enters X's top, it trends on X
  // Each kind fires once per token per cooldown. The first check after install only takes note (no flood).
  const ALERT_RANK = { cult: 0, surge: 1, xtrend: 2, top: 3 };
  async function alerts() {
    await load();
    const at = now();
    const r = await radar({ limit: 400 });
    S.alerted = S.alerted || {};
    const first = !S.alertSeeded;
    const out = [];
    const memes = r.tokens.filter((t) => !t.major && t.marketStage !== 'large');
    // a campaign of copy-paste and bots is loud too: "talked about" alerts only count organic talk
    const real = (t) => (t.parts?.organic ?? 100) >= 50;
    const top = memes.filter((t) => real(t) && t.talk.perHour != null && t.talk.perHour >= 20).sort((a, b) => b.talk.perHour - a.talk.perHour).slice(0, 3).map((t) => t.key);
    for (const t of memes) {
      const A = S.alerted[t.key] || (S.alerted[t.key] = {});
      const mine = [];
      const fire = (kind, cool, why) => {
        if (A[kind] && at - A[kind] < cool) return;
        A[kind] = at;
        if (!first) mine.push({ id: `${t.key}|${kind}|${at}`, kind, why, at, token: { ...t, talkers: [], spark: [] } });
      };
      const tk = t.talk;
      if (t.score >= 70) fire('cult', 12 * HOUR, t.why[0] || `cult score ${t.score}`);
      if (!real(t)) {
        // no surge or top alert for a bought campaign
      } else if (tk.perHour != null && tk.perHour >= 30 && tk.trend != null && tk.trend >= 2) fire('surge', 3 * HOUR, `posts on X ×${tk.trend >= 10 ? Math.round(tk.trend) : tk.trend.toFixed(1)} since the last measure`);
      else if (top.includes(t.key)) fire('top', 6 * HOUR, `#${top.indexOf(t.key) + 1} of the small tokens X talks about right now`);
      if (t.xtrend && at - t.xtrend.at < 30 * 60000) fire('xtrend', 12 * HOUR, `trending on X${t.xtrend.posts ? ` · ${F.fmtNum(t.xtrend.posts)} posts` : ''}${t.xtrend.domain ? ` · ${t.xtrend.domain}` : ''}`);
      // one notification per token: the strongest reason leads, the others are added to it
      if (mine.length) {
        mine.sort((a, b) => ALERT_RANK[a.kind] - ALERT_RANK[b.kind]);
        const a = mine[0];
        if (mine.length > 1) a.why = [a.why, ...mine.slice(1).map((x) => x.why)].join(' · ');
        out.push(a);
      }
    }
    S.alertSeeded = 1;
    for (const [k, A] of Object.entries(S.alerted)) if (Object.values(A).every((x) => at - x > 2 * DAY)) delete S.alerted[k];
    save();
    return out.sort((a, b) => ALERT_RANK[a.kind] - ALERT_RANK[b.kind]).slice(0, 4);
  }

  async function clear() {
    S = { tokens: {}, links: {}, authors: {}, seen: [], byAuthor: {}, byAuthorV: 3, fix13: 1, v: 1 };
    seenSet = new Set();
    await chrome.storage.local.set({ [STORE_KEY]: S });
  }
  async function stats() {
    await load();
    const r = await radar();
    return { posts: seenSet.size, tokens: r.total, measured: r.measured, top: r.tokens.slice(0, 5), forming: r.tokens.filter((t) => t.score >= 70).length };
  }

  root.FlockCore = { load, ingest, radar, detail, tick, clear, stats, measure, nextQuery, trends, shills, lookedUp, chart, alerts, _state: () => S, _fromPairs: fromPairs };
})(typeof self !== 'undefined' ? self : globalThis);
