'use strict';
/* ============================================================
   16-guide — onboarding & UX polish (owner: the guide workstream). See docs/ARCHITECTURE.md.
   The tutorial (INTRO) and the Coach that draws every bubble live in js/10-main.js; this file decides
   WHEN a first-time tip is shown and what it says, and adds:
     · progressive disclosure of the action bar (Builders/Teachings, the Haft Khan) with a pulse on unlock
     · small confirm modals for things that cannot be undone (Guide.confirm)
     · touch: press-and-hold = right-click; a man in the hall can be dragged with a finger
     · accessibility passes (labels, focusable pixel "buttons")
   Public:  Guide.unlocked(key)          'builders' (the Builders + Teachings row) · 'haftkhan' (the Haft Khan button)
            Guide.unlock(key)            unlock now (the button pulses once, and its tip follows)
            Guide.push(key, msg, target) a first-time tip from any module — firstTip() lands here
            Guide.seen(k) / Guide.mark(k) / Guide.resetTips()
            Guide.confirm({title, body, yes, no, onYes, onNo, yesA, yesData})   (title/body are HTML: esc() your text)
            Guide.keys                   [[keys, what], ...] for Settings ▸ Help — other modules may push rows
            Guide.log                    tips shown this session [{k, day, player}] (tests & tuning)
   Tip rules: never during the tutorial, never over a summons that must be answered (only the summons' own tip),
            never over a fight's opening card; at most ONE unprompted tip per in-game day — a tip about something
            the player just opened (the Daftar, a khan scroll, a blood match, an exhibition, a boss) may come any time.
            A tip pauses time while it is up (the arena holds its breath) and goes away with "Got it", Esc or Enter.
   Saved:   S.guide = {v, un:{key:day}, day, n, games, intro}; seen tips in S.tipsSeen (core) and, per browser,
            localStorage 'persia_tipsseen' so a second year does not repeat the first year's lessons.
   ============================================================ */
