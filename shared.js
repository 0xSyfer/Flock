/* Flock — shared core: token extraction from posts, account quality, the cult score, formatting,
   the mascot and icons. Pure functions (no DOM, no network): used by the background worker,
   the X page and the tests. No side effects besides `self.Flock`. */
(function (root) {
  'use strict';

  const VERSION = '1.7.0';
  const DAY = 86400000;
  const HOUR = 3600000;

  // Stocks, indices, fiat and stablecoins: never a token to watch.
  const NOT_TOKENS = new Set('USD EUR GBP JPY CAD AUD CHF CNY SPX NDX QQQ SPY DXY VIX GOLD SILVER OIL TSLA NVDA AAPL MSFT AMZN GOOGL GOOG META COIN MSTR HOOD PLTR AMD NFLX INTC BABA USDT USDC USDE DAI FDUSD TUSD PYUSD USDS BUSD'.split(' '));
  // Established coins: on the radar as majors, priced by CoinGecko (no contract to resolve).
  const MAJOR_IDS = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', TRX: 'tron', TON: 'the-open-network', AVAX: 'avalanche-2', DOT: 'polkadot', LINK: 'chainlink', SHIB: 'shiba-inu', LTC: 'litecoin', BCH: 'bitcoin-cash', UNI: 'uniswap', ATOM: 'cosmos', XLM: 'stellar', XMR: 'monero', ETC: 'ethereum-classic', FIL: 'filecoin', APT: 'aptos', ARB: 'arbitrum', OP: 'optimism', NEAR: 'near', ICP: 'internet-computer', HBAR: 'hedera-hashgraph', AAVE: 'aave', INJ: 'injective-protocol', SUI: 'sui', SEI: 'sei-network', TIA: 'celestia', RENDER: 'render-token', JUP: 'jupiter-exchange-solana', WLD: 'worldcoin-wld', TAO: 'bittensor', ENA: 'ethena', ONDO: 'ondo-finance', KAS: 'kaspa', HYPE: 'hyperliquid', POL: 'polygon-ecosystem-token', CRO: 'crypto-com-chain', LDO: 'lido-dao', MKR: 'maker', STX: 'blockstack', ALGO: 'algorand', VET: 'vechain', XTZ: 'tezos', EOS: 'eos', PEPE: 'pepe' };
  const MAJORS = new Set(Object.keys(MAJOR_IDS));

  // ---------- reading tokens out of a post
  const B58 = '1-9A-HJ-NP-Za-km-z';
  const RE_SOL = new RegExp(`(?<![${B58}])[${B58}]{32,44}(?![${B58}])`, 'g');
  const RE_EVM = /(?<![0-9a-fA-Fx])0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g;
  const RE_CASH = /(?:^|[^\w$])\$([A-Za-z][A-Za-z0-9]{1,11})(?![A-Za-z0-9_])/g;
  // links that point at a token (or a pair: DexScreener, DEXTools, Photon and Axiom link pairs)
  const LINKS = [
    [/pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/i, 'solana', 'token'],
    [/dexscreener\.com\/([a-z0-9-]+)\/([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})/i, null, 'any'],
    [/birdeye\.so\/token\/([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})/i, null, 'token'],
    [/gmgn\.ai\/(sol|eth|base|bsc)\/token\/(?:\w+_)?([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})/i, null, 'token'],
    [/dextools\.io\/app\/[a-z]{2}\/([a-z0-9-]+)\/pair-explorer\/([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})/i, null, 'pair'],
    [/(?:photon-sol\.tinyastro\.io\/\w+\/lp|axiom\.trade\/meme)\/([1-9A-HJ-NP-Za-km-z]{32,44})/i, 'solana', 'pair'],
  ];
  const GMGN_CHAIN = { sol: 'solana', eth: 'ethereum', base: 'base', bsc: 'bsc' };
  const looksB58 = (s) => /\d/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s);

  /** A post → { cashtags: ['WIF'], addresses: [{ address, chain, kind }] } */
  function tokensIn(text, urls = []) {
    const t = String(text || '');
    const cashtags = new Set();
    for (const m of t.matchAll(RE_CASH)) {
      const s = m[1].toUpperCase();
      if (!NOT_TOKENS.has(s)) cashtags.add(s);
    }
    const addrs = new Map();
    const add = (address, chain, kind) => {
      const k = address.startsWith('0x') ? address.toLowerCase() : address;
      if (!addrs.has(k)) addrs.set(k, { address: k, chain: chain || (k.startsWith('0x') ? null : 'solana'), kind });
    };
    for (const u of urls) {
      for (const [re, chain, kind] of LINKS) {
        const m = String(u).match(re);
        if (!m) continue;
        if (m.length === 3) add(m[2], chain || GMGN_CHAIN[m[1]] || m[1].toLowerCase(), kind);
        else add(m[1], chain, kind);
      }
    }
    for (const m of t.matchAll(RE_EVM)) add(m[0], null, 'token');
    for (const m of t.matchAll(RE_SOL)) if (looksB58(m[0])) add(m[0], 'solana', 'token');
    return { cashtags: [...cashtags], addresses: [...addrs.values()] };
  }

  // ---------- who is talking
  const AUTO_HANDLE = /^[A-Za-z]{2,15}_?\d{6,}$/;
  /** 0..1: how much one account's voice counts. Bots and fresh throwaways count for little. */
  function quality(a, now = Date.now()) {
    const f = a.followers || 0;
    let q = Math.min(1, Math.max(0.05, (Math.log10(f + 1) - 1) / 3)); // 10 followers ≈ 0, 10K ≈ 1
    const age = a.created ? (now - a.created) / DAY : 365;
    if (age < 30) q *= 0.3;
    else if (age < 90) q *= 0.7;
    if (a.defaultAvatar) q *= 0.6;
    if (AUTO_HANDLE.test(a.handle || '')) q *= 0.7;
    if ((a.following || 0) > 20 * Math.max(1, f) && f < 200) q *= 0.5;
    return q;
  }
  const isBotLike = (a, now) => quality(a, now) < 0.12;

  // Words of a community that sees itself as one: identity (strong), belonging (medium), plain hype (weak).
  const LEX = {
    identity: /\b(cult|cultist|army|soldiers?|church|religion|pray(?:ing)?|prophet|prophecy|chosen|believers?|movement|tribe|disciples?|faith|cto|community takeover)\b/i,
    belonging: /\b(we|us|our|fam|family|frens?|community|holders?|hodl(?:ing|ers)?|conviction|never sell(?:ing)?|not selling|diamond hands?|ride or die|join (?:us|the)|raid(?:ing)?)\b|💎🙌|🤝/i,
    hype: /\b(lfg|wagmi|moon(?:ing)?|send(?:ing)? it|gem|100x|1000x|next \w+|early|bullish|pump(?:ing)?)\b|🚀/i,
  };
  const norm = (s) => String(s || '').toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[@$#]\w+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  /** What one mention says: words used, a fingerprint of its text (copy-paste) and its 3-word phrases (slogans). */
  function readMention(text) {
    const n = norm(text);
    const words = n.split(' ').filter((w) => w.length > 1);
    const grams = new Set();
    for (let i = 0; i + 2 < words.length; i++) {
      const g = words.slice(i, i + 3);
      if (g.filter((w) => w.length > 3).length >= 2) grams.add(g.join(' '));
    }
    return {
      identity: LEX.identity.test(text),
      belonging: LEX.belonging.test(text),
      hype: LEX.hype.test(text),
      // a fingerprint only for real sentences: a short slogan repeated is a community, a long ad repeated is a campaign
      print: words.length >= 8 ? hash(words.join(' ')) : '',
      grams: [...grams].slice(0, 12),
    };
  }

  // ---------- the cult score
  const log2 = (x) => Math.log2(Math.max(1, x));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /**
   * token = { ticker, name, mentions: [{ t, a, id, identity, belonging, hype, print, grams, reply, likes }], authors: { id: { handle, name, bio, followers, ... } } }
   * → { score, stage, parts, why, risks, counts }
   */
  function cultScore(token, now = Date.now()) {
    const ms = (token.mentions || []).filter((m) => now - m.t < 7 * DAY);
    const A = token.authors || {};
    const qOf = new Map();
    const q = (id) => {
      if (!qOf.has(id)) qOf.set(id, A[id] ? quality(A[id], now) : 0.1);
      return qOf.get(id);
    };
    const inWin = (from, to) => ms.filter((m) => now - m.t >= from && now - m.t < to);
    const weighed = (list) => {
      const seen = new Map();
      for (const m of list) seen.set(m.a, Math.max(seen.get(m.a) || 0, q(m.a)));
      return [...seen.values()].reduce((s, v) => s + v, 0);
    };
    const why = [];
    const day = inWin(0, DAY);
    const authors24 = new Set(day.map((m) => m.a));

    // momentum: the last hour against the hours before it. Posts Flock pulled from its own "$TICKER" searches
    // all look recent (it asked for the latest), so they don't count here: the measured pace says it better.
    const organic = (list) => list.filter((m) => !m.s);
    const h1 = weighed(organic(inWin(0, HOUR)));
    const firstSeen = ms.length ? Math.min(...ms.map((m) => m.t)) : now;
    const span = clamp((now - firstSeen) / HOUR - 1, 1, 6);
    const before = weighed(organic(inWin(HOUR, HOUR * (1 + span)))) / span;
    const accel = (h1 + 0.3) / (before + 0.3);
    let M = clamp(9 * Math.log2(Math.max(accel, 0.5)) + 6 * log2(1 + h1 * 2), 0, 25);
    if (accel >= 2 && h1 >= 1) why.push(`mentions up ×${accel >= 10 ? Math.round(accel) : accel.toFixed(1)} in the last hour`);
    // the pace measured on X now against earlier: the strongest momentum signal when Flock has it
    const pace = token.pace;
    if (pace && pace.prev != null) {
      const trend = (pace.now + 1) / (pace.prev + 1);
      M = Math.max(M, clamp(9 * Math.log2(Math.max(trend, 0.5)) + 4 * log2(1 + pace.now / 30), 0, 25));
      if (trend >= 1.5 && pace.now >= 5) why.push(`posts on X up ×${trend >= 10 ? Math.round(trend) : trend.toFixed(1)} since the last measure (${pace.now}/h)`);
    }

    // breadth: distinct voices over a day, weighed by how real they look
    const W = weighed(day);
    const B = 20 * (1 - Math.exp(-W / 20));
    if (authors24.size >= 5) why.push(`${authors24.size} accounts in 24h`);

    // identity: names and bios that carry the ticker, community words, slogans shared by many voices
    const tick = token.ticker ? token.ticker.toUpperCase() : '';
    const name = token.name && token.name.length >= 3 ? token.name.toLowerCase() : '';
    const adopters = [...authors24].filter((id) => {
      const a = A[id];
      if (!a) return false;
      const self = `${a.name || ''} ${a.bio || ''}`;
      return (tick && new RegExp(`\\$${tick}(?![A-Za-z0-9])`, 'i').test(self)) || (name && self.toLowerCase().includes(name));
    });
    const share = (k) => (day.length ? day.filter((m) => m[k]).length / day.length : 0);
    const cultWords = share('identity') + share('belonging') * 0.5;
    const gramAuthors = new Map();
    for (const m of day) for (const g of m.grams || []) {
      if (!gramAuthors.has(g)) gramAuthors.set(g, new Set());
      gramAuthors.get(g).add(m.a);
    }
    // a slogan: the same phrase in different words around it (exact copies are counted as copy-paste below)
    let slogan = '';
    let sloganN = 0;
    for (const [g, set] of gramAuthors) if (set.size > sloganN) { sloganN = set.size; slogan = g; }
    if (sloganN < 4) sloganN = 0;
    const I = clamp(7 * log2(1 + adopters.length) + 14 * Math.min(1, cultWords) + 3 * log2(1 + sloganN / 2), 0, 25);
    if (adopters.length >= 2) why.push(`${adopters.length} accounts put ${tick ? `$${tick}` : 'it'} in their name or bio`);
    if (sloganN) why.push(`“${slogan}” repeated by ${sloganN} accounts`);
    if (share('identity') >= 0.15) why.push(`${Math.round(share('identity') * 100)}% of posts talk like a cult (army, church, believers, CTO…)`);

    // influence: big accounts talking about it
    const big = (min) => [...authors24].filter((id) => (A[id]?.followers || 0) >= min).length;
    const k10 = big(10000);
    const k100 = big(100000);
    const K = clamp(5 * log2(1 + k10) + 5 * log2(1 + k100), 0, 15);
    if (k10) why.push(`${k10} account${k10 > 1 ? 's' : ''} with 10K+ followers${k100 ? `, ${k100} with 100K+` : ''}`);

    // raids: the community replying together under other people's posts
    const raiders = new Set(day.filter((m) => m.reply).map((m) => m.a)).size;
    const R = clamp(3.5 * log2(1 + raiders / 2), 0, 10);
    if (raiders >= 5) why.push(`${raiders} accounts raiding in replies`);

    // organic or bought: copy-paste, bots, the same few accounts posting again and again
    const printAuthors = new Map();
    for (const m of day) if (m.print) {
      if (!printAuthors.has(m.print)) printAuthors.set(m.print, new Set());
      printAuthors.get(m.print).add(m.a);
    }
    // the same long text from 3+ accounts: paid copy-paste, fully counted when those accounts look weak
    let copied = 0;
    const copyWeight = new Map();
    for (const [p, set] of printAuthors) {
      if (set.size < 3) continue;
      const avgQ = [...set].reduce((s2, id) => s2 + q(id), 0) / set.size;
      copyWeight.set(p, avgQ < 0.3 ? 1 : 0.35);
    }
    for (const m of day) if (m.print && copyWeight.has(m.print)) copied += copyWeight.get(m.print);
    const dupShare = day.length ? copied / day.length : 0;
    const botShare = day.length ? day.filter((m) => isBotLike(A[m.a] || {}, now)).length / day.length : 0;
    const per = new Map();
    for (const m of day) per.set(m.a, (per.get(m.a) || 0) + 1);
    const top3 = [...per.values()].sort((a, b) => b - a).slice(0, 3).reduce((s, v) => s + v, 0);
    const conc = day.length >= 10 ? top3 / day.length : 0;
    const Q = clamp((1 - 0.7 * dupShare) * (1 - 0.6 * botShare) * (conc > 0.5 ? 1.5 - conc : 1), 0.25, 1);
    const risks = [];
    if (dupShare >= 0.25) risks.push(`${Math.round(dupShare * 100)}% copy-pasted posts: looks paid`);
    if (botShare >= 0.3) risks.push(`${Math.round(botShare * 100)}% of posts from bot-like accounts`);
    if (conc > 0.5) risks.push(`3 accounts make ${Math.round(conc * 100)}% of the noise`);

    let score = Math.round(((M + B + I + K + R) / 95) * 100 * Q);
    if (authors24.size < 3) score = Math.min(score, 20);
    const stage = score >= 70 ? 'cult' : score >= 50 ? 'rising' : score >= 30 ? 'stirring' : 'quiet';
    return {
      score, stage, why, risks,
      parts: { momentum: Math.round(M), breadth: Math.round(B), identity: Math.round(I), influence: Math.round(K), raids: Math.round(R), organic: Math.round(Q * 100) },
      counts: { mentions24: day.length, mentions1h: inWin(0, HOUR).length, authors24: authors24.size, adopters: adopters.length, kols: k10 },
    };
  }

  // Market facts that should make you careful (from DexScreener and GeckoTerminal).
  function marketRisks(mk, now = Date.now()) {
    const r = [];
    if (!mk) return r;
    if (mk.liquidity != null && mk.liquidity < 10000) r.push(`only ${fmtUSD(mk.liquidity)} of liquidity`);
    if (mk.top10 != null && mk.top10 > 50) r.push(`top 10 wallets hold ${Math.round(mk.top10)}%`);
    if (mk.devHolding != null && mk.devHolding > 10) r.push(`dev holds ${Math.round(mk.devHolding)}%`);
    if (mk.mintAuthority) r.push('mint authority not renounced');
    if (mk.freezeAuthority) r.push('freeze authority on');
    if (mk.honeypot) r.push('flagged as a honeypot');
    if (mk.launchedAt && now - mk.launchedAt < HOUR) r.push('launched less than an hour ago');
    return r;
  }
  // Where it stands on the market: early, young, established.
  function marketStage(mk, now = Date.now()) {
    if (!mk || mk.mcap == null) return '';
    const age = mk.launchedAt ? (now - mk.launchedAt) / DAY : null;
    if (mk.mcap >= 1e9) return 'large';
    if (mk.mcap < 1e6 || (age != null && age < 2)) return 'early';
    if (mk.mcap < 3e7) return 'young';
    return 'established';
  }
  const STAGES = {
    cult: { label: 'Cult forming', short: 'Cult' },
    rising: { label: 'Rising', short: 'Rising' },
    stirring: { label: 'Stirring', short: 'Stirring' },
    quiet: { label: 'Quiet', short: 'Quiet' },
  };

  // ---------- formatting
  function fmtUSD(n) {
    if (n == null || !Number.isFinite(n)) return '–';
    const a = Math.abs(n);
    if (a >= 1e12) return `$${(n / 1e12).toFixed(a >= 1e13 ? 0 : 1).replace('.0', '')}T`;
    if (a >= 1e9) return `$${(n / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace('.0', '')}B`;
    if (a >= 1e6) return `$${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.0', '')}M`;
    if (a >= 1e3) return `$${(n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.0', '')}K`;
    return `$${Math.round(n)}`;
  }
  function fmtNum(n) {
    if (n == null || !Number.isFinite(n)) return '–';
    const a = Math.abs(n);
    if (a >= 1e6) return `${(n / 1e6).toFixed(1).replace('.0', '')}M`;
    if (a >= 1e4) return `${Math.round(n / 1e3)}K`;
    if (a >= 1e3) return `${(n / 1e3).toFixed(1).replace('.0', '')}K`;
    return String(Math.round(n));
  }
  function fmtAge(ms, now = Date.now()) {
    if (!ms) return '–';
    const m = Math.max(0, (now - ms) / 60000);
    if (m < 60) return `${Math.round(m)}m`;
    if (m < 1440) return `${Math.round(m / 60)}h`;
    if (m < 60 * 24 * 60) return `${Math.round(m / 1440)}d`;
    return `${Math.round(m / 1440 / 30)}mo`;
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- Flock the bird (golden, round, the family's face)
  let uid = 0;
  function mascot(mood = 'idle', cls = '') {
    const id = `fk${(++uid).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    return `<svg class="flock-bird mood-${mood} ${cls}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
<linearGradient id="${id}b" x1=".25" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#FFE27A"/><stop offset=".55" stop-color="#FFC233"/><stop offset="1" stop-color="#F29A12"/></linearGradient>
<linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB21A"/><stop offset="1" stop-color="#E07F0A"/></linearGradient>
<radialGradient id="${id}g" cx="50%" cy="58%" r="50%"><stop offset="0" stop-color="#FFC233" stop-opacity=".3"/><stop offset="1" stop-color="#FFC233" stop-opacity="0"/></radialGradient>
</defs>
<ellipse class="fb-glow" cx="60" cy="66" rx="50" ry="44" fill="url(#${id}g)"/>
<g class="fb-bob">
<path class="fb-tuft" d="M58 22c-2-8 2-13 8-14-3 4-2 8 0 11 2-5 7-7 11-6-5 3-7 7-7 11z" fill="#F29A12"/>
<path d="M60 22c22 0 38 17 38 40 0 22-17 36-38 36S22 84 22 62c0-23 16-40 38-40z" fill="url(#${id}b)"/>
<path class="fb-wing fb-wl" d="M27 62c-9 2-14 10-12 19 8-1 15-6 18-13z" fill="url(#${id}w)"/>
<path class="fb-wing fb-wr" d="M93 62c9 2 14 10 12 19-8-1-15-6-18-13z" fill="url(#${id}w)"/>
<ellipse cx="48" cy="40" rx="12" ry="6" fill="#fff" opacity=".35" transform="rotate(-18 48 40)"/>
<path d="M60 70c11 0 19 6 19 14S71 97 60 97s-19-5-19-13 8-14 19-14z" fill="#FFF3C4" opacity=".75"/>
<g class="fb-eyes"><circle cx="47" cy="56" r="5.2" fill="#2A1A05"/><circle cx="73" cy="56" r="5.2" fill="#2A1A05"/><circle cx="48.8" cy="54.2" r="1.9" fill="#fff"/><circle cx="74.8" cy="54.2" r="1.9" fill="#fff"/></g>
<ellipse cx="40" cy="67" rx="4.6" ry="2.8" fill="#FF8A5B" opacity=".55"/><ellipse cx="80" cy="67" rx="4.6" ry="2.8" fill="#FF8A5B" opacity=".55"/>
<path class="fb-beak" d="M54 63h12l-6 7z" fill="#F07A0A" stroke="#C45E05" stroke-width="1.2" stroke-linejoin="round"/>
</g>
</svg>`;
  }
  const MASCOT_CSS = `
.flock-bird{display:block;overflow:visible}
.flock-bird .fb-bob{transform-origin:60px 96px;animation:fb-bob 3.2s ease-in-out infinite}
.flock-bird .fb-wl{transform-origin:30px 64px}
.flock-bird .fb-wr{transform-origin:90px 64px}
.flock-bird .fb-eyes{transform-origin:60px 56px;animation:fb-blink 4.6s infinite}
.flock-bird.mood-working .fb-wl{animation:fb-flap-l .35s ease-in-out infinite alternate}
.flock-bird.mood-working .fb-wr{animation:fb-flap-r .35s ease-in-out infinite alternate}
.flock-bird.mood-excited .fb-bob{animation:fb-hop .7s ease-in-out infinite}
.flock-bird.mood-excited .fb-wl{animation:fb-flap-l .25s ease-in-out infinite alternate}
.flock-bird.mood-excited .fb-wr{animation:fb-flap-r .25s ease-in-out infinite alternate}
.flock-bird.mood-sleep .fb-eyes{transform:scaleY(.12);animation:none}
@keyframes fb-bob{50%{transform:translateY(-2px)}}
@keyframes fb-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-7px)}}
@keyframes fb-blink{0%,95%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes fb-flap-l{to{transform:rotate(-24deg)}}
@keyframes fb-flap-r{to{transform:rotate(24deg)}}
@media (prefers-reduced-motion:reduce){.flock-bird *{animation:none!important}}`;

  const ICONS = {
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flame: '<path d="M12 3c1.3 3.4-.5 5.3-2.1 7.1C8.4 11.9 7 13.6 7 16a5 5 0 0 0 10 0c0-1.9-.8-3.3-1.8-4.5.1 1.5-.5 2.8-1.5 3.3.4-3.6-1-7.3-1.7-11.8Z"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
  };
  function icon(name, size = 18, filled = false) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${filled ? 'currentColor' : 'none'}" stroke="${filled ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  root.Flock = {
    VERSION, DAY, HOUR, MAJORS, MAJOR_IDS, NOT_TOKENS, tokensIn, quality, isBotLike, readMention, cultScore, marketRisks, marketStage, STAGES,
    fmtUSD, fmtNum, fmtAge, esc, mascot, MASCOT_CSS, icon, AUTO_HANDLE,
  };
})(typeof self !== 'undefined' ? self : globalThis);
