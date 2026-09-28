'use strict';
/* ============================================================
   STATE — fighters with gear pieces & classes
   ============================================================ */
const SKINS=['#F0C8A0','#E2B488','#C99868','#B07F4F','#8F6238','#6F4A28'];
const TUNICS=['#2B4C8C','#A4502E','#2FA7A0','#7A3060','#3F7044','#B7842B','#5A4632'];
const HAIRS=['#1A120B','#3A2415','#101418','#4A3320'];
const TIERC=[null,'#8a5e34','#C2873C','#A8B0BC','#E8C84A'];          // leather bronze iron gilded
const TIERD=[null,'#5e3f22','#8f6128','#6e7682','#b8961f'];          // dark edges
const PIECES=['helmet','shoulderR','shoulderL','chest','shinR','shinL','weapon','shield'];

function newGear(){ return {helmet:0,shoulderR:0,shoulderL:0,chest:0,shinR:0,shinL:0,weapon:0,shield:0}; }
function newFighter(o){
  o=o||{};
  const base=o.base||5;
  const v=()=>clamp(base+RI(-2,3),2,16);
  const f={
    id:uid(), name:o.name||RP(C.names),
    skin:RI(0,SKINS.length-1), tunic:RI(0,TUNICS.length-1), hair:RI(0,HAIRS.length-1), beard:RI(0,2),
    cls:o.cls||'pahlevan',
    stats:{zur:v(),tab:v(),charkh:v(),fan:v(),del:clamp(8+RI(-2,4),3,16)},
    caps:{}, fame:0, kills:0, wins:0, losses:0,
    traits:[], epithet:'',
    hp:0, wound:0, wcond:100,
    gear:newGear(),
    training:'idle', post:-1, benched:0, dead:false, fledHouse:false,
    treatedDay:0,
    origin:o.origin||'village', freedman:o.freed||false, indentured:false
  };
  for(const k of ['zur','tab','charkh','fan']) f.caps[k]=clamp(Math.max(f.stats[k]+RI(1,5),9+RI(0,8))+(o.capB||0),9,20);
  const pool=Object.keys(C.traits);
  f.traits.push(RP(pool));
  if(RC(.35)){ const t=RP(pool); if(!f.traits.includes(t)) f.traits.push(t); }
  if(f.traits.includes('gentle')) f.caps.zur=Math.min(20,f.caps.zur+2);
  f.hp=maxHp(f);
  runHooks('newFighter', f, o);
  return f;
}
function maxHp(f){ return Math.round(70+(f.stats.zur+f.stats.tab)*3.4); }
function gearSum(f){ const g=f.gear; return g.helmet+g.shoulderR+g.shoulderL+g.chest+g.shinR+g.shinL; }
function armorRed(f){ const g=f.gear; return clamp(g.chest*1.4 + (g.shoulderR+g.shoulderL)*0.45 + (g.shinR+g.shinL)*0.4, 0, 10); }
function fpow(f){ return f.stats.zur+f.stats.tab+f.stats.charkh+f.stats.fan + f.gear.weapon*2 + gearSum(f)*0.6 + (B.classes[f.cls].shield?f.gear.shield:0); }
function fit(f){ return !f.dead && f.wound<=0 && f.hp>maxHp(f)*0.35 && (!f.benched||f.benched<S.day); }
function wound(f, hpLoss){
  f.hp=Math.max(5,f.hp-(hpLoss||15));
  f.wound=Math.max(f.wound, RI(2,4)+(f.traits.includes('glassbones')?2:0));
  log(`${f.name} is wounded (${f.wound} days to heal).`);
  if(RT.mode==='ludus') firstTip('wound','A man can get hurt in training. Wounds heal over days — hire the Hakim here to speed it, or pay "Treat" in his sheet.', {canvas:[272,100,50,50]});
}
// a name nobody in the house (or at the caravanserai) already carries
function freshName(name, extra){
  const taken=new Set([...(S&&S.roster||[]), ...(S&&S.candidates||[]).map(c=>c.f), ...(extra||[])].filter(Boolean).map(f=>f.name));
  if(!taken.has(name)) return name;
  const free=C.names.filter(n=>!taken.has(n));
  return free.length ? RP(free) : name;
}
function genCandidate(){
  // a house of greater rank draws better men: hero chance 10/20/30/40% and a little more raw strength
  const rank=Econ.houseRank().idx, ec=B.econ||{};
  const hero=C.recruitKinds.find(k=>k.k==='hero'), others=C.recruitKinds.filter(k=>k.k!=='hero');
  const hc=ec.heroChance?ec.heroChance[Math.min(rank,ec.heroChance.length-1)]:0.17;
  const kind=(hero&&RC(hc))||!others.length ? (hero||RP(C.recruitKinds)) : RP(others);
  const f=newFighter({base:kind.base+rank*(ec.rankRecruitBase||0), capB:kind.capB, origin:kind.k, cls:kind.cls});
  if(kind.k==='gada') f.name='Vikrama'; else f.name=freshName(f.name);
  return { f, kind:kind.k, kindName:kind.n, price:RI(kind.price[0],kind.price[1]), story:RP(kind.story), hidden: kind.k!=='hero' };
}
function genOppFighter(tier, name, houseCol){
  const f=newFighter({base:3+tier*1.6, name, cls: RC(.55)?'pahlevan':(RC(.5)?'dotigh':'kamandgir')});
  f.houseCol=houseCol||'#3A2B22';
  const t=g=>clamp(Math.floor(tier/2)+g,0,4);
  f.gear.weapon=t(RI(-1,1)); f.gear.chest=t(RI(-1,1)); f.gear.helmet=t(RI(-2,1));
  f.gear.shoulderR=f.gear.shoulderL=t(RI(-2,0)); f.gear.shinR=f.gear.shinL=t(RI(-2,0));
  if(B.classes[f.cls].shield) f.gear.shield=t(RI(-1,1));
  return f;
}
/* ---- save / load ---- */
const Store=(function(){ let mem={},ok=false; try{ localStorage.setItem('p3t','1'); localStorage.removeItem('p3t'); ok=true; }catch(e){}
  return { get:k=>{ if(ok){try{return localStorage.getItem(k);}catch(e){}} return mem[k]||null; },
           set:(k,v)=>{ if(ok){try{localStorage.setItem(k,v);return;}catch(e){}} mem[k]=v; },
           del:k=>{ if(ok){try{localStorage.removeItem(k);return;}catch(e){}} delete mem[k]; }, ok };
})();
function save(){ if(S) Store.set('persia_rt3', JSON.stringify(S)); }
function load(){ const r=Store.get('persia_rt3'); if(!r) return false;
  try{ const d=JSON.parse(r); if(d&&d.v===3){ S=d; if(!S.owned) S.owned=S.blessings?S.blessings.slice():[]; if(!S.tipsSeen) S.tipsSeen={}; runHooks('load', S); return true; } }catch(e){ console.error('load failed:', e); } return false; }

