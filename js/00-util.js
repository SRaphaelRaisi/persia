'use strict';
/* ============================================================
   UTILS & RNG
   ============================================================ */
let S = null;
const RT = { mode:'title', panel:null, modal:null, sprites:[], fight:null, lastTs:0, dayFlash:0,
  drag:null, press:null, gateTab:'serai', queue:[], ludusFx:[], tut:null, warnFlash:0 };
function mulberry(a){ a=(a+0x6D2B79F5)|0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return {s:a, v:((t^(t>>>14))>>>0)/4294967296}; }
function R(){ if(!S) return Math.random(); const r=mulberry(S.rng); S.rng=r.s; return r.v; }
function RI(a,b){ return a+Math.floor(R()*(b-a+1)); }
function RP(arr){ return arr[Math.floor(R()*arr.length)]; }
function RC(p){ return R()<p; }
function rnd(){ return Math.random(); }
function rndi(a,b){ return a+Math.floor(rnd()*(b-a+1)); }
function rndp(arr){ return arr[Math.floor(rnd()*arr.length)]; }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function lerp(a,b,t){ return a+(b-a)*t; }
function dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function uid(){ return 'f'+Math.floor(rnd()*1e9).toString(36); }
const $=id=>document.getElementById(id);

/* ---- extension points: feature modules register here instead of editing core functions ----
   Each hook is a list of functions. runHooks() calls all of them (errors are logged, never thrown);
   firstHook() returns the first truthy result (used for "override" hooks like boss AI / boss sprites). */
const HOOKS = {
  newGame:[],           // (S)                         after a new game's state is built, before first save
  load:[],              // (S)                         after a save is loaded — migrate old saves here
  newFighter:[],        // (f, opts)                   after a fighter object is created
  dayStart:[],          // (ctx{alive})                start of endOfDay, after S.day++
  dayEnd:[],            // (ctx{alive,starved})        end of endOfDay, before loss checks/save
  frame:[],             // (dt)                        every ludus frame (logic)
  drawLudusOverlay:[],  // ()                          after ludus sprites are drawn
  fighterPanel:[],      // (f) => html                 extra sections in the fighter sheet
  fighterPanelWire:[],  // (f)                         after the fighter sheet is in the DOM
  topbar:[],            // () => html                  extra items in the top bar
  actionBar:[],         // () => html                  extra buttons in the bottom action bar
  fightStart:[],        // (F)                         after a fight object is created
  combatantInit:[],     // (c, f, side)                after a combatant is built
  combatantAI:[],       // (c, F, sim) => true         return true to take over this combatant's AI this frame
  modifyHit:[],         // (hc{F,a,t,dmg,crit})        mutate hc.dmg / hc.crit before damage is applied
  afterHit:[],          // (hc)                        after damage is applied
  fightEnd:[],          // (F, playerWon)              the moment a fight ends
  fightResult:[],       // (F, lines, won)             push extra html lines into the result summary
  drawCombatant:[],     // (c, pose) => true           return true if you drew this combatant yourself
  staffPanel:[],        // (staffKey) => html          extra sections in a staff member's panel (morshed/hakim/kaveh/ashpaz)
  settingsPanel:[],     // () => html                  extra sections in the Settings panel
  drawArenaBackdrop:[], // (F) => true                 arena: replace the stands & sand with your own scene (khan wildernesses)
  drawArenaGround:[],   // (F)                         arena: after the floor, before fighters (telegraph markers, props)
  drawArenaOverlay:[],  // (F)                         arena: after fighters & particles (storms, vision masks, boss HUD)
};
const ACTIONS = {};     // data-a="name" -> fn(el, dataset)   (handled after the built-in actions)
const GATE_TABS = [];   // extra Gate tabs: {key, label, render: () => html}
/* ---- cross-module namespaces (see docs/ARCHITECTURE.md) ----
   Declared here with safe fallbacks so any feature module can be absent. The OWNING module fills
   them in with Object.assign(NS, {...}) — never redeclare these names (that is a SyntaxError). */
const SPRITES = {};     // kind -> (x, y, opts) => void          owner: graphics
const FX = {            //                                         owner: graphics
  shake(){}, hitstop(){}, flash(){}, burst(){},
  float(x,y,text,kind){ if(RT.fight && typeof fFloat==='function') fFloat(x,y,text); else if(typeof ludusFloat==='function') ludusFloat(x,y,text); },
  text(str,x,y,o){ o=o||{}; CTX.font=(o.size||10)+'px VT323'; CTX.fillStyle=o.col||'#F6ECC9';
    const w=CTX.measureText(str).width; const ax=o.align==='center'?x-w/2:o.align==='right'?x-w:x; CTX.fillText(str,Math.round(ax),Math.round(y)); },
};
const Ledger = { add(){}, summary(){ return {income:{},expense:{},net:0,perDay:0}; }, runway(){ return {coin:99,food:99,water:99}; } };  // owner: economy
const Econ = {          //                                         owner: economy
  dailyBurn(){ return 0; }, forecast(){ return []; },
  houseRank(){ return {idx:0, name:'Unknown', purseMult:1}; },
  earn(cat,amt,note){ S.darics+=amt; Ledger.add(cat,amt,note); },
  spend(cat,amt,note){ S.darics-=amt; Ledger.add(cat,-amt,note); },
};
const Alerts = {        //                                         owner: alerts
  define(){}, refresh(){}, journal(text){ if(typeof log==='function') log(text); },
  farman(o){ if(o && typeof toast==='function') toast(o.title||o.body||''); },
  mustAnswer(label, fn){ if(fn) fn(); },
};
const Prog = {          //                                         owner: progression
  awardXP(){}, rankOf(){ return {idx:0, name:'Nowcheh'}; }, hasPerk(){ return false; }, level(){ return 1; },
};
const Campaign = {      //                                         owner: campaign
  state(){ return null; }, startBossFight(){ return false; },
};
const Bosses = {        //                                         owner: bosses
  defs:{},              // khanKey -> boss definition (see docs/SYSTEMS.md)
  start(){ return false; },   // (khanKey, partyFighters[], opts) -> true if a boss fight began
};
function runHooks(name, ...args){ const out=[]; for(const fn of (HOOKS[name]||[])){ try{ out.push(fn(...args)); }catch(e){ console.error('hook '+name+':', e && e.stack || e); } } return out; }
function firstHook(name, ...args){ for(const fn of (HOOKS[name]||[])){ try{ const r=fn(...args); if(r) return r; }catch(e){ console.error('hook '+name+':', e && e.stack || e); } } return null; }
