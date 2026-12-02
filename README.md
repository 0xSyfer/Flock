# Flock: crypto cult radar for X

Flock the golden bird keeps a live leaderboard of the crypto tickers X talks about right now: memecoins and majors alike, not just the ones in your feed.

For each ticker it shows:
- how many posts an hour X makes about it;
- how many people are talking;
- its market cap, holders and launch time;
- a cult score with the proof behind it: is a community forming around it?

When a token emerges (a cult forming, talk surging, X's top small tokens, an X trend), Flock tells you right on X, next to its button.

A flock is a crowd that starts moving as one.

It's a signal tool, not advice. Most new tokens go to zero.

## Get it

- **Chrome Web Store** (coming soon): a free plan, and [Flock Pro](https://syfer.fun/flock/#pricing) for no daily limits. More on [syfer.fun/flock](https://syfer.fun/flock/).
- **From this repository**: load the folder unpacked, as below. An unpacked build has every Pro feature: it's there for developers and for your own use.

## Install (1 minute)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick this `Flock` folder.
4. Pin the bird in the toolbar, then reload your X tab.

## Live: how Flock knows what X talks about

**One X tab is enough.** While it's open, Flock searches X by itself in a hidden frame, one search every 35 seconds (Calm 60 s, Normal 35 s, Fast 22 s in the popup). X allows about 50 searches every 15 minutes. If X asks Flock to slow down, it waits the time X gives.

**What it reads on X:**
- **X's own trends.** First, then every 10 minutes, Flock reads X's Trending list (Explore › Trending), plus the "What's happening" sidebar of your page. A `$TICKER` trend, or a coin's name filed under Cryptocurrency ("Bitcoin", "PEPE"), joins the radar with X's post count and an **X trend** chip. Everyday words (Cosmos, Pepe the footballer…) count only when X files them under crypto.
- **Measuring.** It searches `$TICKER` in X's latest posts. The newest page shows the real pace: 20 posts over 6 minutes ≈ 200 posts an hour. That's X's whole volume for that ticker, not just what Flock happened to see. The hotter a ticker, the more often it's measured again: every 6 minutes above 200 an hour, every 12 above 40, every 25 above 8, otherwise every hour.
- **Looking up accounts.** While accounts on screen have no pill yet, 2 searches out of 3 look up 10 of them: `(from:a OR from:b …) filter:cashtags`, their newest posts with a `$TICKER`.
- **Discovering.** Every third search is a broad one (every sixth while accounts wait for a lookup) that brings back many tickers at once (`pump.fun OR dexscreener OR gmgn`, `"CA:"`, `memecoin OR "just launched" OR CTO`, `$SOL OR $ETH OR $BTC`…).

**How a search runs.** Flock replays X's own search request with the new query: fast, no page load. If X refuses that, Flock loads X's search page in the frame instead, so X runs the search itself, and it remembers the refusal for 30 minutes.

**Where candidates come from, besides X:**
- markets' trending lists, every 5 minutes: GeckoTerminal's trending pools, DexScreener's most boosted tokens, CoinGecko's trending coins;
- the posts in your own feed.

These candidates show on the radar right away with their market data, marked **not measured yet**, until Flock measures their chatter on X.

**Is it working?** A line under the radar's summary, also shown in the popup, says how many searches brought posts back. When none do, it says why in plain words:
- X didn't open in Flock's frame;
- X opened but didn't run the search;
- X refused the search (with its status code);
- X asked Flock to slow down.

It also counts the accounts looked up and how many of them had posted a `$TICKER`. Hover the line to see what X answered. The scanning tab's console also logs every search (`[Flock] search …`) and every lookup (`[Flock] looked up @a @b: a $ticker for @a`, or `no $ticker post`).

**Only one tab scans.** With several X tabs open, the others just show the radar. If the scanning tab closes, another one takes over.

## Using Flock

- **The button.** Flock is a square button with X's size and corners (like Grok and Messages), on a frosted glass face with X's own shadow all around it, light or dark like X. It looks exactly like Aurora's button, with its own logo; the bird sits in its exact center. Until you move it, it sits right above X's buttons, or above another extension's button already there. Drag it anywhere: it stays exactly where you drop it. Nothing snaps or pulls it toward another button, and it never moves by itself to fill a gap (only when X's own buttons move). A green dot means the live scan runs. A gold badge counts the alerts you haven't seen, and a gold ring shows while cults are forming or alerts are showing. Click it to open the radar.
- **The radar** opens from the right side and says what the live scan is doing right now.
  - **Sorts:** Talked about now (posts an hour, the default), Rising fastest (pace against the previous measure), Cult score, Market cap, Newest launches.
  - **Filters:** All, Memes, Majors, Early.
  - **Each row:** the token's logo, a button to copy its contract, posts an hour on X ("~" when only estimated), how many people posted the latest posts and over how long ("20 people in the last 10 min"), accounts seen today, market cap, holders, age, an **X trend** chip when X lists it, and the cult score when it's 30+.
- **Scan X:** reads X's trends and runs a burst of broad searches right now, on top of the live scan.
- **A token's page:**
  - **On X right now:** posts an hour (with the change since the last measure), people in the last hour, accounts seen today, X's trend count, and where Flock found it;
  - score breakdown;
  - its contract, with a copy button;
  - a live price chart, the same small TradingView as the glass card (1H, 6H, 1D or 7D), refreshed every 20 seconds while the page is open;
  - market data: market cap, holders and their growth, launch date, liquidity, 24h volume, 1h price change, top-10 share, dev holding, mint authority;
  - why the token is forming, and what to be careful about;
  - who talks about it and the latest posts;
  - **Find more posts on X**, which searches its ticker and contract.
- **Next to every account's name** (in posts and on profiles): a glass pill right after the post's time ("@handle · 2h"), with the `$TICKER` of the last token that account posted about, its logo and how long ago. Small tokens come first. A big coin ($BTC, $ETH…) shows only when the account talked about nothing else. Flock also counts how many times each account posted about each token, to find its **most shilled** one.
  - Flock knows the posts it has read: your feed and its own searches.
  - An account it knows nothing about gets looked up on X: one search for up to 10 accounts on screen, `(from:a OR from:b …) filter:cashtags`, every other live search. Each account is looked up at most every 12 hours. So pills appear a little after the posts, and only for accounts that did post a `$TICKER`.
  - Even when that post is older than a week, the pill shows the token and the card gets its market data.
- **In posts.** A small 🐦 badge shows next to `$TICKERS` that are on the radar, with their posts an hour.
- **The glass card.** Hover a name pill or a ticker badge to see the following (market data a pill points to is fetched right away, radar or not):
  - on a name pill, a switch at the top: **Last** (the token the account posted about last) or **Most shilled** (the one it posted about most, with how many times). The switch only shows when those are two different tokens and the most shilled one has 2 posts or more;
  - the token's logo, name and contract (with a copy button);
  - **a small TradingView**: candles with a price axis, a time axis, volume bars, a grid and the last price tagged on the axis. Move the pointer over it: a crosshair shows the price and the time, and the line above the chart shows that candle's open, high, low, close, change and volume. Ranges: 1H (1 min candles), 6H (5 min), 1D (15 min) and 7D (1 hour), from GeckoTerminal, refreshed every 20 seconds while the card is open. Big coins get CoinGecko's price line;
  - market cap, holders, liquidity, 24h volume, launch (how long ago, with the date and time), top-10 share and dev holding; then the people posting about it and its posts an hour on X. For a big coin: market cap, volume, price and its 1h and 24h change;
  - who posted about it, how many times and when, and the account's other tokens;
  - what to be careful about.

  On a short window, the card opens beside the pill and scrolls if it still doesn't fit.

  Click the pill or the badge to open the token in Flock.
- **Alerts.** When a token emerges, a glass notification slides out of Flock's button (beside it, wherever you put it), written out so you don't have to open anything. It shows the logo, the ticker, why it fired, posts an hour and people on X, market cap, holders, launch, the contract with a copy button, and **Open**. It stays 20 seconds (longer while you hover it), up to 3 at a time. The others wait their turn, and alerts that arrive while the tab is hidden wait until you come back.
  - **Cult forming:** the cult score reaches 70.
  - **Talk is surging:** at least 30 posts an hour on X, and at least twice the previous measure.
  - **Talked about right now:** one of the 3 small tokens X talks about most (20+ posts an hour).
  - **Trending on X:** X lists it in its trends.

  Each kind fires once per token (cult and X trend every 12 h, surge every 3 h, top every 6 h). One token gives one notification: the strongest reason leads and the others are added to it. Bought campaigns (mostly copy-paste or bot-like accounts) never get a "surge" or "talked about" alert. Big coins don't alert. The first check after installing only takes note of what's already there, so you aren't flooded. The toolbar icon counts the alerts you haven't seen.
- **The popup** shows the live search's health, the 5 most talked-about tickers, the live scan switch and its pace, the alerts switch with the kinds you want, and the last alerts. You can also pause reading or forget everything there.

## The cult score (0–100)

| Part | Max | What it measures |
|---|---|---|
| Momentum | 25 | The pace measured on X against the previous measure; without one, mentions in the last hour against the hours before (posts pulled by Flock's own searches don't count here: they all look recent) |
| Breadth | 20 | Distinct accounts in 24h, bots counting for little |
| Identity | 25 | Accounts that put the ticker in their name or bio; cult and community words (army, church, believers, CTO, never selling, fam); slogans repeated by many different accounts |
| Influence | 15 | Accounts with 10K+ and 100K+ followers |
| Raids | 10 | Accounts replying together under other people's posts |

The total is then multiplied by **Organic** (from 25% to 100%), which lowers it for:
- long, identical posts from weak accounts (paid copy-paste);
- bot-like accounts;
- three accounts making most of the noise.

Short slogans repeated by real accounts count as community, not as copy-paste.

**Stages:**

| Score | Stage |
|---|---|
| 70+ | Cult forming |
| 50–69 | Rising |
| 30–49 | Stirring |
| Under 30 | Quiet |

With fewer than 3 accounts, the score stays under 20.

**Market stage:**

| Stage | When |
|---|---|
| Early | Under $1M market cap, or under 2 days old |
| Young | Under $30M |
| Established | $30M and above |
| Large | $1B and above, hidden from the radar |

Majors ($BTC, $ETH, $SOL… about 50 coins) are on the radar and priced by CoinGecko, but get no cult score: it means nothing for them. Stocks, fiat and stablecoins ($TSLA, $USD, $USDT…) are ignored.

**Careful flags:**
- copy-paste or bot-heavy chatter;
- under $10K of liquidity;
- top 10 wallets over 50%;
- dev holding over 10%;
- mint or freeze authority still on;
- honeypot;
- launched less than an hour ago.

## Where the data comes from

- **X.** Flock reads the posts X already loads (your feed, searches, threads), X's trending lists, and its own hidden search frame. It keeps only posts that mention a token: a `$TICKER`, a contract address, or a pump.fun, DexScreener, Birdeye, GMGN, DEXTools, Photon or Axiom link. It never posts, likes or follows.
- **Tickers to contracts.**
  - A post that gives a ticker and one contract ties them together.
  - A ticker nobody posted the contract of is matched with DexScreener's busiest token of that symbol, marked **best match** (several tokens can share a ticker).
- **CoinGecko** (free, no key): majors' price, market cap and volume, plus its trending coins.
- **DexScreener** (free, no key): market cap, liquidity, volume, price change, and the launch time (the oldest of all the token's pairs). Refreshed every 2 minutes for the tokens on the radar.
- **GeckoTerminal** (free, no key): holders, top-10 share, mint and freeze authority, honeypot, dev holding, and the chart's candles (from the token's main pair). It allows about 30 calls a minute, so Flock asks for the top 12 tokens one at a time, every 15 minutes, and a chart waits its turn (it shows the last one it got meanwhile).
- **CoinGecko charts:** the big coins' price over the last day.

**Logos.** X's page only shows images from X itself, so Flock's background downloads each token's logo (DexScreener, CoinGecko or GeckoTerminal), shrinks it to 64 px and hands it to the page as an embedded image. Logos are cached.

Everything stays in your browser (`chrome.storage.local`). Posts older than 7 days are dropped.

## Files

| File | Role |
|---|---|
| `manifest.json` | Chrome MV3 extension |
| `rules.json` | Lets X open inside Flock's hidden search frame (that frame only) |
| `inject.js` | Runs in X's page: reads posts (author, links) and X's trends; in the hidden frame, runs Flock's searches (replays X's request, or loads the search page) |
| `shared.js` | Token extraction, account quality, cult score, market risks, formatting, Flock the bird, icons |
| `core.js` | Background brain: mentions, ticker-to-contract links, DexScreener and GeckoTerminal, the radar, charts, alerts |
| `background.js` | Service worker: messages, refresh every minute, token logos, alerts (sent to X tabs, badge on the icon) |
| `syfer-pro.js` | Free plan and Pro: daily limits in store builds, license keys (copied from syfer-pay) |
| `content.js` | The radar on X: tab, drawer, token page, Scan X, ticker badges, name pills, glass card, charts, alert notifications |
| `ui-css.js` | Radar styles (shadow DOM, light and dark) |
| `popup.*` | Toolbar popup |
| `icons/` | The bird (SVG + PNG) |

## Free plan and Pro

The Chrome Web Store version of Flock has a free plan with daily limits, and Flock Pro without them ([pricing](https://syfer.fun/flock/#pricing), or every Syfer app with the [Syfer Suite](https://syfer.fun/apps/#suite)).
A build loaded unpacked from this repository has everything, with no Pro screens.

This repository holds no key, password or secret. Pro keys are signed by Syfer Pay (Stripe checkout) and checked in the extension with a public key, so nothing private is needed to build or run it. `syfer-pro.js` is copied from `syfer-pay/client/` by `npm run configure`: change it there, not here.

Privacy: [syfer.fun/apps/privacy](https://syfer.fun/apps/privacy/#flock). Not affiliated with X Corp.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free for personal and other noncommercial use, including running it from this repository. Selling it, or using it in a commercial product or service, needs a separate license from Syfer.
