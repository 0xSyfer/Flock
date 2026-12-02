# Flock: Chrome Web Store listing

Paste each field into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). The images are in this
folder (`npm run store` in syfer-pay renders them again; `npm run listings` rewrites this file).

## Package
- Upload: `syfer-pay/release/flock-1.7.0.zip` (`npm run pack` in syfer-pay)

## Store listing
- **Name** (from the manifest): Flock: crypto cult radar for X
- **Summary** (125/132): See crypto cults forming on X: live ticker radar, cult score, $ pills by every name, charts and alerts. Not financial advice.
- **Category**: Lifestyle › Social Networking
- **Language**: English
- **Icon**: icon-128.png
- **Screenshots** (1280×800): screenshot-1.png, screenshot-2.png, screenshot-3.png
- **Small promo tile** (440×280): promo-small.png
- **Marquee promo tile** (1400×560): promo-marquee.png
- **Official URL / Homepage**: https://syfer.fun/flock/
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
Want every Syfer app? The Syfer Suite unlocks Aurora, Flock, Snip, Sniff and Pyre: $24/month or $199 once.

PRIVATE BY DESIGN
• Free public data, no API keys
• Everything stays in your browser
• A signal tool, not financial advice
• No account, no analytics, no ads, no trackers.

More: https://syfer.fun/flock/
Privacy: https://syfer.fun/apps/privacy/#flock

Not affiliated with X Corp.
```

## Privacy practices
- **Single purpose**: Flock measures which crypto tickers people talk about on X right now and shows that, with public market data, on X pages.
- **storage**: Saves the settings, lists and results on the user’s computer, and the Pro license key if they buy one.
- **unlimitedStorage**: Large accounts produce large local lists and histories; they stay on the user’s computer instead of being trimmed.
- **alarms**: Wakes the extension on a schedule to continue the user’s work in the background (checks and paced actions).
- **declarativeNetRequest**: One rule, limited to x.com frames opened by the extension inside the user’s own X tab (marked with a query flag), lets that hidden x.com frame load. It changes nothing else.
- **https://x.com/***: The extension works on X: it reads the pages the user opens and acts in their own logged-in X tab.
- **https://twitter.com/***: Same as x.com, for users still on the twitter.com address.
- **https://api.dexscreener.com/***: Public market data (price, market cap, liquidity) for the tickers talked about on X.
- **https://api.geckoterminal.com/***: Public market data and candles for charts.
- **https://api.coingecko.com/***: Public market data for major coins.
- **https://dd.dexscreener.com/***: Token pictures and chart data from DexScreener.
- **https://cdn.dexscreener.com/***: Token pictures from DexScreener.
- **https://*.coingecko.com/***: Coin pictures from CoinGecko.
- **https://*.geckoterminal.com/***: Token pictures from GeckoTerminal.
- **https://ipfs.io/***: Token pictures stored on IPFS.
- **externally_connectable (https://syfer.fun/*)**: lets the Syfer checkout page hand the Pro key to the extension after payment. Only that site can talk to it, and only to activate a key or ask the plan.
- **Remote code**: No, I am not using remote code.
- **Data usage**: tick *Website content* (the extension reads the X pages the user opens, and sends token tickers to public market data APIs) and *Personally identifiable information* (only the email the user types to restore a lost Pro key, used once to find the purchase at Stripe, never stored).
- **Certify**: not sold to third parties · not used for purposes unrelated to the single purpose · not used for creditworthiness or lending.
- **Privacy policy URL**: https://syfer.fun/apps/privacy/#flock