function newGame(houseName, diff){
  const seed=Math.floor(rnd()*1e9);
  S={
    v:3, rng:seed>>>0, seed,
    house: houseName||'House of Piruz', diff: diff||'pahlevan',
    day:1, t:0, speed:1,
    darics:B.startDarics, food:B.startFood, water:B.startWater,
    farr:8, favor:{satrap:0},
    roster:[], candidates:[], candDay:0,
    staff:{ morshed:{hired:true,lvl:1}, hakim:{hired:false,lvl:1}, kaveh:{hired:false,lvl:1}, ashpaz:{hired:false,lvl:1} },
    blessings:[], owned:[], nextGamesDay:0, gamesInfo:null,
    pitDay:0, taxDue:B.taxEvery, defaults:0,
    mercies:0, killsOrdered:0,
    log:[], flags:{}, tipsSeen:{}, ending:null, finaleStage:0, finaleChampion:null, finaleWon:false,
    stats:{wins:0,losses:0,fights:0}
  };
  if((houseName||'').trim()==='House of Strength'){ S.flags.humbleName=true; }
  if(diff==='story'){ S.darics+=80; }
  if(diff==='legend'){ S.darics-=60; }
  const a=newFighter({base:6,cls:'pahlevan'}); a.gear.weapon=1;
  const b=newFighter({base:5,cls:'pahlevan'}); b.name=freshName(b.name,[a]);
  S.roster.push(a,b);
  assignPosts();
  refreshCandidates();
  scheduleNextGames();
  log(`Day 1. The deed of the late Pahlevan Piruz is yours — and so is his debt. The Satrap's tax falls every ${B.taxEvery} days. The Grand Tournament of Nowruz: day ${B.YEAR_DAYS}.`);
  runHooks('newGame', S);
  save();
}
function log(t){ if(!S)return; S.log.push({d:S.day,t}); if(S.log.length>200)S.log.splice(0,S.log.length-200); }
function toast(t){ const w=$('toasts'); const d=document.createElement('div'); d.className='toast'; d.textContent=t; w.appendChild(d);
  setTimeout(()=>{d.style.opacity='0'; d.style.transition='opacity .4s'; setTimeout(()=>d.remove(),420);},2600); }
function refreshCandidates(){
  S.candidates=[]; const n=RI(2,3);
  for(let i=0;i<n;i++) S.candidates.push(genCandidate());
  S.candDay=S.day;
  Econ.ensureVolunteer(true);     // recruit floor: fewer than 2 fit men → a free volunteer waits (js/12-economy.js)
}
function scheduleNextGames(){
  // never on a tax day or a khan's first day (shifted ±1); opponents follow the gentle hidden "heat"
  const day=Econ.gamesDayClear(S.day + RI(B.gamesGapMin,B.gamesGapMax));
  if(day>=B.YEAR_DAYS-2){ S.nextGamesDay=0; return; }
  const house=RP(C.rivalHouses);
  const t=Econ.gamesTier(S.day);
  const n = S.day>30&&RC(.4) ? 2 : 1;
  const opps=[];
  for(let i=0;i<n;i++) opps.push(genOppFighter(t.tier+(R()*.6-.3), RP(house.fighters)+(i?' the Younger':''), house.col));
  S.nextGamesDay=day;
  S.gamesInfo={ day, houseId:house.id, houseName:house.n, boss:house.boss, col:house.col,
    opps, n, purse:Econ.gamesPurse(t.baseTier), type: RC(.35)&&S.day>15 ? 'blood':'honor' };
}
/* ---- gear upgrades (the right-click ritual) ---- */
function upgradePiece(f, piece){
  if(!f||f.dead) return;
  if(piece==='shield' && !B.classes[f.cls].shield){ toast('The '+B.classes[f.cls].n+' school carries no shield.'); return; }
  const cur=f.gear[piece];
  if(cur>=4){ toast('Gilded already — Kaveh himself could do no more.'); return; }
  if(cur>=3 && !S.staff.kaveh.hired){ toast('Only Ahangar Kaveh can work the gilded tier. Hire him at the forge.'); return; }
  let cost=B.gearCost[cur];
  if(S.flags.cheapSteel) cost=Math.ceil(cost/2);
  if(S.darics<cost){ toast(`Not enough darics (${cost} needed).`); return; }
  S.darics-=cost;
  f.gear[piece]=cur+1;
  AU.sfx('hammer'); if(cur+1===4) AU.sfx('bell');
  Coach.notify('upgear');
  syncBars();
}