const Guide=(function(){
const UNLOCK_DAY=6;          // Builders & Teachings: day 6 or the first Games, whichever comes first
const GRACE_MS=2500;         // real-time breather after one tip before an unprompted one may follow
const TICK_MS=150;
const SEEN_KEY='persia_tipsseen';
const ALIAS={ lowcoin:'runway' };      // old firstTip keys that this guide now says in its own words
const PULSE_SEL={ builders:'#actions [data-a="gate"][data-v="builders"], #actions [data-a="progmorshed"]', haftkhan:'#actions .camp-btn' };
const now=()=>{ try{ return performance.now(); }catch(e){ return Date.now(); } };
const G={ lastTick:-1e9, lastDecor:-1e9, lastClose:-1e9, pulse:{}, pulseWant:{}, queue:[], errs:{}, global:null, log:[], quiet:false };
function oops(where, e){ if(G.errs[where]) return; G.errs[where]=1; console.error('guide '+where+':', e&&e.stack||e); }
const q=sel=>{ try{ return document.querySelector(sel); }catch(e){ return null; } };
const vis=el=>!!(el&&el.isConnected&&!el.closest('[hidden]'));
const men=()=>S&&Array.isArray(S.roster)?S.roster.filter(f=>f&&!f.dead):[];
const touchy=()=>{ try{ return !!(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches); }catch(e){ return false; } };

/* ---------------- state ---------------- */
function fresh(){ return { v:1, un:{}, day:0, n:0, games:0, intro:'' }; }
function gs(){
  if(!S) return null;
  if(!S.guide||typeof S.guide!=='object'||Array.isArray(S.guide)) S.guide=fresh();
  const g=S.guide;
  if(!g.un||typeof g.un!=='object') g.un={};
  if(typeof g.day!=='number') g.day=0;
  if(typeof g.n!=='number') g.n=0;
  return g;
}
function globalSeen(){
  if(G.global) return G.global;
  let o={}; try{ const r=Store.get(SEEN_KEY); if(r) o=JSON.parse(r)||{}; }catch(e){ o={}; }
  return (G.global=(o&&typeof o==='object'&&!Array.isArray(o))?o:{});
}
function saveGlobal(){ try{ Store.set(SEEN_KEY, JSON.stringify(G.global||{})); }catch(e){} }
function seen(k){ k=ALIAS[k]||k; return !!((S&&S.tipsSeen&&S.tipsSeen[k])||globalSeen()[k]); }
function mark(k){
  k=ALIAS[k]||k;
  const keys=[k].concat(Object.keys(ALIAS).filter(a=>ALIAS[a]===k));
  if(S){ if(!S.tipsSeen||typeof S.tipsSeen!=='object') S.tipsSeen={}; keys.forEach(x=>{ S.tipsSeen[x]=true; }); }
  const gl=globalSeen(); keys.forEach(x=>{ gl[x]=1; }); saveGlobal();
}
function resetTips(){
  if(S){ S.tipsSeen={}; const g=gs(); g.day=0; }
  G.global={}; saveGlobal(); G.queue=[];
}

/* ---------------- progressive disclosure ---------------- */
function heralded(){
  const cp=S.campaign; if(!cp||typeof cp!=='object'||!cp.khans) return true;     // no campaign module: nothing to hide
  for(const k in cp.khans){ const st=cp.khans[k]; if(st&&(st.herald||st.opened||st.won||st.tries)) return true; }
  return false;
}
function progUsed(){
  const b=S.build; if(b&&typeof b==='object') for(const k in b){ const v=b[k]; if((typeof v==='number'?v:(v&&(v.tier||v.lvl))||0)>0) return true; }
  if(S.buildQ) return true;
  const t=S.teach; return !!(t&&(t.cur||(Array.isArray(t.done)&&t.done.length)));
}
function due(k){
  if(k==='builders') return S.day>=UNLOCK_DAY || !!gs().games || progUsed();
  if(k==='haftkhan') return heralded();
  return true;
}
function doUnlock(k, quiet){ const g=gs(); if(!g||g.un[k]) return; g.un[k]=S.day||1; if(!quiet&&!G.quiet) G.pulseWant[k]=1; }
function unlocked(k){
  if(!S) return true;
  const g=gs(); if(g.un[k]) return true;
  let ok=true; try{ ok=!!due(k); }catch(e){ ok=true; }
  if(ok) doUnlock(k);
  return ok;
}
function unlock(k){ if(!S) return; doUnlock(k); if(typeof syncBars==='function') syncBars(); }
function pulses(t){
  if(RT.mode==='ludus'&&!RT.modal) for(const k in G.pulseWant){ G.pulse[k]=t+2600; delete G.pulseWant[k]; }
  for(const k in G.pulse){
    const on=t<G.pulse[k];
    document.querySelectorAll(PULSE_SEL[k]||'#gd-none').forEach(el=>el.classList.toggle('gd-pulse', on));
    if(!on) delete G.pulse[k];
  }
}

/* ---------------- the tips ---------------- */
function alertOn(id){ try{ return (Alerts.active&&Alerts.active()||[]).some(a=>a.id===id); }catch(e){ return false; } }
function chipOf(f){ return f? q('#chips .chip[data-fid="'+String(f.id).replace(/["\\]/g,'')+'"]') : null; }
function pitBlood(){ try{ return Econ.pitMode&&Econ.pitMode()==='blood'; }catch(e){ return false; } }
function fightKind(){ const F=RT.fight; return F&&F.cfg? F.cfg.kind : null; }
function bossFight(){ const F=RT.fight; if(!F) return false; return !!F.bs || fightKind()==='khan' || (F.all||[]).some(c=>c&&(c.boss||(c.f&&c.f.boss))); }
// the Morshed's calls (js/15-bosses.js: buttons in #bosscalls on the action bar, keys Q / W / E): mentioned and
// pointed at only if the bosses module has put them on screen and the Morshed has calls to give
function callsEl(){
  const el=q('#bosscalls');
  if(!vis(el)||!el.querySelector('[data-a="bosscall"]')) return null;
  let n=1; try{ const bs=Bosses.state&&Bosses.state(); if(bs&&typeof bs.maxCharges==='number') n=bs.maxCharges; }catch(e){ n=1; }
  return n>0? el : null;
}
function bossMsg(){
  const tell='Before every heavy blow the beast winds up, and a red mark on the sand shows where it will land; a man steps clear only if he reads it.';
  return callsEl()? `${tell} Call Hazar! (Q) during a wind-up to pull your men out, and Hala! (W) while it recovers for harder strikes.`
    : `${tell} Nimble men with high Charkh read the tells best, and the beast takes more harm while it recovers.`;
}
function coinDays(){ try{ const r=Ledger.runway&&Ledger.runway(); return r&&typeof r.coin==='number'? r.coin : 99; }catch(e){ return 99; } }
function burn(){ try{ return +Econ.dailyBurn()||0; }catch(e){ return 0; } }
function khanWon(){ const cp=S.campaign; if(!cp||!cp.khans) return null; for(const k of ['lion','thirst','azhdaha','peri','owlad','arzhang','whitediv']) if(cp.khans[k]&&cp.khans[k].won) return k; for(const k in cp.khans) if(cp.khans[k]&&cp.khans[k].won) return k; return null; }
function teachReady(){
  const t=S.teach, m=S.staff&&S.staff.morshed; if(!t||!m||!m.hired||t.cur||(Array.isArray(t.done)&&t.done.length)) return false;
  let cost=60; try{ if(Prog.TEACH&&Prog.TEACH[0]&&Prog.TEACH[0].cost) cost=Prog.TEACH[0].cost; }catch(e){}
  return S.darics>=cost;
}
function loanText(){
  const L=(B.econ&&B.econ.loans)||[{amt:100,owe:120},{amt:200,owe:240}];
  const pct=Math.round((L[0].owe/L[0].amt-1)*100);
  return `Short for the tax? The Sarraf in the Ledger (L) lends ${L.map(x=>x.amt).join(' or ')} darics, repaid with ${pct}% more at the next tax.`;
}
// where a trophy hangs (after the campaign's trophySpots, js/14-campaign.js) — a canvas rect in logical px
function trophyRect(key){
  const b=id=>(typeof BUILDINGS!=='undefined'&&BUILDINGS.find(x=>x.id===id))||null;
  const at={ lion:['dorm',0.74,-32], thirst:['kitchen',null,-28,12], azhdaha:['forge',0.5,-30], peri:['sardamB',null,12,7],
    owlad:['gate',null,-30,10], arzhang:['hakim',0.5,-24], whitediv:['sardamB',null,-26,-14] }[key];
  const bd=at&&b(at[0]); if(!bd) return null;
  const x=at[1]!=null? bd.x+Math.round(bd.w*at[1]) : (at[3]>=0? bd.x+at[3] : bd.x+bd.w+at[3]);
  return [x-15, bd.y+at[2]-10, 30, 36];
}
/* ctx: where the tip lives — 'hall' (no panel/modal open) · 'bar' (the top bar; a panel may be open) · 'panel' · 'modal' · 'arena'.
   player: it explains something the player just opened, so it may come at any time (no daily limit).
   el(): the element the tip points at (required unless optional). */
const TIPS=[
 { k:'summons', ctx:'bar', when:()=>!!RT.mustAnswer&&!!(Alerts.summons&&Alerts.summons().length), el:()=>q('#topbar .al-summons'),
   msg:'A summons: the day stands still until you answer it. Click here, or press Enter.' },
 { k:'ultimatum', ctx:'hall', when:()=>!!(S.econ&&S.econ.ultimatum),
   el:()=>q('#alertstack .al-row[data-v="econ-ultimatum"]')||q('#actions [data-a="gate"][data-v="ledger"]'),
   msg:'The Satrap’s ultimatum: pay everything owed within three days, or he takes the deed. Pay from the Ledger (L); the Pit and the Sarraf can help.' },
 { k:'levelup', ctx:'modal', when:()=>!!q('#modal [data-prog-modal]'),
   el:()=>q('#modal [data-prog-modal] .choices')||q('#modal .prog-gains')||q('#modal [data-prog-modal] h2'),
   msg:'A level! His two most-drilled skills rise, and their ceilings with them; every second level he also chooses a perk, now or later from his sheet.' },
 { k:'khanscroll', ctx:'modal', player:1, when:()=>!!q('#modal .khanscroll'), el:()=>q('#modal .ks-check')||q('#modal .khanscroll h2'),
   msg:'A khan scroll: “What it does” names the warning sign before each blow. Tick off Readiness, choose the party below, then Attempt, or come back while the window is open.' },
 { k:'daftar', ctx:'panel', player:1, when:()=>!!q('#panel .daftar'), el:()=>q('#panel .dft-head'),
   msg:'The Daftar, the house’s ledger: every daric in and out, how many days your coin, bread and water will last, and the next tax. Press L, or the Ledger button, to open or close it.' },
 { k:'blood', ctx:'panel', player:1, when:()=>!!q('#panel .pitmode')&&pitBlood(), el:()=>q('#panel [data-a="pitmode"][data-v="blood"]'),
   msg:'Blood terms nearly double the purse and add Farr, but either man may die on the sand. The pit goes back to honor terms every dawn.' },
 { k:'exhibition', ctx:'arena', player:1, pos:'top', when:()=>fightKind()==='exhibition',
   msg:'An exhibition: both men bow out at three-tenths health, unhurt. The crowd tosses a few coins, and both of them learn from it.' },
 { k:'boss', ctx:'arena', player:1, pos:'left', optional:1, when:()=>bossFight(), el:()=>callsEl(), msg:bossMsg,
   // point at Hazar! itself, with the bubble to its left (clear of the beast); no calls on the bar → a bubble at the top
   target:()=>{ const c=callsEl(); return c? {el:()=>{ const x=callsEl(); return x&&x.querySelector('[data-a="bosscall"]'); }} : null; } },
 { k:'haftkhan', ctx:'hall', when:()=>!!gs().un.haftkhan, el:()=>q('#actions .camp-btn'),
   msg:'A herald has come: the Haft Khan, seven trials of the old road, now waits here (or press K). Each trial opens for a few days and pays a purse, Farr and a relic that lasts.' },
 { k:'builders', ctx:'hall', when:()=>!!gs().un.builders, el:()=>q('#actions [data-a="gate"][data-v="builders"]'),
   msg:'The master builders have come to the house. What they raise, a Hammam, a cistern, a deeper Gowd, outlives any fighter.' },
 { k:'teachings', ctx:'hall', when:()=>!!gs().un.builders&&teachReady(), el:()=>q('#actions [data-a="progmorshed"]'),
   msg:'The Morshed can teach the whole house a new art, one at a time. Begin with Forutani: your men learn to kneel in time and take half the wounds.' },
 { k:'arrears', ctx:'hall', when:()=>!!(S.econ&&S.econ.arrears>0&&!S.econ.ultimatum),
   el:()=>q('#alertstack .al-row[data-v="econ-arrears"]')||q('#actions [data-a="gate"][data-v="ledger"]'),
   msg:'Arrears: the tax you put off, with a tenth added. Pay them from the Ledger (L) before the next tax day, or the Satrap sends an ultimatum.' },
 { k:'loan', ctx:'hall', when:()=>!!(S.econ&&!S.econ.loan&&Econ.loanOpen&&Econ.loanOpen()&&(alertOn('econ-taxsoon')||alertOn('econ-taxshort'))),
   el:()=>q('#actions [data-a="gate"][data-v="ledger"]'), msg:loanText },
 { k:'runway', ctx:'hall', when:()=>S.darics<18||(S.day>=2&&burn()>0&&coinDays()<5), el:()=>q('#actions [data-a="gate"][data-v="pit"]'),
   msg:()=>{ const d=Math.max(0,coinDays()); return `${d<=1?'The purse is nearly empty':`Coin for about ${d} more days`}. The Pit is free once a day and an honor bout never kills; an exhibition there adds a little more, with no risk.`; } },
 { k:'alertrow', ctx:'hall', when:()=>true, el:()=>q('#alertstack:not(.al-compact) .al-row:not(.more)'),
   msg:()=>`The alert stack keeps watch over the house. ${touchy()?'Tap a row':'Hover a row for the facts; click it'} to go straight to the fix.` },
 { k:'games', ctx:'hall', when:()=>!!(S.nextGamesDay>S.day&&S.gamesInfo), el:()=>q('#omenstrip .al-omen[data-v="'+(S.nextGamesDay|0)+'"]'),
   msg:()=>`A rival house, ${esc(S.gamesInfo.houseName)}, calls you to the Games on day ${S.nextGamesDay}: see it marked on the strip. The purse beats the Pit’s, so rest your best men before then.` },
 { k:'letter', ctx:'hall', when:()=>true, el:()=>q('#alertstack .al-letter'),
   msg:()=>`A sealed letter: ${touchy()?'tap':'click'} it to read, ${touchy()?'press and hold':'right-click'} to fold it away. Every letter is also kept in the Journal (J).` },
 { k:'rankup', ctx:'hall', when:()=>men().some(f=>(f.rankIdx|0)>=1), el:()=>chipOf(men().find(f=>(f.rankIdx|0)>=1)),
   msg:'A new sash! Every two levels a man climbs the zurkhaneh ladder: Nowcheh, Nowkhasteh, Pishkesvat, Miandar, and at last Saheb-e Taj.' },
 { k:'relic', ctx:'hall', when:()=>!!khanWon(), el:()=>q('#actions .camp-btn')||q('#topbar .camp-top'),
   msg:'A Yadegar, a relic of the road, now serves the house for good. Every relic you hold is listed in the Haft Khan (K).' },
 { k:'trophy', ctx:'hall', when:()=>!!khanWon()&&!!trophyRect(khanWon()), target:()=>({canvas:trophyRect(khanWon())}),
   msg:'Every trial won hangs a trophy on the hall wall, here, for every visitor to see.' },
 { k:'vow', ctx:'hall', when:()=>!!(S.campaign&&S.campaign.vow), el:()=>q('#topbar .camp-vowtag'),
   msg:'Your Nazr is sworn, and its progress shows here. Keep it in time for Farr, darics and heart; if it breaks, only the men’s hearts suffer.' },
 { k:'wound', ctx:'hall', when:()=>men().some(f=>f.wound>0),
   target:()=>(S.staff&&S.staff.hakim&&S.staff.hakim.hired)? {el:()=>chipOf(men().find(f=>f.wound>0))} : {canvas:[272,100,50,50]},
   msg:()=>(S.staff&&S.staff.hakim&&S.staff.hakim.hired)? 'A wounded man heals a day at a time, and the Hakim tends the hurt each dawn. Keep him off the sand until the wound closes.'
     : 'A wounded man heals a day at a time and should stay off the sand until he does. Hire the Hakim here at his tent to hurry it, or pay Treat in the man’s sheet.' },
 { k:'rain', ctx:'hall', when:()=>typeof isRainy==='function'&&isRainy(), el:()=>q('#omenstrip .al-omens'), optional:1,
   msg:()=>`The rains have come: autumn and winter fill your cistern a little each day. The year is turning; to be invited to Nowruz, reach ${B.finaleFameNeed} Farr or clear four trials of the Haft Khan.` },
];
const TIPK={}; TIPS.forEach(t=>{ TIPK[t.k]=t; });

function introBlocking(){ const g=gs(); return !!(g&&g.intro==='pending'&&S.day<=1); }
const CARD_MS=2200;          // the arena's opening card ("A vs B", then BEGIN!) is gone by F.t 1700 (js/09-arena.js)
function arenaReady(F){ const fx=F.fx; return !(fx&&fx.intro>0) && (F.t||0)>CARD_MS; }
function ctxOK(ctx){
  const F=RT.fight;
  switch(ctx){
    case 'arena': return RT.mode==='arena'&&!!F&&!F.over&&!F.aman&&!RT.modal&&arenaReady(F);
    case 'modal': return RT.mode==='ludus'&&!!RT.modal;
    case 'panel': return RT.mode==='ludus'&&!RT.modal&&!!RT.panel;
    case 'bar':   return RT.mode==='ludus'&&!RT.modal;
    default:      return RT.mode==='ludus'&&!RT.modal&&!RT.panel;
  }
}
function tipEl(t){ if(!t.el) return null; try{ const el=t.el(); return vis(el)? el : null; }catch(e){ return null; } }
function eligible(t){
  if(seen(t.k)||!ctxOK(t.ctx)||RT.drag) return false;
  if(RT.mustAnswer&&t.k!=='summons') return false;                     // nothing over a summons but its own word
  if(!t.player){ if(gs().day===S.day) return false; if(now()-G.lastClose<GRACE_MS) return false; }
  let ok=false; try{ ok=!!t.when(); }catch(e){ ok=false; }
  if(!ok) return false;
  if(t.el&&!t.optional&&!tipEl(t)) return false;
  return true;
}
function show(t, pushed){
  let msg=''; try{ msg=typeof t.msg==='function'? t.msg() : t.msg; }catch(e){ oops('msg:'+t.k, e); return false; }
  let target=null;
  try{ target=t.target? t.target() : (t.el? {el:()=>tipEl(t)} : null); }catch(e){ target=null; }
  const need=(t.el&&!t.optional)? ()=>tipEl(t) : null;
  if(!Coach.tipShow(msg, target, {ctx:t.ctx||'hall', key:t.k, pos:t.pos, need})) return false;
  mark(t.k);
  const g=gs(); if(!t.player) g.day=S.day; g.n=(g.n||0)+1;
  G.log.push({k:t.k, day:S.day, player:!!t.player, pushed:!!pushed});
  if(t.ctx==='arena'&&RT.fight) (RT.fight.all||[]).forEach(c=>{ if(c) c.hurtT=0; });
  return true;
}
/* a first-time tip from another module (firstTip): if this guide knows the moment, it speaks for itself */
function push(k, msg, target){
  if(!S||!k) return;
  const kk=ALIAS[k]||k;
  if(seen(kk)||TIPK[kk]||G.queue.some(x=>x.k===kk)) return;
  G.queue.push({ k:kk, ctx:'hall', msg:String(msg||''), target:target||null, day:S.day, when:()=>true });
}
function pickQueued(){
  G.queue=G.queue.filter(x=>!seen(x.k)&&S.day-x.day<=2);
  for(const x of G.queue){ const t={k:x.k, ctx:x.ctx, msg:x.msg, when:x.when, target:()=>x.target}; if(eligible(t)) return t; }
  return null;
}

/* ---------------- the heartbeat (its own rAF loop: it must also see the arena) ---------------- */
function tick(){
  const t=now();
  if(t-G.lastTick<TICK_MS) return; G.lastTick=t;
  if(t-G.lastDecor>500){ G.lastDecor=t; decorate(); }
  if(!S||S.ending||(RT.mode!=='ludus'&&RT.mode!=='arena')){ locks(null); return; }
  const g=gs();
  if(RT.mode==='ludus'){
    let ch=false;
    for(const k of ['builders','haftkhan']){ if(g.un[k]) continue; let d=false; try{ d=due(k); }catch(e){ d=false; } if(d){ doUnlock(k); ch=true; } }
    // a screen the player has already found counts as found
    if(!g.un.builders&&q('#panel .prog-bgrid')){ doUnlock('builders'); ch=true; }
    if(!g.un.haftkhan&&(q('#panel .camp-tumar')||q('#modal .khanscroll'))){ doUnlock('haftkhan'); ch=true; }
    if(ch&&typeof syncBars==='function') syncBars();
    pulses(t);
  }
  locks(g);
  if(Coach.active||introBlocking()) return;
  for(const it of TIPS){ if(eligible(it)){ show(it); return; } }
  const qd=pickQueued(); if(qd){ G.queue=G.queue.filter(x=>x.k!==qd.k); show(qd, true); }
}
// the other doors to a locked screen stay quiet too (css/16-guide.css): the Builders tab of the Gate, and the Haft Khan's
// seven pips in the top bar (unless a Nazr vow is showing there). An alert's jump still opens them, and that unlocks them.
function locks(g){
  const b=document.body; if(!b) return;
  const on=!!(g&&S&&!S.ending);
  b.classList.toggle('gd-lock-builders', on&&!g.un.builders);
  b.classList.toggle('gd-lock-haftkhan', on&&!g.un.haftkhan);
}
function loop(){ try{ tick(); }catch(e){ oops('tick', e); } requestAnimationFrame(loop); }
requestAnimationFrame(loop);

/* ---------------- accessibility: names for icon-only controls, keyboard reach for pixel "buttons" ---------------- */
const SPEEDN={0:'Pause (Space)', 1:'Normal speed (1)', 2:'Double speed (2)', 3:'Triple speed (3)'};
function decorate(){
  try{
    document.querySelectorAll('#panel .closex:not([aria-label])').forEach(b=>b.setAttribute('aria-label','Close'));
    document.querySelectorAll('#topbar [data-a="speed"]').forEach(b=>{ const l=SPEEDN[b.dataset.v]; if(l&&b.getAttribute('aria-label')!==l) b.setAttribute('aria-label',l);
      const p=b.classList.contains('on')?'true':'false'; if(b.getAttribute('aria-pressed')!==p) b.setAttribute('aria-pressed',p); });
    document.querySelectorAll('#chips .chip:not([tabindex]), #alertstack .al-row:not([tabindex]), #alertstack .al-letter:not([tabindex]), #omenstrip .al-omen.has:not([tabindex]), #topbar .res[data-a]:not([tabindex])').forEach(el=>{
      el.setAttribute('tabindex','0');
      if(!el.getAttribute('role')) el.setAttribute('role','button');
      if(!el.getAttribute('aria-label')){ const l=el.classList.contains('al-omen')? 'Day '+el.dataset.v : (el.getAttribute('title')||el.textContent||'').trim(); if(l) el.setAttribute('aria-label', l.slice(0,140)); }
    });
  }catch(e){ oops('decorate', e); }
}

/* ---------------- confirmations (a small modal; the red button is the irreversible one) ---------------- */
function confirmBox(o){
  o=o||{};
  RT.guideConfirm={ onYes:typeof o.onYes==='function'?o.onYes:null, onNo:typeof o.onNo==='function'?o.onNo:null };
  const ya=o.yesA||'guideyes', yd=o.yesData||{};
  const attrs=Object.keys(yd).map(k=>` data-${String(k).replace(/[^a-z0-9-]/gi,'')}="${esc(String(yd[k]))}"`).join('');
  return openModal(`<div class="gd-confirm"><h2>${o.title||'Are you sure?'}</h2>
    ${o.body?`<div class="story">${o.body}</div>`:''}
    <div class="choices gd-cbtns"><button class="pixbtn" data-a="guideno">${o.no||'Not now'}</button>
      <button class="pixbtn red" data-a="${esc(ya)}"${attrs}>${o.yes||'Yes'}</button></div></div>`, {cls:'gd-confirmmodal'});
}
ACTIONS.guideyes=()=>{ const c=RT.guideConfirm; RT.guideConfirm=null; closeModal(); if(c&&c.onYes){ try{ c.onYes(); }catch(e){ console.error('guide confirm:', e&&e.stack||e); } } };
ACTIONS.guideno=()=>{ const c=RT.guideConfirm; RT.guideConfirm=null; closeModal(); if(c&&c.onNo){ try{ c.onNo(); }catch(e){ console.error('guide confirm:', e&&e.stack||e); } } };
// the alerts module notes a release at the first click (so no "he is gone" letter follows); a cancelled release is forgotten again
function unrelease(fid){ try{ if(Alerts._al&&Alerts._al.released) delete Alerts._al.released[fid]; }catch(e){} }
ACTIONS.guidetips=()=>{ resetTips(); try{ if(Alerts.whisper) Alerts.whisper('The Morshed will point things out again, the first time you meet each one.'); }catch(e){} };

/* ---------------- Settings ▸ Help: the keys ---------------- */
const KEYS=[ ['Space','pause / play'], ['1 2 3','day speed (in the hall)'], ['J','the Journal'], ['K','the Haft Khan'], ['L','the Ledger (the Daftar)'],
  ['Enter','answer a summons'], ['Esc','close a panel, a letter or a tip'], ['Q W E','the Morshed’s calls, in a trial of the Haft Khan'] ];
function keysHTML(){
  const rows=KEYS.map(([k,w])=>`<span>${String(k).split(' ').map(x=>`<kbd>${esc(x)}</kbd>`).join('')} ${esc(w)}</span>`).join('');
  return `<div class="gd-keys">${rows}</div><div class="muted">Keys wait while you type in a box. On a touch screen, press and hold wherever the game says right-click.</div>`;
}

/* ---------------- touch: press-and-hold = right-click; drag a man with a finger ---------------- */
const LP={ timer:0, x:0, y:0, el:null, fired:false, firedAt:-1e9 };
const LP_SEL='#doll, #alertstack .al-row, #alertstack .al-letter, #cv';
function lpCancel(){ if(LP.timer){ clearTimeout(LP.timer); LP.timer=0; } }
function lpFire(){                                   // UI timing only (a real-time hold), never gameplay
  LP.timer=0; const el=LP.el; if(!el||!el.isConnected) return;
  LP.fired=true; LP.firedAt=now();
  try{ const ev=new MouseEvent('contextmenu',{bubbles:true, cancelable:true, view:window, clientX:LP.x, clientY:LP.y, button:2, buttons:2}); ev._gdHold=true; el.dispatchEvent(ev); }catch(e){ oops('hold', e); }
  try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){}
}
document.addEventListener('touchstart', e=>{
  lpCancel(); LP.fired=false;
  if(!e.touches||e.touches.length!==1) return;
  const t=e.touches[0], el=e.target&&e.target.closest? e.target.closest(LP_SEL) : null;
  if(!el||(el.id==='cv'&&RT.mode!=='ludus')) return;
  LP.el=el; LP.x=t.clientX; LP.y=t.clientY; LP.timer=setTimeout(lpFire, 450);
}, {passive:true});
document.addEventListener('touchmove', e=>{ if(!LP.timer||!e.touches||!e.touches[0]) return; const t=e.touches[0];
  if(Math.abs(t.clientX-LP.x)+Math.abs(t.clientY-LP.y)>12) lpCancel(); }, {passive:true});
document.addEventListener('touchend', e=>{ lpCancel(); if(LP.fired){ LP.fired=false; if(e.cancelable) e.preventDefault(); } }, {passive:false});   // no click after a hold
document.addEventListener('touchcancel', ()=>{ lpCancel(); LP.fired=false; }, {passive:true});
// ...nor from the browser's own click, when the held element has gone (a letter folded away) and touchend never reached us
window.addEventListener('click', e=>{ if(e.isTrusted&&now()-LP.firedAt<700){ e.preventDefault(); e.stopImmediatePropagation(); } }, true);
window.addEventListener('contextmenu', e=>{
  if(e._gdHold) return;
  if(now()-LP.firedAt<1200){ e.preventDefault(); e.stopImmediatePropagation(); return; }   // our hold already answered: no second one
  if(LP.timer) lpCancel();                                                                // the browser was quicker: its event goes through
  const t=e.target&&e.target.closest? e.target.closest('#cv') : null;
  if(t) e.preventDefault();                                                               // no "save image" menu over the hall
}, true);
// a finger on a man in the hall acts as the mouse (press, drag to another post, release); elsewhere the page scrolls as usual
const TD={ on:false };
function mouseFrom(type, t, target){
  try{ (target||cv).dispatchEvent(new MouseEvent(type,{bubbles:true, cancelable:true, view:window, clientX:t.clientX, clientY:t.clientY, button:0, buttons:type==='mouseup'?0:1})); }catch(e){ oops('touch', e); }
}
if(typeof cv!=='undefined'&&cv&&cv.addEventListener){
  cv.addEventListener('touchstart', e=>{
    if(RT.mode!=='ludus'||RT.modal||RT.panel||!e.touches||e.touches.length!==1) return;
    const t=e.touches[0]; let f=null; try{ f=fighterAt(canvasPos(t)); }catch(err){ f=null; }
    if(!f) return;
    if(e.cancelable) e.preventDefault();
    TD.on=true; mouseFrom('mousemove', t); mouseFrom('mousedown', t);
  }, {passive:false});
  cv.addEventListener('touchmove', e=>{ if(!TD.on||!e.touches||!e.touches[0]) return; if(e.cancelable) e.preventDefault(); mouseFrom('mousemove', e.touches[0]); }, {passive:false});
  cv.addEventListener('touchend', e=>{
    if(!TD.on) return; TD.on=false; if(e.cancelable) e.preventDefault();
    const t=(e.changedTouches&&e.changedTouches[0])||{clientX:LP.x, clientY:LP.y};
    mouseFrom('mouseup', t);
    try{ const hl=$('hoverlabel'); if(hl) hl.style.display='none'; RT.hoverFid=null; RT.hoverB=null; }catch(err){}
  }, {passive:false});
  cv.addEventListener('touchcancel', ()=>{ if(!TD.on) return; TD.on=false; RT.press=null; RT.drag=null; }, {passive:true});
}

/* ---------------- hooks ---------------- */
HOOKS.newGame.push(s=>{
  s.guide=fresh();
  let done=false; try{ done=!!Store.get('persia_tutdone'); }catch(e){}
  s.guide.intro=done? '' : 'pending';
  G.queue=[]; G.pulse={}; G.pulseWant={}; G.lastClose=-1e9;
  if(typeof Coach!=='undefined'&&Coach.active&&Coach.mode==='tip') Coach.got();
});
HOOKS.load.push(s=>{
  const fromOld=!s.guide;                             // a save from before the guide existed: that player already had every button
  const g=gs();
  if(g.intro==='pending'&&s.day>1) g.intro='';
  G.quiet=true;                                       // a returning save: whatever is already due is simply there, no fanfare
  try{ for(const k of ['builders','haftkhan']){ if(!g.un[k]&&(fromOld||due(k))) doUnlock(k,true); } }catch(e){ oops('load', e); }
  G.quiet=false;
  G.queue=[]; G.pulse={}; G.pulseWant={};
});
HOOKS.fightStart.push(F=>{ if(S&&F&&F.cfg&&F.cfg.kind==='games'){ const g=gs(); if(!g.games) g.games=S.day; } });

return {
  unlocked, unlock, push, seen, mark, resetTips, confirm:confirmBox, unrelease, keys:KEYS, keysHTML,
  closed(){ G.lastClose=now(); },
  introDone(){ const g=gs(); if(g){ g.intro='done'; g.day=S.day; } G.lastClose=now(); },
  get log(){ return G.log; },
  _G:G, _tips:TIPS,
};
})();
