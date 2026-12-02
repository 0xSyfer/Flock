/* Flock — styles of the radar on X (shadow DOM). Light and dark follow X's theme. Gold is the brand. */
self.FLOCK_CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0;font:inherit;color:inherit}
button{cursor:pointer;background:none;border:0}
a{color:inherit;text-decoration:none}
[hidden]{display:none!important}
.wrap{--bg:#fff;--bg2:#F7F7F8;--card:#fff;--line:#EDEDF0;--line2:#E2E2E7;--ink:#0F1419;--soft:#536471;--muted:#8B98A5;--gold:#FFB800;--gold2:#F29A12;--goldink:#5A3A00;--goldsoft:rgba(255,184,0,.12);--goldline:rgba(242,154,18,.35);--green:#00A86B;--red:#F4212E;--redsoft:rgba(244,33,46,.08);--shadow:-20px 0 60px rgba(15,20,25,.16);
  font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}
.wrap[data-theme="dark"]{--bg:#0B0B0C;--bg2:#121214;--card:#141416;--line:#1F1F23;--line2:#2B2B30;--ink:#EDEDEF;--soft:#A1A1AA;--muted:#71717A;--goldink:#FFD36B;--goldsoft:rgba(255,184,0,.12);--goldline:rgba(255,184,0,.35);--green:#2FD58B;--redsoft:rgba(244,33,46,.12);--shadow:-20px 0 60px rgba(0,0,0,.55)}

/* the tab on the right edge */
.fab{position:fixed;right:20px;bottom:96px;z-index:2147482500;display:grid;place-items:center;width:var(--fab,52px);height:var(--fab,52px);padding:0;border-radius:var(--fab-radius,16px);touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .15s,box-shadow .2s;
  background:var(--fab-bg,linear-gradient(155deg,rgba(255,255,255,.86),rgba(255,255,255,.52)));-webkit-backdrop-filter:blur(18px) saturate(1.8);backdrop-filter:blur(18px) saturate(1.8);
  border:var(--fab-border,1px solid rgba(255,255,255,.8));box-shadow:var(--fab-shadow,rgba(101,119,134,.2) 0 0 15px,rgba(101,119,134,.15) 0 0 3px 1px,0 6px 18px rgba(15,20,25,.08),inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 .5px rgba(15,20,25,.08))}
.fab::before{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--fab-hover,rgba(255,255,255,.35));opacity:0;transition:opacity .2s}
.fab:hover::before{opacity:1}
.fab:active{transform:scale(.95)}
.wrap.dragging .fab{cursor:grabbing;transform:scale(1.06)}
.fab .flock-bird{position:relative;width:70%;height:70%;pointer-events:none;margin:0}
.wrap .fab.hot{box-shadow:0 0 0 2px #FFC233,0 0 18px rgba(255,178,26,.55),var(--fab-shadow,0 6px 18px rgba(15,20,25,.08))}
.fab em{position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;border-radius:99px;background:linear-gradient(180deg,#FFC233,#F29A12);color:#2A1A05;font:800 11px/20px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-style:normal;text-align:center;box-shadow:0 0 0 2px var(--fab-ring,#fff);pointer-events:none}
.fab i.dot{position:absolute;right:-3px;bottom:-3px;width:13px;height:13px;border-radius:50%;background:#00BA7C;box-shadow:0 0 0 2.5px var(--fab-ring,#fff);display:none;pointer-events:none}
.fab.scan i.dot{display:block}
.fab.scan i.dot::after{content:"";position:absolute;inset:0;border-radius:50%;background:inherit;animation:fping 1.8s ease-out infinite}
@keyframes fping{to{transform:scale(2.4);opacity:0}}

/* the drawer */
.drawer{position:fixed;top:0;right:0;bottom:0;z-index:2147482600;width:min(440px,100vw);display:flex;flex-direction:column;background:var(--bg);border-left:1px solid var(--line);box-shadow:var(--shadow);animation:slide .22s ease}
@keyframes slide{from{transform:translateX(30px);opacity:0}}
.hd{display:flex;align-items:center;gap:10px;padding:14px 14px 12px 16px;border-bottom:1px solid var(--line)}
.hd .flock-bird{width:38px;height:38px;flex:none}
.hd .t{flex:1;min-width:0}
.hd b{display:block;font-size:17px;font-weight:800;letter-spacing:-.2px}
.hd b i{font-style:normal;color:var(--gold2)}
.hd small{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib{width:34px;height:34px;border-radius:999px;display:grid;place-items:center;color:var(--soft)}
.ib:hover{background:var(--bg2);color:var(--ink)}
.btn{height:34px;padding:0 13px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;white-space:nowrap}
.btn.gold{background:linear-gradient(180deg,#FFD24D,#FFB21A);color:#2A1A05;box-shadow:0 2px 8px rgba(242,154,18,.3)}
.btn.gold:hover{filter:brightness(1.04)}
.btn.ghost{box-shadow:inset 0 0 0 1px var(--line2);color:var(--soft)}
.btn.ghost:hover{color:var(--ink);background:var(--bg2)}
.btn:disabled{opacity:.5;cursor:default}
.bar{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)}
.seg{display:inline-flex;padding:3px;gap:2px;border-radius:999px;background:var(--bg2);border:1px solid var(--line)}
.seg button{height:28px;padding:0 11px;border-radius:999px;font-size:12.5px;font-weight:650;color:var(--soft)}
.seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.bar .sp{flex:1}
.note{padding:8px 14px;font-size:12px;color:var(--soft);background:var(--goldsoft);border-bottom:1px solid var(--line)}
.pro-note{display:block;width:100%;text-align:left;color:var(--goldink)}
.pro-note b{font-weight:750}
.pro-more{display:flex;flex-direction:column;gap:2px;width:calc(100% - 24px);margin:10px 12px 16px;padding:12px 14px;border-radius:14px;border:1px dashed var(--goldline);background:var(--goldsoft);text-align:left}
.pro-more b{font-weight:750}
.pro-more span{font-size:12px;color:var(--goldink)}
.pro-more:hover{border-style:solid}
.ch-hd .seg button.lk{opacity:.45}
.body{flex:1;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.foot{padding:9px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted);text-align:center}

/* radar rows */
.tok{display:grid;grid-template-columns:16px 40px minmax(0,1fr) auto;gap:11px;align-items:center;width:100%;padding:12px 14px;border-bottom:1px solid var(--line);text-align:left;transition:background .12s}
.tok:hover{background:var(--bg2)}
.logo{width:40px;height:40px;border-radius:12px;background:var(--goldsoft);display:grid;place-items:center;font-weight:800;font-size:13px;color:var(--goldink);overflow:hidden}
.logo img{width:100%;height:100%;object-fit:cover}
.l1{display:flex;align-items:center;gap:6px;min-width:0}
.l1 b{font-size:15px;font-weight:800;white-space:nowrap;flex:none;max-width:9.5em;overflow:hidden;text-overflow:ellipsis}
.l1 .nm{font-size:12.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
.l1 .chip,.l1 .cp{flex:none}
.l1 .cp{width:20px;height:20px;margin-left:-3px}
.chip{flex:none;height:18px;padding:0 6px;border-radius:5px;font-size:10.5px;font-weight:750;display:inline-flex;align-items:center;letter-spacing:.2px;background:var(--bg2);color:var(--soft);border:1px solid var(--line)}
.chip.early{background:rgba(0,168,107,.1);color:var(--green);border-color:transparent}
.chip.g{background:var(--goldsoft);color:var(--goldink);border-color:transparent}
.chip.warn{background:var(--redsoft);color:var(--red);border-color:transparent}
.chip.x{background:var(--ink);color:var(--bg);border-color:transparent}
.l2{margin-top:2px;font-size:12.5px;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.l2 b{color:var(--ink);font-weight:650}
.why1{margin-top:3px;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.who{display:flex;margin-top:6px}
.who img,.who i{width:18px;height:18px;border-radius:50%;border:2px solid var(--bg);margin-left:-5px;background:var(--bg2);display:block}
.who img:first-child,.who i:first-child{margin-left:0}
.right{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.score{min-width:40px;height:30px;padding:0 8px;border-radius:9px;display:grid;place-items:center;font-size:16px;font-weight:850;font-variant-numeric:tabular-nums;background:var(--bg2);color:var(--soft)}
.score.cult{background:linear-gradient(180deg,#FFD24D,#FFB21A);color:#2A1A05}
.score.rising{background:var(--goldsoft);color:var(--goldink);box-shadow:inset 0 0 0 1px var(--goldline)}
.score.stirring{color:var(--ink)}
.stage{font-size:11px;font-weight:700;color:var(--muted)}
.spark{display:block}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:48px 28px;text-align:center}
.empty .flock-bird{width:110px;height:110px}
.empty h3{font-size:18px;font-weight:800}
.empty p{font-size:13.5px;color:var(--soft);max-width:300px}

.rank{font-size:12px;font-weight:750;color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
.pace{font-size:17px;font-weight:850;font-variant-numeric:tabular-nums;letter-spacing:-.3px}
.pace small{font-size:11px;font-weight:650;color:var(--muted);margin-left:1px}
.mini{height:18px;padding:0 6px;border-radius:999px;font-size:10.5px;font-weight:750;display:inline-flex;align-items:center;background:var(--bg2);color:var(--soft)}
.mini.cult{background:linear-gradient(180deg,#FFD24D,#FFB21A);color:#2A1A05}
.mini.rising{background:var(--goldsoft);color:var(--goldink)}
.up{color:var(--green);font-weight:750}
.down{color:var(--red)}
.hd .live{display:flex!important;align-items:center;gap:6px}
.dot{width:7px;height:7px;border-radius:50%;background:var(--muted);flex:none}
.dot.on{background:#21C55D;box-shadow:0 0 0 0 rgba(33,197,93,.6);animation:pulse 1.6s infinite}
@keyframes pulse{70%{box-shadow:0 0 0 7px rgba(33,197,93,0)}100%{box-shadow:0 0 0 0 rgba(33,197,93,0)}}
select.sort{height:30px;padding:0 26px 0 10px;border-radius:999px;border:1px solid var(--line2);background:var(--card);color:var(--ink);font:600 12.5px/1 inherit;cursor:pointer;appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);background-position:calc(100% - 13px) 13px,calc(100% - 9px) 13px;background-size:4px 4px;background-repeat:no-repeat}
.sum{padding:6px 14px;font-size:11.5px;color:var(--muted);border-bottom:1px solid var(--line)}
.health{padding:5px 14px;font-size:11px;color:var(--muted);border-bottom:1px solid var(--line)}
.health.bad{color:var(--red);background:var(--redsoft);display:flex;gap:6px;align-items:flex-start;line-height:1.4}
.health.bad svg{flex:none;margin-top:2px}
.tiny{margin-top:6px;font-size:11.5px;color:var(--muted)}
/* token detail */
.dhd{display:flex;align-items:center;gap:12px;padding:14px 16px 6px}
.dhd .logo{width:52px;height:52px;border-radius:15px;font-size:15px}
.dhd b{font-size:20px;font-weight:850}
.dhd .addr{display:flex;align-items:center;gap:6px;margin-top:2px;font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}
.dhd .addr button{color:var(--muted);display:inline-flex}
.dhd .addr button:hover{color:var(--ink)}
.cp{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin-left:2px;border-radius:7px;color:var(--muted);cursor:pointer;flex:none;vertical-align:middle;transition:background .15s,color .15s}
.cp:hover{background:var(--goldsoft);color:var(--goldink)}
.cp.ok{color:var(--green)}
.cp.no{color:var(--red)}
.links{display:flex;flex-wrap:wrap;gap:6px;padding:6px 16px 4px}
.links a{height:28px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:650;color:var(--soft);box-shadow:inset 0 0 0 1px var(--line2)}
.links a:hover{color:var(--ink);background:var(--bg2)}
.hero{display:flex;align-items:center;gap:14px;margin:10px 16px;padding:14px;border-radius:16px;background:var(--bg2);border:1px solid var(--line)}
.hero .big{font-size:40px;font-weight:900;letter-spacing:-1px;line-height:1;font-variant-numeric:tabular-nums}
.hero .big.cult{color:var(--gold2)}
.hero .lbl{font-size:15px;font-weight:800}
.hero .sub{font-size:12.5px;color:var(--soft);margin-top:2px}
.parts{flex:1;display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center;font-size:11.5px;color:var(--soft)}
.parts i{display:block;height:6px;border-radius:6px;background:var(--line2);overflow:hidden}
.parts i b{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#FFD24D,#F29A12)}
.sec{padding:12px 16px 4px}
.sec h4{font-size:11.5px;font-weight:750;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);margin-bottom:8px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.cell{padding:10px;border-radius:12px;background:var(--bg2);border:1px solid var(--line);min-width:0}
.cell span{display:block;font-size:11.5px;color:var(--muted)}
.cell b{display:block;margin-top:2px;font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.cell small{font-size:11px;font-weight:650;color:var(--green)}
.cell small.neg{color:var(--red)}
.list{display:flex;flex-direction:column;gap:6px}
.list li{list-style:none;display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.45}
.list li::before{content:"";flex:none;width:6px;height:6px;margin-top:7px;border-radius:50%;background:var(--gold2)}
.list.bad li::before{background:var(--red)}
.acc{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
.acc img,.acc .ph{width:32px;height:32px;border-radius:50%;background:var(--bg2)}
.acc b{font-size:13.5px;font-weight:700;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acc small{display:block;font-size:12px;color:var(--muted)}
.acc em{font-style:normal;font-size:12px;color:var(--soft);text-align:right}
.post{display:block;padding:10px 0;border-bottom:1px solid var(--line)}
.post .ph{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
.post .ph b{color:var(--ink);font-weight:700}
.post p{margin-top:3px;font-size:13px;color:var(--soft);line-height:1.45;overflow-wrap:anywhere}
.post:hover p{color:var(--ink)}
.more{display:flex;justify-content:center;padding:12px 16px 20px}
.sec .chart{margin-top:0}
.chart{margin-top:10px;padding:8px 10px 6px;border-radius:12px;background:var(--bg2);box-shadow:inset 0 0 0 1px var(--line);--up:#00B37E;--down:#F0435A}
.ch-hd{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.ch-hd b{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
.ch-hd em{font-style:normal;font-size:12px;font-weight:700}
.ch-hd em.pos{color:var(--up)}
.ch-hd em.neg{color:var(--down)}
.ch-hd .seg{margin-left:auto;display:flex;gap:2px;padding:2px;border-radius:8px;background:var(--line)}
.ch-hd .seg button{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;color:var(--muted)}
.ch-hd .seg button.on{background:var(--bg);color:inherit;box-shadow:0 1px 2px rgba(0,0,0,.1)}
.ch-body{height:92px;display:grid;align-items:center;color:var(--muted)}
.ch-body svg{display:block}
.ch-msg{font-size:12px;text-align:center}
.ch-ft{display:flex;align-items:center;gap:5px;margin-top:3px;font-size:10.5px;color:var(--muted)}
.live-dot{width:6px;height:6px;border-radius:50%;background:var(--up);animation:lpulse 1.6s infinite}
@keyframes lpulse{0%{box-shadow:0 0 0 0 rgba(0,179,126,.5)}100%{box-shadow:0 0 0 6px rgba(0,179,126,0)}}
.toasts{position:fixed;left:auto;top:auto;z-index:2147482700;display:flex;flex-direction:column;gap:8px;width:336px;pointer-events:none}
.toasts.from-left .toast{animation-name:tinl}
@keyframes tinl{from{opacity:0;transform:translateX(-48px) scale(.96)}to{opacity:1;transform:none}}
.toast{pointer-events:auto;padding:12px 12px 10px;border-radius:18px;font:13px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;color:var(--ink);background:linear-gradient(160deg,rgba(255,255,255,.88),rgba(255,255,255,.66));-webkit-backdrop-filter:blur(20px) saturate(1.8);backdrop-filter:blur(20px) saturate(1.8);border:1px solid rgba(255,255,255,.7);box-shadow:0 16px 44px rgba(15,20,25,.22),inset 0 1px 0 rgba(255,255,255,.85);animation:tin .38s cubic-bezier(.2,.9,.3,1.15)}
.wrap[data-theme="dark"] .toast{background:linear-gradient(160deg,rgba(40,40,46,.82),rgba(18,18,22,.7));border-color:rgba(255,255,255,.12);box-shadow:0 16px 44px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.08)}
.toast.still{animation:none}
@keyframes tin{from{opacity:0;transform:translateX(48px) scale(.96)}to{opacity:1;transform:none}}
.toast .tt{display:flex;gap:10px;align-items:center}
.toast .logo{width:38px;height:38px;border-radius:11px;flex:none}
.toast .tn{flex:1;min-width:0}
.toast .tn b{font-size:15px;font-weight:850;margin-right:6px}
.toast .k{font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:var(--goldsoft);color:var(--goldink);white-space:nowrap}
.toast.cult .k{background:linear-gradient(180deg,#FFD24D,#FFB21A);color:#2A1A05}
.toast.surge .k{background:rgba(0,168,107,.14);color:var(--green)}
.toast.xtrend .k{background:var(--ink);color:var(--bg)}
.toast .tn small{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;margin-top:3px;font-size:11.5px;line-height:1.35;color:var(--soft);overflow:hidden}
.toast .tx{color:var(--muted);display:grid;place-items:center;width:26px;height:26px;border-radius:8px;align-self:flex-start;flex:none}
.toast .tx:hover{background:var(--bg2);color:var(--ink)}
.toast p{margin-top:7px;font-size:12.5px;color:var(--soft)}
.toast p+p{margin-top:2px}
.toast .ta{display:flex;align-items:center;gap:8px;margin-top:9px}
.toast .go{height:28px;padding:0 15px;border-radius:999px;font-weight:750;font-size:12.5px;background:linear-gradient(180deg,#FFC233,#F29A12);color:#2A1A05;box-shadow:0 2px 8px rgba(242,154,18,.3)}
.toast .tca{display:inline-flex;align-items:center;gap:1px;font:11.5px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}
.toast .ago{margin-left:auto;font-size:11px;color:var(--muted)}
${self.Flock.MASCOT_CSS}

.tv svg{cursor:crosshair;touch-action:none;overflow:visible}
.tv .gl{stroke:currentColor;stroke-opacity:.07;stroke-width:1}
.tv .ax{fill:currentColor;fill-opacity:.5;font:600 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tv .tg{fill:#fff;font:700 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tv .xv,.tv .xy{stroke:currentColor;stroke-opacity:.55;stroke-dasharray:3 3;stroke-width:1}
.tv .xpr,.tv .xtr{fill:currentColor}
.tv .xpt,.tv .xtt{fill:var(--chbg,#fff);font:700 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.ohlc{display:flex;flex-wrap:wrap;gap:1px 8px;margin:0 0 5px;font:600 10.5px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--muted);min-height:14px}
.ohlc b{font-weight:700}
.ohlc .pos{color:var(--up)}
.ohlc .neg{color:var(--down)}
.tv .seg button{min-width:26px}
.tv .ch-body{height:auto;min-height:92px}
.wrap{--chbg:#fff}
.wrap[data-theme="dark"]{--chbg:#0B0B0C}
`;

/* the glass card shown when hovering a pill next to an account's name, or a ticker badge in a post */
self.FLOCK_CARD_CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0;font:inherit;color:inherit}
[hidden]{display:none!important}
button{cursor:pointer;background:none;border:0}
a{color:inherit;text-decoration:none}
.card{position:fixed;width:344px;max-height:calc(100vh - 16px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;--chbg:#fff;padding:14px;border-radius:20px;font:13px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;color:#0F1419;
  background:linear-gradient(160deg,rgba(255,255,255,.78),rgba(255,255,255,.52));
  -webkit-backdrop-filter:blur(22px) saturate(1.8);backdrop-filter:blur(22px) saturate(1.8);
  border:1px solid rgba(255,255,255,.65);
  box-shadow:0 18px 50px rgba(15,20,25,.22),0 2px 8px rgba(15,20,25,.08),inset 0 1px 0 rgba(255,255,255,.8);
  animation:pop .16s ease-out;--muted:#66727F;--line:rgba(15,20,25,.08);--cell:rgba(255,255,255,.55);--goldink:#8A5300;--goldsoft:rgba(255,184,0,.18);--green:#00A86B;--red:#E0245E}
.card[data-theme="dark"]{color:#EDEDEF;background:linear-gradient(160deg,rgba(38,38,44,.72),rgba(18,18,22,.58));border-color:rgba(255,255,255,.12);
  box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.09);--chbg:#111114;--muted:#9A9AA6;--line:rgba(255,255,255,.08);--cell:rgba(255,255,255,.05);--goldink:#FFC94D;--goldsoft:rgba(255,184,0,.16);--green:#2FD58B;--red:#FF5C7A}
@keyframes pop{from{opacity:0;transform:translateY(4px) scale(.98)}to{opacity:1;transform:none}}
.top{display:flex;align-items:center;gap:10px}
.logo{width:42px;height:42px;border-radius:13px;background:var(--goldsoft);display:grid;place-items:center;font-weight:800;font-size:13px;color:var(--goldink);overflow:hidden;flex:none;box-shadow:inset 0 0 0 1px var(--line)}
.logo img{width:100%;height:100%;object-fit:cover}
.id{min-width:0;flex:1}
.tk{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.tk b{font-size:17px;font-weight:850;letter-spacing:-.2px}
.tk i{font-style:normal;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line);color:var(--muted)}
.tk i.early{color:var(--green)}
.tk i.x{color:inherit;background:none;box-shadow:inset 0 0 0 1px currentColor}
.nm{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc{flex:none;font-weight:800;font-size:12px;padding:3px 8px;border-radius:999px;background:var(--goldsoft);color:var(--goldink)}
.sc.cult{background:#FFC233;color:#2A1A05}
.ca{display:flex;align-items:center;gap:6px;margin-top:11px;padding:6px 6px 6px 10px;border-radius:11px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line)}
.ca span{font-size:10.5px;font-weight:800;color:var(--muted);letter-spacing:.4px}
.ca code{flex:1;font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
.cp{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;color:var(--muted);cursor:pointer;transition:background .15s,color .15s}
.cp:hover{background:var(--goldsoft);color:var(--goldink)}
.cp.ok{color:var(--green)}
.cp.no{color:var(--red)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
.grid div{padding:7px 8px;border-radius:11px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line);min-width:0}
.grid span{display:block;font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.grid b{display:block;margin-top:1px;font-size:13.5px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.grid em{font-style:normal}
.grid em.pos{color:var(--green)}
.grid em.neg{color:var(--red)}
.ppl{margin-top:9px;font-size:12px;color:var(--muted)}
.sh{margin-top:9px;padding-top:9px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.sh b{color:inherit;font-weight:700}
.card .sh b{color:var(--goldink)}
.more{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:6px}
.more span{cursor:pointer;font-weight:700;font-size:11.5px;padding:2px 7px;border-radius:999px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line);color:inherit}
.card .more span{color:var(--goldink)}
.more small{font-weight:600;color:var(--muted)}
.risk{display:flex;gap:6px;align-items:flex-start;margin-top:9px;padding:7px 9px;border-radius:10px;font-size:11.5px;color:var(--red);background:rgba(224,36,94,.08)}
.risk svg{flex:none;margin-top:1px}
.act{display:flex;gap:8px;align-items:center;margin-top:11px}
.act button{flex:1;height:32px;border-radius:999px;font-weight:750;font-size:13px;background:linear-gradient(180deg,#FFC233,#F29A12);color:#2A1A05;box-shadow:0 2px 8px rgba(242,154,18,.35),inset 0 1px 0 rgba(255,255,255,.5)}
.act button:hover{filter:brightness(1.04)}
.act a{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 12px;border-radius:999px;font-weight:650;font-size:12.5px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line)}
.ft{margin-top:9px;font-size:10.5px;color:var(--muted);text-align:center}
.grid small{display:block;font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chart{margin-top:10px;padding:8px 10px 6px;border-radius:12px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line);--up:#00B37E;--down:#F0435A}
.ch-hd{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.ch-hd b{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
.ch-hd em{font-style:normal;font-size:12px;font-weight:700}
.ch-hd em.pos{color:var(--up)}
.ch-hd em.neg{color:var(--down)}
.ch-hd .seg{margin-left:auto;display:flex;gap:2px;padding:2px;border-radius:8px;background:var(--line)}
.ch-hd .seg button{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;color:var(--muted)}
.ch-hd .seg button.on{background:rgba(255,255,255,.95);color:inherit;box-shadow:0 1px 2px rgba(0,0,0,.1)}
.ch-body{height:92px;display:grid;align-items:center;color:var(--muted)}
.ch-body svg{display:block}
.ch-msg{font-size:12px;text-align:center}
.ch-ft{display:flex;align-items:center;gap:5px;margin-top:3px;font-size:10.5px;color:var(--muted)}
.live-dot{width:6px;height:6px;border-radius:50%;background:var(--up);animation:lpulse 1.6s infinite}
@keyframes lpulse{0%{box-shadow:0 0 0 0 rgba(0,179,126,.5)}100%{box-shadow:0 0 0 6px rgba(0,179,126,0)}}
.card[data-theme="dark"] .ch-hd .seg button.on{background:rgba(255,255,255,.14)}

.tv svg{cursor:crosshair;touch-action:none;overflow:visible}
.tv .gl{stroke:currentColor;stroke-opacity:.07;stroke-width:1}
.tv .ax{fill:currentColor;fill-opacity:.5;font:600 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tv .tg{fill:#fff;font:700 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tv .xv,.tv .xy{stroke:currentColor;stroke-opacity:.55;stroke-dasharray:3 3;stroke-width:1}
.tv .xpr,.tv .xtr{fill:currentColor}
.tv .xpt,.tv .xtt{fill:var(--chbg,#fff);font:700 9.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.ohlc{display:flex;flex-wrap:wrap;gap:1px 8px;margin:0 0 5px;font:600 10.5px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--muted);min-height:14px}
.ohlc b{font-weight:700}
.ohlc .pos{color:var(--up)}
.ohlc .neg{color:var(--down)}
.tv .seg button{min-width:26px}
.tv .ch-body{height:auto;min-height:92px}
.card .chart{padding:8px 8px 6px 10px}
.pick{display:flex;gap:3px;padding:3px;margin:-2px 0 11px;border-radius:12px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line)}
.pick button{flex:1;min-width:0;padding:5px 7px;border-radius:9px;font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .15s,color .15s}
.pick button b{font-weight:800}
.pick button small{opacity:.75}
.pick button.on{background:rgba(255,255,255,.9);color:#0F1419;box-shadow:0 1px 4px rgba(15,20,25,.14)}
.card[data-theme="dark"] .pick button.on{background:rgba(255,255,255,.14);color:#EDEDEF;box-shadow:none}

.nm{display:flex;align-items:center;gap:6px;margin-top:1px}
.nm>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis}
.cad{display:inline-flex;align-items:center;gap:4px;flex:none;padding:0 0 0 6px;border-radius:7px;background:var(--cell);box-shadow:inset 0 0 0 1px var(--line);color:var(--muted)}
.cad small{font-size:9.5px;font-weight:800;letter-spacing:.3px}
.cad code{font:11px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink,inherit)}
.cad .cp{width:20px;height:20px;border-radius:6px}
.card .grid div{padding:6px 8px}
.card .grid b{font-size:13px}
.card .ppl{margin-top:8px}
.card .sh{margin-top:8px;padding-top:8px;line-height:1.6}
.card .sh .more{display:inline-flex;margin:0 0 0 4px;gap:4px;vertical-align:1px}
.card .act{margin-top:10px}
.card .ft{margin-top:7px}
`;
