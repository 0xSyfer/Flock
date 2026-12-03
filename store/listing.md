# Flock: Chrome Web Store listing

Paste each field into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). The images are in this
folder (`npm run store` in syfer-pay renders them again; `npm run listings` rewrites this file).

## Package
- Upload: `syfer-pay/release/flock-1.7.0.zip` (`npm run pack` in syfer-pay)

## Store listing
- **Name** (from the manifest): Flock: crypto cult radar for X
- **Summary** (from the manifest, read-only in the dashboard): Live radar of the crypto tickers X talks about: posts per hour, people, market cap, holders, and cults forming before they trend.
- **Category**: Lifestyle › Social Networking
- **Language**: English
- **Icon**: icon-128.png
- **Screenshots** (1280×800): screenshot-1.png, screenshot-2.png, screenshot-3.png
- **Small promo tile** (440×280): promo-small.png
- **Marquee promo tile** (1400×560): promo-marquee.png
- **Homepage URL**: https://syfer.fun/flock/
- **Official URL**: syfer.fun, once the site is verified in Google Search Console (optional: leave it empty until then)
- **Mature content**: No
- **Support URL**: https://github.com/0xSyfer/Flock/issues

### Description
```
Flock listens to X live and ranks the tickers people are talking about right now: posts per hour, people talking, market cap, holders, and a cult score that tells you when a community is forming.

★ A live radar: Flock searches X by itself and measures each ticker’s real pace: 20 posts in 6 minutes is about 200 an hour. The hotter it is, the more often it’s measured.
★ The cult score: Momentum, breadth, identity, influence and raids, lowered when the chatter is copy-paste, bots or three accounts making all the noise.
★ Who shills what: A glass pill next to each name on X with the last token that account posted about, and the one it posts about most.
★ A pocket TradingView: Hover a pill: candles, volume, crosshair, then market cap, holders, liquidity, launch time, top-10 share and dev holding.
★ Alerts right on X: Cult forming, talk surging, top 3 small tokens, trending on X: written out next to the button, so you don’t have to open anything.
★ Careful flags: Thin liquidity, top-10 wallets over 50%, dev holding over 10%, mint authority still on, honeypot, launched less than an hour ago.

FREE: Live radar: top 10 tickers on X · $TICKER pills next to every name · Glass card with the 1D chart · 2 alerts a day.
PRO ($12/month or $99 once): Every alert: cults forming, surges, X trends · Full radar, every ticker · 1H, 6H and 7D charts · Most shilled token per account · Scan X on demand and Fast pace.
Want every Syfer app? Fusion unlocks Pro in Aurora, Flock and Snip, plus Sniff and Pyre as they arrive: $24/month or $199 once.

PRIVATE BY DESIGN
• Free public data, no API keys
• Everything stays in your browser
• A signal tool, not financial advice
• No account, no analytics, no ads, no trackers.

More: https://syfer.fun/flock/
Privacy: https://syfer.fun/apps/privacy/#flock

Not affiliated with X Corp.
```

## Privacy (the dashboard's Privacy tab, in its order)

**Single purpose description**
```
Flock measures which crypto tickers people talk about on X right now and shows that, with public market data, on X pages.
```

**storage justification**
```
Saves the settings, lists and results on the user’s computer, and the Pro license key if they buy one.
```

**unlimitedStorage justification**
```
The radar keeps its history on the user’s computer: every ticker and account it has seen, posts per hour over time and cached market data. That outgrows Chrome’s default local quota.
```

**alarms justification**
```
Wakes the extension once a minute to refresh the radar’s public market data and check the alerts the user turned on, even when no X tab is in front.
```

**declarativeNetRequest justification**
```
One static rule. For x.com pages that the extension itself opens in a hidden frame inside the user’s own X tab (their address carries the extension’s flag), it removes the X-Frame-Options and Content-Security-Policy response headers so that x.com page can load in the frame. It applies to no other request and no other site.
```

**Host permission justification**
```
x.com: The extension works on X: it reads the pages the user opens and runs X searches in their own logged-in X tab to measure what people say about each ticker. It never posts or acts for them. twitter.com: Same as x.com, for users still on the twitter.com address. api.dexscreener.com: Public market data (price, market cap, liquidity) for the tickers talked about on X. api.geckoterminal.com: Public market data and candles for charts. api.coingecko.com: Public market data for major coins. dd.dexscreener.com: Token pictures and chart data from DexScreener. cdn.dexscreener.com: Token pictures from DexScreener. *.coingecko.com: Coin pictures from CoinGecko. *.geckoterminal.com: Token pictures from GeckoTerminal. ipfs.io: Token pictures stored on IPFS.
```

**Data usage**: tick these boxes, and only these:
- **Personally identifiable information**: only the email the user types to restore a lost Pro key, sent once to Syfer Pay to find the purchase at Stripe, never stored.
- **Financial and payment information**: only the Stripe receipt number typed with that email, for the same lookup. Payment itself happens on Stripe’s page, never in the extension.
- **Website content**: the extension reads the X pages the user opens, and sends token tickers and addresses to public market data APIs.

Leave the others empty: health, personal communications, location, web history, user activity.

**Certifications**: tick all three (not sold or transferred to third parties · not used for anything unrelated to the single purpose · not used for creditworthiness or lending).

**Privacy policy URL**
```
https://syfer.fun/apps/privacy/#flock
```

If the dashboard asks about remote code: No, the extension runs only the code in its package.
