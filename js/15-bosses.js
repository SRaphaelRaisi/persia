'use strict';
/* ============================================================
   15-bosses — the seven trials of the Haft Khan as telegraphed boss fights.
   Owner: bosses workstream (docs/SYSTEMS.md "Bosses"). Plugs in through hooks only:
     combatantInit · fightStart · combatantAI · modifyHit · afterHit · drawArenaGround · drawCombatant ·
     drawArenaOverlay · fightEnd · fightResult · actionBar, plus ACTIONS.bosscall and SPRITES['boss:<key>'].
   Every move: ANTICIPATION (≥600 ms — a marked zone on the sand, a sound and an intent icon over the head)
            → STRIKE → RECOVERY (the punish window: the boss takes +25%).
   All timing runs on the fight clock (F.t / sim ms) — never setTimeout.
   Public: Bosses.defs[key], Bosses.start(key, party, opts), Bosses.state(), Bosses.lastOutcome.
   ============================================================ */
Object.assign(B, { bosses: {
  diffHp: { story:0.8, pahlevan:1, legend:1.25 },
  // per-khan tuning measured against real houses (balance autopilot saves at each window): boss & add health, boss damage
  // measured 2026-09-28 against rested parties from typical autopilot houses (champion ~8-10 avg stats, leather/bronze kit):
  // lion 7/8, owlad 2/4 with the first pass; the rest adjusted toward ~80/65/55/55/50/45/40 %. Thriving houses clear them all.
  tune: { lion:{hp:0.8,dmg:0.85}, thirst:{hp:0.6,dmg:0.75}, azhdaha:{hp:0.38,dmg:0.7}, peri:{hp:0.45,dmg:0.7}, owlad:{hp:0.48,dmg:0.75}, arzhang:{hp:0.56,dmg:0.78}, whitediv:{hp:0.4,dmg:0.7} },
  minTell: 600,            // no anticipation is ever shorter than this (fight-clock ms)
  introMs: 1700,
  recoverMul: 1.25,        // damage taken by a boss in its recovery (punish) window
  halaMul: 1.5, halaMs: 2000,
  charges: 2, chargesMaster: 3,
  read:  { base:0.15, charkh:0.03, fan:0.01, min:0.15, max:0.8, darkPen:0.12 },   // chance to read a heavy tell
  brace: { minShield:2, base:0.2, perTier:0.1, fan:0.01, dmgMul:0.3 },              // bronze+ shield braces blockable blows
  light: { dodgeBase:0.05, dodgePer:0.02, dodgeMin:0.03, dodgeMax:0.3, blockBase:0.18, blockPerTier:0.05, blockMul:0.4 },
  armorVsBoss: 0.5, shieldVsBoss: 0.3,     // how much of a man's armour counts against a monster's blow
  ropedMul: 1.1,                           // damage bonus vs a roped boss or add (the core gives +30% vs roped men)
  lion:    { hp:260, armor:1, speed:0.05, charkh:12, gap:[550,1050], claw:[7,10], clawTell:600, clawRec:350,
             pounce:22, pounceTell:1200, pounceTellFury:900, pounceKd:800, pounceRec:1500, braceStun:1200,
             hideEvery:20000, hideMs:3000, hideTell:900, fury:0.4, furyCd:0.7, hesitateDel:8, hesitateMs:1000 },
  thirst:  { hp:800, armor:1, speed:0.036, charkh:10, gap:[400,850], rake:[7,10], rakeTell:600, rakeRec:350,
             lunge:15, lungeTell:1000, lungeRec:900, lungeLen:64,
             thirstAt:20000, skinMs:15000, maxSkins:3, drain:3.0, drainTab:0.025, staMul:0.5,
             mirageAt:[0.66,0.33], copies:2, copyHit:3, copyLife:14000, insightBase:0.33, insightFan:0.03,
             springAfter:20000, springHalf:0.5, springHeal:3, springMs:16000, quenchMs:20000 },
  azhdaha: { hp:1300, armor:6, pierce:2, speed:0.032, charkh:6, gap:[450,900], readPen:0.05, bite:[14,18], biteTell:700, biteRec:450,
             tail:16, tailTell:900, tailRec:500, vanishEvery:12000, hideMs:3500, eruptTell:1400, erupt:32, eruptRec:1200,
             venomTell:1500, venomHit:10, poisonDps:4, poisonMs:6000, bellyMs:2000, bellyMul:1.6,
             swallowTell:1000, swallowDrain:0.05, swallowFree:70, swallowMax:8000, swallowEvery:15000, rage:0.5,
             ropeMul:0.5, ropeOut:0.45 },
  peri:    { hp:760, armor:2, speed:0.03, charkh:12, gap:[450,900], veilMul:0.5, healPct:0.008, songEvery:3, veilMaxMs:30000,
             lash:[9,12], lashTell:700, lashRec:400, songTell:1500, songRec:800, charmMs:5000, charmMul:0.5, resistDel:0.04,
             claw:[11,15], clawTell:600, clawRec:300, shriek:18, shriekTell:900, shriekR:55, leap:22, leapTell:800, ropeMulTrue:0.6 },
  owlad:   { hp:900, armor:2, speed:0.032, charkh:15, gap:[400,800], readPen:0.08, cut:[14,18], cutTell:650, cutRec:350,
             lassoTell:800, lassoRoot:2000, riderHp:275, riderArmor:2, riderSpeed:0.05, charge:26, chargeTell:1200,
             chargeSpeed:0.3, chargeEvery:[5000,7500], windedMs:1800, challengeFirst:3000, challengeEvery:28000,
             challengeMs:18000, challengeMul:0.5, yieldAt:0.2 },
  arzhang: { hp:1900, armor:2, speed:0.028, charkh:8, gap:[450,850], readPen:0.15, club:[26,34], clubTell:1000, clubRec:700,
             roarTell:1400, roarR:120, roarEvery:12000, fearDel:12, fearMs:2000, throwTell:1200, throwDmg:36,
             throwStun:1000, throwDist:40, noonCycle:30000, noonStart:15000, noonMs:10000, noonSlow:0.7, noonMul:1.25,
             addsAt:[0.75,0.5,0.25], addHp:70, addMax:3, addHeal:0.04, addClaw:[9,12], execAt:0.12, sistanMs:10000 },
  whitediv:{ hp:1880, armor:2, speed:0.028, charkh:6, gap:[500,1000], readPen:0.1, slam:39, slamTell:1300, slamTellRage:1000,
             slamRec:1100, slamR:26, sweep:26, sweepTell:900, sweepTellRage:700, sweepRec:600,
             storm:0.66, rage:0.33, stormMul:0.75, boulderEvery:4000, boulderTell:1200, boulderN:[4,6], boulderR:14,
             boulderDmg:26, boulderHelm:4, sleepMs:8000, sleepMul:1.5, rageSpeed:1.3, rageGap:0.7,
             grabTell:900, grabDrain:0.06, grabFree:80, grabMax:6000, grabEvery:12000 },
}});

(function(){
const BZ=B.bosses, DEFS=Bosses.defs, PI=Math.PI, TAU=Math.PI*2;
let PEND=null;          // {key, diff, opts} while beginFight builds the combatants (combatantInit runs before RT.fight exists)

/* =================================================================================================
   SMALL HELPERS
   ================================================================================================= */
const _lc={};
function lighten(hex,f){ const k=hex+f; if(_lc[k]) return _lc[k]; if(typeof hex!=='string'||hex[0]!=='#'||hex.length!==7) return hex;
  const n=parseInt(hex.slice(1),16), m=v=>Math.round(v+(255-v)*f);
  return (_lc[k]='rgb('+m(n>>16)+','+m((n>>8)&255)+','+m(n&255)+')'); }
function rgba(rgb,a){ return 'rgba('+rgb+','+clamp(a,0,1).toFixed(3)+')'; }
function painter(x,y,dir,o){ x=Math.round(x); y=Math.round(y); const fl=!!(o&&o.flash>0);
  return (ox,oy,w,h,col)=>{ if(w<=0||h<=0) return; px(dir>0?x+ox:x-ox-w, y+oy, w, h, fl?lighten(col,0.6):col); }; }
function pxEll(cx,cy,rx,ry,col){ ry=Math.max(1,Math.round(ry)); for(let dy=-ry;dy<=ry;dy++){ const hw=Math.round(rx*Math.sqrt(Math.max(0,1-dy*dy/(ry*ry)))); if(hw>0) px(Math.round(cx)-hw,Math.round(cy)+dy,hw*2,1,col); } }
function shadowAt(x,y,rx,a){ CTX.fillStyle='rgba(20,12,6,'+(a==null?0.32:a)+')'; CTX.beginPath(); CTX.ellipse(Math.round(x),Math.round(y),rx,Math.max(2,rx*0.3),0,0,TAU); CTX.fill(); }
let SAYHUD=false;
function hud(fn){ SAYHUD=true; try{ if(typeof onHud==='function') onHud(fn); else fn(); } finally { SAYHUD=false; } }   // screen-fixed: not moved by the arena camera
function say(s,x,y,o){ o=Object.assign({world:!SAYHUD},o||{}); const sh=Object.assign({},o,{col:'#1E1410'}); FX.text(s,x+1,y+1,sh); FX.text(s,x,y,o); }
function hash(i){ const s=Math.sin(i*12.9898+78.233)*43758.5453; return s-Math.floor(s); }
function RR(a,b){ return a+R()*(b-a); }
function pick(arr){ return arr&&arr.length?arr[Math.floor(R()*arr.length)]:null; }
function live(c){ return !!c && !c.dead && !c.yielded && !c.gone; }
function heroes(F){ return F.all.filter(c=>c.side==='L'&&live(c)); }
function freeHeroes(F){ return heroes(F).filter(c=>!(c.bfx&&c.bfx.held)); }
function foesUp(F){ return F.all.filter(c=>c.side==='R'&&live(c)&&!(c.bst&&c.bst.hidden)); }
function bfx(c){ return c.bfx||(c.bfx={kd:0,fear:0,charm:0,hes:0,held:null,react:null,psn:0,psnDps:0,quench:0,kb:null,steel:0,insight:false,dotAcc:0,healAcc:0}); }
function arenaClamp(c){ c.x=clamp(c.x,64,416); c.y=clamp(c.y,150,245); }
function stepTo(c,x,y,spd,sim){ const dx=x-c.x, dy=y-c.y, d=Math.hypot(dx,dy); if(d<0.6) return true;
  const s=Math.min(d,spd*sim); c.x+=dx/d*s; c.y+=dy/d*s; arenaClamp(c); if(Math.abs(dx)>1) c.dir=dx>0?1:-1; return d-s<0.6; }
function gdir(ax,ay,bx,by){ return Math.atan2((by-ay)/0.55,(bx-ax)); }        // heading on the ground plane
function nearestTo(p,list){ let b=null,bd=1e9; for(const o of list){ const d=dist(p,o); if(d<bd){ bd=d; b=o; } } return b; }
// threat: bosses remember who hurts them (decays), and their quick blows go to the angriest grudge within reach
function threatTarget(c,F,reach){ const hs=freeHeroes(F); if(!hs.length) return null; const th=F.bs.threat||{}; let best=null, bs=-1;
  for(const h of hs){ const d=dist(h,c); if(d>(reach||60)) continue; const sc=(th[F.all.indexOf(h)]||0)+ (60-d)*0.4; if(sc>bs){ bs=sc; best=h; } }
  return best||nearestTo(c,hs); }
function lowestHp(F){ return freeHeroes(F).sort((a,b)=>a.hp/a.maxhp-b.hp/b.maxhp)[0]||null; }
function strongest(F){ let b=null,bp=-1; for(const c of freeHeroes(F)){ let p=0; try{ p=fpow(c.f); }catch(e){} if(p>bp){ bp=p; b=c; } } return b; }
function hasBless(k){ return !!(S&&S.blessings&&S.blessings.includes(k)); }
const KORD={I:'First',II:'Second',III:'Third',IV:'Fourth',V:'Fifth',VI:'Sixth',VII:'Seventh'};
function banner(F,text,sub,big){ F.bs.banner={text,sub:sub||'',t:F.t,big:!!big}; ev(F,'banner:'+text); }
function ev(F,k){ const e=F.bs.events||(F.bs.events={}); e[k]=(e[k]||0)+1; }
function faceTo(c,T){ if(T) c.dir=T.x>=c.x?1:-1; }
function regen(c,sim){ c.sta=clamp(c.sta+sim*0.006*(hasBless('rakhsh')?2:1),0,100); }

/* =================================================================================================
   TELEGRAPH ZONES (ground plane: y is depth, circles are squashed ×0.55)
   ================================================================================================= */
function mkZone(F,o){ const z=Object.assign({id:++F.bs.zid, t0:F.t, dur:BZ.minTell, col:'214,58,40', readable:true}, o); F.bs.zones.push(z); return z; }
function dropZone(F,z){ if(!z||!F.bs) return; const zs=F.bs.zones, i=zs.indexOf(z); if(i>=0) zs.splice(i,1);
  for(const c of F.all) if(c.bfx&&c.bfx.react&&c.bfx.react.z===z) c.bfx.react=null; }
function zoneProg(F,z){ const o=z.owner;
  if(o&&o.bst&&o.bst.z===z&&o.bst.mode==='windup') return clamp(o.bst.t/Math.max(1,o.bst.left),0,1);
  return clamp((F.t-z.t0)/Math.max(1,z.dur),0,1); }
function inZone(z,x,y,pad){ pad=pad||0;
  if(z.shape==='circle'||z.shape==='ring'){ const r=(z.shape==='ring'&&z.rNow!=null?z.rNow:z.r)+pad, dx=(x-z.x)/r, dy=(y-z.y)/(r*0.55); return dx*dx+dy*dy<=1; }
  if(z.shape==='cone'){ const dx=x-z.x, dy=(y-z.y)/0.55, d=Math.hypot(dx,dy); if(d>z.r+pad) return false; if(d<7) return true;
    let a=Math.atan2(dy,dx)-z.dir; a=Math.atan2(Math.sin(a),Math.cos(a)); return Math.abs(a)<=z.ang+pad/Math.max(d,1); }
  if(z.shape==='line'){ const vx=z.x2-z.x1, vy=z.y2-z.y1, L=vx*vx+vy*vy||1; const t=clamp(((x-z.x1)*vx+(y-z.y1)*vy)/L,0,1);
    return Math.hypot(x-(z.x1+vx*t), y-(z.y1+vy*t))<=z.w/2+pad; }
  return false; }
function zoneCenter(z,x,y){ if(z.shape==='line'){ const vx=z.x2-z.x1, vy=z.y2-z.y1, L=vx*vx+vy*vy||1; const t=clamp(((x-z.x1)*vx+(y-z.y1)*vy)/L,0,1); return {x:z.x1+vx*t,y:z.y1+vy*t}; } return {x:z.x,y:z.y}; }
function escapePoint(F,c,z){
  const cen=zoneCenter(z,c.x,c.y); const base=Math.atan2((c.y-cen.y)/0.55||0.001, (c.x-cen.x)||0.001);
  const zs=F.bs.zones.filter(q=>q.readable!==false);
  for(let d=10; d<=120; d+=8) for(let k=0;k<12;k++){
    const a=base+(k%2?1:-1)*Math.ceil(k/2)*(PI/6);
    const x=clamp(c.x+Math.cos(a)*d,66,414), y=clamp(c.y+Math.sin(a)*d*0.55,151,244);
    if(!zs.some(q=>inZone(q,x,y,7))) return {x,y};
  }
  return {x:c.x,y:c.y}; }

/* =================================================================================================
   READING A TELL · STRIKES · DAMAGE
   ================================================================================================= */
function readChance(c,F){ const s=c.f.stats, r=BZ.read; let p=r.base+s.charkh*r.charkh+s.fan*r.fan-((BZ[F.bs.key]&&BZ[F.bs.key].readPen)||0);
  if(F.bs.dark&&!hasBless('atar')) p-=r.darkPen; return clamp(p,r.min,r.max); }
function braceChance(c){ const b=BZ.brace; if(!c.shield||(c.shieldT||0)<b.minShield) return 0; return clamp(b.base+c.shieldT*b.perTier+c.f.stats.fan*b.fan,0,0.92); }
function canReact(c){ const b=bfx(c); return !(b.kd>0||b.charm>0||b.fear>0||b.held||c.entangled>0||b.kb); }
function rollReads(F,z,mv){
  const bs=F.bs;
  for(const c of freeHeroes(F)){
    if(!canReact(c)) continue;
    const b=bfx(c), inside=inZone(z,c.x,c.y,4), br=mv&&mv.blockable?braceChance(c):0;
    let kind='fail';
    if(bs.hazarT>F.t) kind=inside?(br>0?'brace':'evade'):'hold';
    else if(inside&&br>0&&R()<br) kind='brace';
    else if(R()<readChance(c,F)) kind=inside?'evade':'hold';
    if(inside){ bs.stats.tells++; if(kind==='evade'||kind==='brace') bs.stats.read++; }
    if(kind==='fail'&&!inside) continue;                 // unaware, but not in harm's way: the core AI keeps him
    const cur=b.react&&F.bs.zones.includes(b.react.z)?b.react.kind:null;
    if((cur==='evade'||cur==='brace')&&kind!=='evade'&&kind!=='brace') continue;   // never downgrade an active read
    if(cur==='evade'&&kind==='evade'){ b.react.dest=null; continue; }                 // already moving: re-plan around the new zone too
    b.react={kind, z, until:F.t+z.dur+2500, dest:null, delay:kind==='evade'?150+R()*150:0};
    const fy=c.y-50-(F.all.indexOf(c)%2)*7;
    if(kind==='evade'){ const bs=F&&F.bs, rk=bs&&(bs._rk&&F.t-bs._rk.t<250?bs._rk:(bs._rk={t:F.t,n:-1})); const k=rk?++rk.n:0;   // several men reading the same tell: stack the words, don't overprint
      FX.float(c.x,fy-k*9,'reads it!','info'); }
    else if(kind==='brace') FX.float(c.x,fy,'braces!','info');
  }
}
function strikeZone(F,src,z,mv,fn){
  const out=[];
  for(const c of heroes(F)){
    const b=bfx(c); if(b.held) continue;
    if(!inZone(z,c.x,c.y,2)) continue;
    const re=b.react&&F.bs.zones.includes(b.react.z)?b.react.kind:null;          // an evade/brace covers every zone he is inside
    if(re==='evade'){ FX.float(c.x,c.y-46,'dodged!','info'); F.bs.stats.dodged++; continue; }
    if(re==='brace'&&mv&&mv.blockable){ AU.sfx('clang'); fSpawnSpark(c.x,c.y); F.bs.stats.braced++; fn(c,BZ.brace.dmgMul,'brace'); out.push({c,how:'brace'}); continue; }
    fn(c,1,'hit'); out.push({c,how:'hit'});
  }
  dropZone(F,z);
  return out;
}
function lightHit(F,src,z,range,o){
  o=o||{}; const L=BZ.light, D=DEFS[F.bs.key]; let n=0;
  const bc=src.bcharkh!=null?src.bcharkh:D.charkh;
  for(const c of freeHeroes(F)){
    if(!inZone(z,c.x,c.y,2)) continue;
    const b=bfx(c), dodge=clamp(L.dodgeBase+(c.f.stats.charkh-bc)*L.dodgePer,L.dodgeMin,L.dodgeMax)+(c.cls==='dotigh'?0.05:0);
    if(b.kd<=0&&R()<dodge){ FX.float(c.x,c.y-46,'dodge!','info'); continue; }
    let mul=1;
    if(c.shield&&b.kd<=0&&R()<L.blockBase+(c.shieldT||0)*L.blockPerTier){ mul=L.blockMul; AU.sfx('clang'); fSpawnSpark(c.x,c.y); }
    hurt(F,src,c,RR(range[0],range[1])*mul,o); n++;
  }
  return n;
}
function hurt(F,src,t,raw,o){
  o=o||{}; if(!live(t)) return 0;
  if(src&&src.side==='R'&&F.bs) raw*=tuneOf(F.bs.key).dmg||1;   // per-khan damage tuning (boss & adds -> heroes)
  const hc={F, a:src, t, dmg:raw, crit:false, armor:o.pierce?0:(t.armor*BZ.armorVsBoss+(t.shield?(t.shieldT||0)*BZ.shieldVsBoss:0)), bossHit:true, kind:o.kind||'hit'};
  runHooks('modifyHit',hc);
  const dmg=Math.max(1,Math.round(hc.dmg-hc.armor));
  hc.dmg=dmg; t.hp-=dmg;
  runHooks('afterHit',hc);
  if(!o.quiet){ fSpawnBlood(t.x,t.y,Math.min(14,3+dmg/2),dmg>=20); AU.sfx(dmg>=20?'thud':'hit'); FX.float(t.x+rndi(-4,4),t.y-46,'-'+dmg,'dmg'); }
  F.crowd=clamp(F.crowd+(dmg>=20?4:1.5),0,100);
  if(dmg>=20){ FX.shake(Math.min(0.6,dmg/60)); FX.hitstop(Math.min(90,dmg*2)); }
  if(t.hp<=0) downHero(F,t,src);
  return dmg;
}
function dot(F,t,amt){ if(!live(t)||amt<=0) return; t.hp-=amt; const b=bfx(t); b.dotAcc+=amt;
  if(b.dotAcc>=4){ FX.float(t.x+rndi(-3,3),t.y-44,'-'+Math.round(b.dotAcc),'dmg'); b.dotAcc=0; }
  if(t.hp<=0) downHero(F,t); }   // poison / thirst: the beast (or the road) takes him
function downHero(F,t,src){
  t.hp=0; const b=bfx(t); b.held=null; b.kd=0; b.charm=0; b.fear=0; b.react=null; b.kb=null;
  if(F.cfg.type==='blood'){ t.dead=true; if(typeof recordKill==='function') recordKill(F,src||F.bs.boss,t); killFx(t); }
  else { t.yielded=true; t.kneel=true; FX.float(t.x,t.y-50,'carried out','info'); AU.sfx('scream'); }
}
function knock(c,fromX,fromY,px_,ms){ const a=Math.atan2(c.y-fromY,c.x-fromX||0.01); bfx(c).kb={vx:Math.cos(a)*px_/ms, vy:Math.sin(a)*px_*0.55/ms, left:ms}; }

/* =================================================================================================
   THE BOSS ENGINE — phases by HP%, weighted moves (never the same 3× running), tell → strike → recovery
   ================================================================================================= */
function setMode(c,mode,ms){ const st=c.bst; st.mode=mode; st.t=0; st.left=ms||0; }
function phaseOf(D,c){ let p=0; for(let i=1;i<D.phases.length;i++) if(c.hp<=c.maxhp*D.phases[i].at) p=i; return Math.max(p,c.bst.phase); }
function wOf(m,c,F){ const w=typeof m.w==='function'?m.w(c,F):(m.w||0); return w>0?w:0; }
function gapFor(c,F){ const D=DEFS[c.boss]; return RR(D.gap[0],D.gap[1])*(D.gapMul?D.gapMul(c,F):1); }
function endMove(c,F,ms){ const st=c.bst; st.mv=null; st.T=null; st.intent=null; st.pose=null; st.hop=0; st.belly=false; setMode(c,'gap',ms!=null?ms:gapFor(c,F)); }
function cancelMove(c,F){ const st=c.bst; if(st.z) dropZone(F,st.z); st.z=null; st.mv=null; st.intent=null; st.pose=null; st.hop=0; st.belly=false; }
function chooseMove(c,F){
  const st=c.bst, D=DEFS[c.boss];
  let avail=D.moves.filter(m=>wOf(m,c,F)>0 && !(st.hist[0]===m.id&&st.hist[1]===m.id));
  if(!avail.length) avail=D.moves.filter(m=>wOf(m,c,F)>0);
  let mv=avail.find(m=>m.force&&m.force(c,F));
  if(!mv) mv=avail.find(m=>m.every&&st.count%m.every===m.every-1);
  if(!mv){ const pool=avail.filter(m=>!m.periodic); const list=pool.length?pool:avail;         // periodic moves come only on their beat
    let tot=0; for(const m of list) tot+=wOf(m,c,F); let r=R()*tot;
    for(const m of list){ r-=wOf(m,c,F); if(r<=0){ mv=m; break; } } if(!mv) mv=list[list.length-1]; }
  if(!mv){ setMode(c,'gap',400); return; }
  st.count++; st.hist.unshift(mv.id); st.hist.length=2;
  st.mv=mv; st.T=mv.target?mv.target(c,F):threatTarget(c,F,70);
  if(!st.T&&!mv.noTarget){ st.mv=null; setMode(c,'gap',400); return; }
  st.intent=mv;
  if(mv.begin){ mv.begin(c,F,st.T); return; }
  setMode(c,'approach',0);
}
function startWindup(c,F,tellMs){
  const st=c.bst, mv=st.mv, T=st.T;
  faceTo(c,T);
  const ms=Math.max(BZ.minTell, tellMs||(typeof mv.tell==='function'?mv.tell(c,F):mv.tell)||BZ.minTell);
  setMode(c,'windup',ms); st.intent=mv; ev(F,'mv:'+mv.id);
  st.z=mv.zone?mv.zone(c,F,T):null;
  if(st.z){ st.z.owner=c; st.z.dur=ms; st.z.t0=F.t; if(mv.light){ st.z.readable=false; st.z.light=true; } }
  if(mv.sfx) AU.sfx(mv.sfx);
  if(mv.onTell) mv.onTell(c,F,T,st.z);
  if(st.z&&!mv.light&&st.z.readable!==false) rollReads(F,st.z,mv);
}
function strikeNow(c,F){
  const st=c.bst, mv=st.mv, z=st.z;
  st.intent=null;
  if(mv&&mv.strike) mv.strike(c,F,st.T,z);
  if(z) dropZone(F,z);
  if(st.z===z) st.z=null;
  if(st.mode==='windup'||st.mode==='act'){ setMode(c,'recover',mv?(typeof mv.rec==='function'?mv.rec(c,F):(mv.rec||300)):300); if(mv&&mv.onRecover) mv.onRecover(c,F); }
}
function enterPhase(c,F,p){
  const st=c.bst, D=DEFS[c.boss], ph=D.phases[p]||{};
  cancelMove(c,F); st.phase=p;
  setMode(c,'phase',ph.ms||1100);
  F.slowmo=Math.max(F.slowmo,450); FX.shake(0.45); FX.flash('#FFF6D8',90); AU.sfx(ph.sfx||'roar'); Crowd.burst(); F.crowd=clamp(F.crowd+8,0,100);
  if(ph.name) banner(F,ph.name,ph.sub);
  if(typeof AU.setIntensity==='function') AU.setIntensity(Math.min(3,1+p));
  if(D.onPhase) D.onPhase(c,F,p);
}
function stunBoss(c,F,ms,msg){ cancelMove(c,F); setMode(c,'stun',ms); c.bst.pose='stun'; FX.float(c.x,c.y-(DEFS[c.boss].height||30)-6,msg||'STUNNED!','info'); AU.sfx('clang'); Crowd.burst(); F.crowd=clamp(F.crowd+5,0,100); }
function defaultIdle(c,F,sim){ const st=c.bst, T=nearestTo(c,freeHeroes(F)); if(!T) return; faceTo(c,T);
  const d=dist(c,T); if(d>40){ stepTo(c,T.x-(T.x>=c.x?1:-1)*30,T.y,st.spd*0.7,sim); faceTo(c,T); st.walking=true; } }
function bossTick(c,F,sim){
  const st=c.bst, D=DEFS[c.boss];
  st.spd=D.speed*(D.speedMul?D.speedMul(c,F):1);
  if(st.flash>0) st.flash-=sim;
  st.walking=false;
  if(st.mode!=='intro'&&st.mode!=='phase'&&st.mode!=='sleep'&&!st.hidden){ const p=phaseOf(D,c); if(p>st.phase){ enterPhase(c,F,p); return; } }
  st.t+=sim;
  switch(st.mode){
    case 'intro': if(F.t>=F.bs.introUntil){ if(D.afterIntro) D.afterIntro(c,F); else endMove(c,F,300); } break;
    case 'gap': (D.idle||defaultIdle)(c,F,sim); if(st.t>=st.left) chooseMove(c,F); break;
    case 'approach': {
      const mv=st.mv; let T=st.T;
      if(!mv){ endMove(c,F,200); break; }
      if(T&&(!live(T)||(bfx(T).held&&!mv.heldOK))){ T=st.T=mv.target?mv.target(c,F):nearestTo(c,freeHeroes(F)); if(!T&&!mv.noTarget){ endMove(c,F,300); break; } }
      if(T){ const d=dist(c,T);
        if(mv.range!=null&&d>mv.range&&st.t<3500){ const off=Math.min(mv.range*0.7,22); stepTo(c,T.x-(T.x>=c.x?1:-1)*off,T.y,st.spd,sim); faceTo(c,T); st.walking=true; break; }
        if(mv.minRange&&d<mv.minRange&&st.t<1400){ stepTo(c,c.x-(T.x>=c.x?1:-1)*24,c.y,st.spd*0.8,sim); faceTo(c,T); st.walking=true; break; }
        if(mv.range!=null&&d>mv.range+14){ endMove(c,F,200); break; }
      }
      startWindup(c,F);
    } break;
    case 'windup': if(st.mv&&st.mv.tickTell) st.mv.tickTell(c,F,st.T,st.z,sim);
      if(st.t>=st.left){ if(st.mv&&st.mv.act){ const ms=st.mv.act(c,F); setMode(c,'act',ms); if(st.mv.onAct) st.mv.onAct(c,F,st.T,st.z); } else strikeNow(c,F); }
      break;
    case 'act': if(st.mv&&st.mv.tickAct) st.mv.tickAct(c,F,st.T,st.z,sim,clamp(st.t/Math.max(1,st.left),0,1)); if(st.t>=st.left) strikeNow(c,F); break;
    case 'recover': if(st.t>=st.left) endMove(c,F); break;
    case 'stun': if(st.t>=st.left) endMove(c,F); break;
    case 'phase': if(st.t>=st.left){ if(D.onPhaseEnd) D.onPhaseEnd(c,F,st.phase); if(st.mode==='phase') endMove(c,F,300); } break;
    default: if(D.modes&&D.modes[st.mode]) D.modes[st.mode](c,F,sim); else endMove(c,F,300);
  }
  if(D.post) D.post(c,F,sim);
}
function punishable(c){ const m=c&&c.bst&&c.bst.mode; return m==='recover'||m==='stun'||m==='winded'||m==='stagger'; }

/* =================================================================================================
   BOSS DEFINITIONS
   ================================================================================================= */
const COL={ heavy:'214,58,40', light:'235,170,70', venom:'90,200,80', charm:'230,110,210', gold:'227,185,60', fear:'200,50,50' };
function coneAt(F,c,T,r,ang,col,ox){ const dx=(ox||0)*(T&&T.x<c.x?-1:1); return mkZone(F,{shape:'cone',x:c.x+dx,y:c.y,dir:T?gdir(c.x,c.y,T.x,T.y):(c.dir>0?0:PI),ang,r,col:col||COL.light}); }
function circleAt(F,x,y,r,col,extra){ return mkZone(F,Object.assign({shape:'circle',x,y,r,col:col||COL.heavy},extra||{})); }
function aheadOf(c,T,d){ const a=gdir(c.x,c.y,T.x,T.y); return {x:clamp(c.x+Math.cos(a)*d,64,416), y:clamp(c.y+Math.sin(a)*d*0.55,150,245)}; }

/* ---------------- KHAN I — the Man-Eater of the Reeds ---------------- */
const LION=BZ.lion;
const lionPounce={ id:'pounce', name:'Pounce', icon:'pounce', danger:2, every:3, blockable:true, range:120, minRange:34,
  w:()=>1, periodic:true, target:(c,F)=>lowestHp(F),
  tell:(c)=>c.bst.phase?LION.pounceTellFury:LION.pounceTell, sfx:'growl',
  zone:(c,F,T)=>circleAt(F,T.x,T.y,16,COL.heavy,{arrow:c}),
  onTell:(c)=>{ c.bst.pose='crouch'; },
  act:(c)=>clamp(200+dist(c,c.bst.z||c)*1.3,220,460),
  onAct:(c,F,T,z)=>{ const st=c.bst; st.pose='leap'; st.leap={x0:c.x,y0:c.y,x1:z.x-(z.x>=c.x?1:-1)*6,y1:z.y}; AU.sfx('roar'); },
  tickAct:(c,F,T,z,sim,p)=>{ const L=c.bst.leap; c.x=lerp(L.x0,L.x1,p); c.y=lerp(L.y0,L.y1,p); c.bst.hop=Math.sin(p*PI)*(12+Math.abs(L.x1-L.x0)*0.08); },
  strike:(c,F,T,z)=>{ const st=c.bst; st.hop=0; st.pose=null; arenaClamp(c); FX.burst(z.x,z.y,'dust'); FX.shake(0.3); AU.sfx('thud');
    let braced=false;
    strikeZone(F,c,z,lionPounce,(h,mul,how)=>{ hurt(F,c,h,LION.pounce*mul); if(how==='brace') braced=true; else if(live(h)) bfx(h).kd=Math.max(bfx(h).kd,LION.pounceKd); });
    if(braced) stunBoss(c,F,LION.braceStun,'bounces off the shield!'); },
  rec:()=>LION.pounceRec };
DEFS.lion={
  key:'lion', khan:'I', name:'Shir-e Neyzar', title:'The Man-Eater of the Reeds', hudName:'SHIR-E NEYZAR · THE MAN-EATER OF THE REEDS',
  houseName:'The First Khan — the Man-Eater of the Reeds', arena:'reeds', party:[1,1], hp:LION.hp, armor:LION.armor, speed:LION.speed,
  charkh:LION.charkh, gap:LION.gap, height:28, width:56, ropeMul:0.8,
  deathLine:'THE MAN-EATER FALLS', winLine:'The reeds are quiet again. The Man-Eater will take no more travellers on this road.', legend:'A lion came out of the reeds while Rostam slept, and Rakhsh met it with hoof and tooth.',
  tells:['Raises a paw — a quick claw (light, stay close and trade).','Crouches low and lashes its tail — a POUNCE on your weakest man (a red ring marks where it lands).','Every so often it slinks into the reeds, then springs out of them.'],
  counters:['Charkh 10+ reads most pounces.','A bronze or better shield braces a pounce and stuns the lion.','Hit it while it recovers from a leap (+25%).'],
  phases:[{at:1},{at:LION.fury,name:'WOUNDED FURY',sub:'faster pounces · shorter rests'}],
  gapMul:(c)=>c.bst.phase?LION.furyCd:1,
  moves:[
    { id:'claw', name:'Claw', icon:'claw', danger:0, light:true, range:22, w:()=>3, tell:()=>LION.clawTell,
      zone:(c,F,T)=>coneAt(F,c,T,30,1.0,COL.light),
      onTell:(c)=>{ c.bst.pose='clawUp'; },
      strike:(c,F,T,z)=>{ c.bst.pose='clawHit'; AU.sfx('whoosh'); lightHit(F,c,z,LION.claw); },
      rec:(c)=>LION.clawRec*(c.bst.phase?0.8:1) },
    lionPounce,
    { id:'reeds', name:'Into the reeds', icon:'vanish', danger:1, noTarget:true,
      w:(c,F)=>F.t>=F.bs.hideAt?50:0, force:(c,F)=>F.t>=F.bs.hideAt,
      begin:(c,F)=>{ const st=c.bst; st.hideSpot={x:clamp(c.x,96,384), y:151}; st.pose='walk'; setMode(c,'slink',0); AU.sfx('growl'); } },
  ],
  modes:{
    slink:(c,F,sim)=>{ const st=c.bst; st.walking=true; const done=stepTo(c,st.hideSpot.x,st.hideSpot.y,st.spd*1.35,sim);
      if(done||st.t>2600){ st.hidden=true; setMode(c,'lurk',LION.hideMs); FX.burst(c.x,c.y-4,'dust'); ev(F,'lion:hides'); } },
    lurk:(c,F,sim)=>{ const st=c.bst, T=lowestHp(F);
      if(T) stepTo(c,clamp(T.x,90,390),151,st.spd*0.8,sim); c.y=151;
      if(st.t>=st.left){ st.hidden=false; F.bs.hideAt=F.t+LION.hideEvery;
        if(!T){ endMove(c,F,300); return; }
        st.mv=lionPounce; st.T=T; st.intent=lionPounce; startWindup(c,F,LION.hideTell); } },
  },
  start:(F,c)=>{ F.bs.hideAt=F.t+LION.hideEvery; c.x=380; c.y=175; },
  onPhase:(c,F,p)=>{ if(p!==1) return;
    for(const h of freeHeroes(F)){ if(h.f.stats.del<LION.hesitateDel&&!h.f.traits.includes('lionheart')){ bfx(h).hes=LION.hesitateMs; FX.float(h.x,h.y-50,'hesitates…','info'); } } },
  idle:(c,F,sim)=>{ const st=c.bst, T=nearestTo(c,freeHeroes(F)); if(!T) return;
    if(!st.circ) st.circ=R()<0.5?1:-1;
    const a=Math.atan2((c.y-T.y)/0.55,c.x-T.x)+sim*0.0014*st.circ;
    stepTo(c,T.x+Math.cos(a)*34,T.y+Math.sin(a)*34*0.55,st.spd*0.75,sim); faceTo(c,T); st.walking=true; },
  draw:(c,F)=>{ const st=c.bst;
    if(st.hidden){ drawLurkEyes(c,F); return; }
    let pose=st.pose||(st.walking?'walk':'idle');
    if(c.dead) pose='dead'; else if(st.mode==='stun') pose='stun'; else if(st.mode==='phase'||st.mode==='intro') pose='roar';
    shadowAt(c.x-8*(c.dir||1),c.y,22,0.3);
    SPRITES['boss:lion'](c.x,c.y-(st.hop||0),{dir:c.dir,pose,t:F.t,flash:st.flash}); },
};

/* ---------------- KHAN II — the Red Sands and the Ghul ---------------- */
const TH=BZ.thirst;
const ghulLunge={ id:'lunge', name:'Lunge', icon:'lunge', danger:1, blockable:true, range:84, minRange:24,
  w:()=>1.2, tell:()=>TH.lungeTell, sfx:'hiss',
  zone:(c,F,T)=>{ const a=Math.atan2(T.y-c.y,T.x-c.x), L=Math.max(TH.lungeLen,dist(c,T)+22);
    return mkZone(F,{shape:'line',x1:c.x,y1:c.y,x2:clamp(c.x+Math.cos(a)*L,64,416),y2:clamp(c.y+Math.sin(a)*L,150,245),w:16,col:COL.heavy}); },
  onTell:(c)=>{ c.bst.pose='coil'; },
  act:()=>220, onAct:(c,F,T,z)=>{ c.bst.pose='lunge'; c.bst.leap={x0:c.x,y0:c.y,x1:z.x2,y1:z.y2}; AU.sfx('whoosh'); },
  tickAct:(c,F,T,z,sim,p)=>{ const L=c.bst.leap; c.x=lerp(L.x0,L.x1,p); c.y=lerp(L.y0,L.y1,p); },
  strike:(c,F,T,z)=>{ strikeZone(F,c,z,ghulLunge,(h,mul)=>hurt(F,c,h,TH.lunge*mul)); },
  rec:()=>TH.lungeRec };
DEFS.thirst={
  key:'thirst', khan:'II', name:'The Ghul of the Red Sands', title:'The Red Sands', hudName:'THE RED SANDS · THE GHUL',
  houseName:'The Second Khan — the Red Sands', arena:'dunes', party:[1,2], hp:TH.hp, armor:TH.armor, speed:TH.speed,
  charkh:TH.charkh, gap:TH.gap, height:34, width:22, ropeMul:0.8,
  deathLine:'THE GHUL CRUMBLES TO SAND', winLine:'The last mirage thins to heat and is gone. The water skins go round in silence.', legend:'No beast guards the second trial — only the sun. A white ram found the water when the prayer ran out.',
  tells:['After 20 s the THIRST sets in: every man bleeds strength (Tab slows it) and gets his wind back at half speed.','Coils low and hisses — a LUNGE along a red line.','At two-thirds and one-third it shimmers and splits in three; only the real Ghul casts a shadow.'],
  counters:['Pack water skins (5 water each, up to 3): +15 s before the thirst each.','Hit the one with a shadow; Mithra\'s Eye shows it true.','When the white ram comes, follow it to the spring.'],
  phases:[{at:1},{at:TH.mirageAt[0],name:'MIRAGES',sub:'only the true Ghul casts a shadow',sfx:'hiss',ms:1100},{at:TH.mirageAt[1],name:'MIRAGES AGAIN',sub:'watch the shadows',sfx:'hiss',ms:1100}],
  moves:[
    { id:'rake', name:'Rake', icon:'claw', danger:0, light:true, range:20, w:()=>3, tell:()=>TH.rakeTell,
      zone:(c,F,T)=>coneAt(F,c,T,26,1.0,COL.light), onTell:(c)=>{ c.bst.pose='rakeUp'; },
      strike:(c,F,T,z)=>{ c.bst.pose='rakeHit'; AU.sfx('whoosh'); lightHit(F,c,z,TH.rake); }, rec:()=>TH.rakeRec },
    ghulLunge,
  ],
  start:(F,c)=>{ const bs=F.bs, skins=clamp(Math.floor((bs.opts&&bs.opts.waterSkins)||0),0,TH.maxSkins);
    bs.skins=skins; bs.thirstAt=F.t+TH.thirstAt+skins*TH.skinMs; bs.thirst=false; c.x=370; c.y=195; },
  onPhaseEnd:(c,F,p)=>{ if(p>=1) spawnMirages(c,F); },
  tick:(F,sim)=>{ const bs=F.bs;
    if(!bs.thirst&&F.t>=bs.thirstAt){ bs.thirst=true; banner(F,'THIRST','the sun drinks your men'); AU.sfx('warn'); }
    if(bs.thirst) for(const c of heroes(F)){ const b=bfx(c); if(b.quench>0) continue;
      dot(F,c,TH.drain*Math.max(0.2,1-c.f.stats.tab*TH.drainTab)*sim/1000); c.sta=Math.max(0,c.sta-sim*0.006*(1-TH.staMul)); }
    const g=bs.boss;
    if(bs.thirst&&!bs.ram&&(F.t>=bs.thirstAt+TH.springAfter||(live(g)&&g.hp<=g.maxhp*TH.springHalf))) startRam(F);
    if(bs.ram) tickRam(F,sim);
    if(bs.spring){ if(F.t>bs.spring.until) bs.spring=null;
      else for(const c of heroes(F)) if(inZone(bs.spring,c.x,c.y,0)){ const b=bfx(c); b.quench=TH.quenchMs; const before=c.hp; c.hp=Math.min(c.maxhp,c.hp+TH.springHeal*sim/1000); b.healAcc+=c.hp-before; if(b.healAcc>=5){ FX.float(c.x,c.y-46,'+'+Math.round(b.healAcc),'heal'); b.healAcc=0; } } }
    for(const a of F.all) if(a.add==='mirage'&&live(a)&&F.t>a.bornT+TH.copyLife) vanishAdd(F,a,true);
  },
};
function startRam(F){ const bs=F.bs, g=bs.boss, fromL=!(live(g)&&g.x<240);
  const sx=fromL?50:430, tx=fromL?140:340, ty=clamp(214+RR(-12,12),160,238);
  bs.ram={x:sx,y:ty,tx,ty,st:'in',t:0,dir:fromL?1:-1};
  banner(F,'A WHITE RAM','it has smelled water'); AU.sfx('good'); }
function tickRam(F,sim){ const r=F.bs.ram; r.t+=sim;
  if(r.st==='in'){ const dx=r.tx-r.x; if(Math.abs(dx)<1){ r.st='drink'; r.t=0; F.bs.spring={shape:'circle',x:r.tx,y:r.ty+2,r:22,until:F.t+TH.springMs}; ev(F,'spring'); FX.burst(r.tx,r.ty,'petal'); AU.sfx('good'); FX.float(r.tx,r.ty-30,'a spring!','heal'); } else r.x+=Math.sign(dx)*Math.min(Math.abs(dx),0.06*sim); }
  else if(r.st==='drink'){ if(r.t>1400){ r.st='out'; r.dir=-r.dir; } }
  else if(r.st==='out'){ r.x+=r.dir*0.07*sim; if(r.x<30||r.x>450) r.st='gone'; } }
function spawnMirages(c,F){ ev(F,'mirages');
  for(const a of F.all) if(a.add==='mirage'&&live(a)) vanishAdd(F,a,true);
  const spots=[]; const base=[{x:c.x,y:c.y}];
  for(let i=0;i<TH.copies;i++){ const a=(i+1)*TAU/(TH.copies+1)+R()*0.6; base.push({x:clamp(c.x+Math.cos(a)*48,80,400), y:clamp(c.y+Math.sin(a)*30,158,238)}); }
  for(const p of base) spots.push(p);
  for(let i=spots.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); const t=spots[i]; spots[i]=spots[j]; spots[j]=t; }
  c.x=spots[0].x; c.y=spots[0].y;
  for(let i=1;i<spots.length;i++){
    const m=spawnAdd(F,'mirage',{name:'The Ghul', hp:1, armor:0, speed:TH.speed, charkh:TH.charkh, dmg:[TH.copyHit,TH.copyHit], tell:650, rec:400, gap:[500,1000], range:20, r:24});
    m.x=spots[i].x; m.y=spots[i].y; m.dir=c.dir; }
  for(const s of spots) FX.burst(s.x,s.y-8,'dust');
  for(const h of freeHeroes(F)) bfx(h).insight=hasBless('mithra')||R()<TH.insightBase+h.f.stats.fan*TH.insightFan;
  AU.sfx('hiss');
}

/* ---------------- KHAN III — the Azhdaha of the Pass ---------------- */
const AZ=BZ.azhdaha;
function tailPoint(c){ return trailAt(c,58); }
const azErupt={ id:'erupt', name:'Erupts', icon:'vanish', danger:2, noTarget:true,
  zone:(c,F,T)=>circleAt(F,c.x,c.y,18,COL.heavy,{dust:true}),
  onTell:(c,F,T,z)=>{ AU.sfx('boom'); ropeOut(c,F,z); },
  strike:(c,F,T,z)=>{ const st=c.bst; st.hidden=false; st.pose='erupt'; FX.burst(c.x,c.y,'dust'); FX.burst(c.x+8,c.y-6,'dust'); FX.shake(0.5); AU.sfx('boom'); AU.sfx('roar');
    resetTrail(c,true);
    strikeZone(F,c,z,azErupt,(h,mul)=>{ hurt(F,c,h,AZ.erupt*mul); if(live(h)) bfx(h).kd=Math.max(bfx(h).kd,600); }); },
  rec:()=>AZ.eruptRec };
function ropeOut(c,F,z){
  for(const k of freeHeroes(F)){
    if(k.cls!=='kamandgir'||!k.armed||!canReact(k)) continue;
    if(dist(k,z)>74||(k.lassoT||0)>2500) continue;
    if(R()<AZ.ropeOut+k.f.stats.fan*0.02){
      const st=c.bst; st.hidden=false; dropZone(F,z); st.z=null; st.pose='erupt'; resetTrail(c,true);
      c.entangled=1500; k.lassoT=5200+R()*2000; ev(F,'ropedOut');
      F.ropes.push({x1:k.x,y1:k.y-24,x2:c.x,y2:c.y-16,t:900});
      FX.float(c.x,c.y-40,'ROPED OUT OF THE DARK!','gold'); AU.sfx('whoosh'); Crowd.burst(); F.crowd=clamp(F.crowd+8,0,100);
      st.mv=null; st.intent=null; setMode(c,'recover',1500); return true;
    }
  }
  return false;
}
DEFS.azhdaha={
  key:'azhdaha', khan:'III', name:'Azhdaha', title:'The Azhdaha of the Pass', hudName:'AZHDAHA OF THE PASS',
  houseName:'The Third Khan — the Azhdaha of the Pass', arena:'pass', party:[2,2], hp:AZ.hp, armor:AZ.armor, speed:AZ.speed,
  charkh:AZ.charkh, gap:AZ.gap, height:30, width:70, ropeMul:AZ.ropeMul,
  deathLine:'THE AZHDAHA IS SLAIN', winLine:'First light shows what the dark hid: coils like a fallen wall, and scales as broad as shields.', legend:'It came in the dark and was gone when the torch was raised — twice. The third time, Rostam saw it.',
  tells:['Scales turn soft steel — armour 6, less against iron (4) and gilded (2) blades.','Rears back for a breath and its throat glows green — VENOM in a cone, then its belly lies open.','Sinks into the ground: a ring of dust and cracks marks where it will burst out.'],
  counters:['Iron or better weapons pierce the scales.','The Flame of Atar lights the pass (tells are easier to read).','A Kamandgir near the dust ring can rope it out of the ground.'],
  phases:[{at:1},{at:AZ.rage,name:'THE HUNGER',sub:'it will try to swallow a man whole'}],
  moves:[
    { id:'bite', name:'Bite', icon:'bite', danger:0, light:true, range:24, w:()=>3, tell:()=>AZ.biteTell,
      zone:(c,F,T)=>coneAt(F,c,T,32,0.5,COL.light), onTell:(c)=>{ c.bst.pose='jaws'; },
      strike:(c,F,T,z)=>{ c.bst.pose='bite'; AU.sfx('hit'); lightHit(F,c,z,AZ.bite); }, rec:()=>AZ.biteRec },
    { id:'tail', name:'Tail sweep', icon:'tail', danger:1, blockable:true, noTarget:true,
      w:(c,F)=>{ const tp=tailPoint(c); return freeHeroes(F).some(h=>dist(h,tp)<38)?2.5:0; },
      target:(c,F)=>{ const tp=tailPoint(c); return nearestTo(tp,freeHeroes(F)); }, tell:()=>AZ.tailTell, sfx:'hiss',
      zone:(c,F)=>{ const tp=tailPoint(c); return circleAt(F,tp.x,tp.y,32,COL.heavy); }, onTell:(c)=>{ c.bst.pose='coilTail'; },
      strike:(c,F,T,z)=>{ AU.sfx('whoosh'); c.bst.tailLash=260; strikeZone(F,c,z,{blockable:true},(h,mul,how)=>{ hurt(F,c,h,AZ.tail*mul); if(how!=='brace'&&live(h)) knock(h,z.x,z.y,30,260); }); },
      rec:()=>AZ.tailRec },
    { id:'venom', name:'Venom breath', icon:'breath', danger:2, every:3, periodic:true, range:74, tell:()=>AZ.venomTell, sfx:'hiss', w:()=>1,
      zone:(c,F,T)=>mkZone(F,{shape:'cone',x:c.x,y:c.y,dir:gdir(c.x,c.y,T.x,T.y),ang:0.52,r:90,col:COL.venom}),
      onTell:(c)=>{ c.bst.pose='rear'; },
      act:()=>450, onAct:(c,F,T,z)=>{ c.bst.pose='breath'; c.bst.breath={z,t0:F.t}; AU.sfx('hiss'); },
      strike:(c,F,T,z)=>{ strikeZone(F,c,z,null,(h,mul)=>{ hurt(F,c,h,AZ.venomHit*mul,{kind:'venom'}); if(live(h)){ const b=bfx(h); b.psn=AZ.poisonMs; b.psnDps=AZ.poisonDps; FX.float(h.x,h.y-52,'poisoned','info'); } }); },
      rec:()=>AZ.bellyMs, onRecover:(c,F)=>{ c.bst.belly=true; c.bst.pose='belly'; FX.float(c.x,c.y-44,'BELLY EXPOSED!','gold'); } },
    { id:'vanish', name:'Vanishes', icon:'vanish', danger:2, noTarget:true,
      w:(c,F)=>(F.t-F.bs.lastVanish>=AZ.vanishEvery&&c.bst.count>1)?(c.bst.phase?1.6:1):0,
      begin:(c,F)=>{ F.bs.lastVanish=F.t; c.bst.pose='sink'; setMode(c,'sink',500); AU.sfx('growl'); FX.burst(c.x,c.y,'dust'); } },
    { id:'swallow', name:'Swallow', icon:'bite', danger:2, range:30, blockable:false,
      w:(c,F)=>(c.bst.phase>=1&&freeHeroes(F).length>=2&&F.t-(F.bs.lastSwallow||-1e9)>=AZ.swallowEvery)?1.2:0,
      tell:()=>AZ.swallowTell, sfx:'growl',
      zone:(c,F,T)=>circleAt(F,T.x,T.y,14,COL.heavy), onTell:(c)=>{ c.bst.pose='gape'; },
      strike:(c,F,T,z)=>{ F.bs.lastSwallow=F.t; c.bst.pose='bite'; let got=false;
        strikeZone(F,c,z,null,(h)=>{ if(got||!live(h)) return; got=true; ev(F,'swallowed'); hold(F,h,c,'swallow',AZ.swallowDrain,AZ.swallowFree,AZ.swallowMax); FX.float(h.x,h.y-50,'SWALLOWED!','dmg'); AU.sfx('boom'); FX.shake(0.4); }); },
      rec:()=>700 },
  ],
  modes:{
    sink:(c,F)=>{ const st=c.bst; if(st.t>=st.left){ st.hidden=true; st.T=pick(freeHeroes(F)); setMode(c,'burrow',AZ.hideMs-AZ.eruptTell); } },
    burrow:(c,F,sim)=>{ const st=c.bst; if(!live(st.T)||bfx(st.T).held) st.T=pick(freeHeroes(F));
      if(st.T) stepTo(c,st.T.x,st.T.y,st.spd*1.5,sim);
      if(st.t>=st.left){ if(!st.T){ st.hidden=false; endMove(c,F,300); return; }
        c.x=st.T.x; c.y=st.T.y; st.mv=azErupt; startWindup(c,F,AZ.eruptTell); } },
  },
  start:(F,c)=>{ F.bs.dark=true; F.bs.lastVanish=F.t-AZ.vanishEvery*0.4; c.x=360; c.y=196; c.dir=-1; resetTrail(c,false); },
  post:(c,F)=>{ const tr=c.trail; if(!tr) return; const h=tr[0]; if(!h||Math.hypot(c.x-h.x,c.y-h.y)>=2){ tr.unshift({x:c.x,y:c.y}); if(tr.length>90) tr.length=90; }
    if(c.bst.tailLash>0) c.bst.tailLash-=16; },
  draw:(c,F)=>drawAzhdahaC(c,F),
  modify:(hc,F,t)=>{ const a=hc.a; hc.armor=t.bst.belly?0:Math.max(0,AZ.armor-Math.max(0,((a&&a.armed)?a.wTier:0)-2)*AZ.pierce); },
};
function resetTrail(c,here){ c.trail=[]; const bx=c.dir>0?-1:1; for(let i=0;i<60;i++) c.trail.push({x:c.x+bx*i*2*(here?0.6:1), y:c.y+Math.sin(i*0.12)*(here?2:5)}); }
function trailAt(c,d){ const tr=c.trail||[]; let acc=0, prev={x:c.x,y:c.y};
  for(const p of tr){ const s=Math.hypot(p.x-prev.x,p.y-prev.y); if(acc+s>=d){ const k=(d-acc)/Math.max(0.001,s); return {x:lerp(prev.x,p.x,k),y:lerp(prev.y,p.y,k)}; } acc+=s; prev=p; }
  const bx=c.dir>0?-1:1; return {x:prev.x+bx*(d-acc), y:prev.y}; }

/* ---------------- KHAN IV — the Peri-Witch's Feast ---------------- */
const PE=BZ.peri;
function breakVeil(F,p,why){ const st=p.bst; if(!st.veiled) return; st.veiled=false; F.bs.withered=true;
  for(const h of heroes(F)) bfx(h).charm=0;
  const sub=why==='name'?'the Name of Yazdan burns the glamour away':why==='lasso'?'the kamand binds her and the glamour tears':why==='time'?'her tanbur strings fray, and the glamour with them':'wounded, she can hold the glamour no longer';
  if(st.phase<1) enterPhase(p,F,1); banner(F,'THE VEIL TEARS',sub);
  FX.flash('#F6E6FF',220); AU.sfx('hiss'); AU.sfx('boom'); Crowd.burst(); F.crowd=clamp(F.crowd+10,0,100); }
const periSong={ id:'song', name:'Song of Desire', icon:'song', danger:2, every:PE.songEvery, periodic:true, noTarget:false,
  w:(c)=>c.bst.veiled?1:0,
  target:(c,F)=>{ const h=freeHeroes(F); return h.sort((a,b)=>a.f.stats.del-b.f.stats.del+(R()-0.5)*0.1)[0]||null; },
  tell:()=>PE.songTell,
  zone:(c,F,T)=>mkZone(F,{shape:'circle',x:T.x,y:T.y,r:13,col:COL.charm,readable:false,song:true,follow:T,src:c}),
  onTell:(c,F)=>{ c.bst.pose='play'; F.bs.songWard=false; playSong(); },
  tickTell:(c,F,T,z)=>{ if(z&&live(T)){ z.x=T.x; z.y=T.y; } },
  strike:(c,F,T,z)=>{ c.bst.pose='play';
    if(!live(T)) return;
    if(F.bs.songWard){ FX.float(T.x,T.y-52,'the drum drowns her song!','gold'); F.bs.songWard=false; return; }
    if(R()<T.f.stats.del*PE.resistDel){ FX.float(T.x,T.y-50,'resists!','info'); return; }
    if(heroes(F).length<2&&R()<0.5){ FX.float(T.x,T.y-50,'shakes it off','info'); return; }
    bfx(T).charm=PE.charmMs; bfx(T).react=null; ev(F,'charmed'); FX.float(T.x,T.y-52,'CHARMED!','crit'); AU.sfx('hiss'); },
  rec:()=>PE.songRec };
function playSong(){ try{ if(AU.ctx&&typeof AU.santur==='function'&&!AU.vols.mute){ const t=AU.ctx.currentTime+0.02; [0,3,5,8,7,10].forEach((d,i)=>AU.santur(t+i*0.2, 330*Math.pow(2,(d*100+(i%2?38:-38))/1200), 0.22, AU.sg)); } }catch(e){} AU.sfx('parchment'); }
DEFS.peri={
  key:'peri', khan:'IV', name:'The Peri-Witch', title:'The Peri-Witch\'s Feast', hudName:'ZAN-E JADU · THE PERI-WITCH\'S FEAST',
  houseName:'The Fourth Khan — the Peri-Witch\'s Feast', arena:'garden', party:[2,2], hp:PE.hp, armor:PE.armor, speed:PE.speed,
  charkh:PE.charkh, gap:PE.gap, height:40, width:24, ropeMul:1,
  deathLine:'THE WITCH IS UNMADE', winLine:'The feast crumbles to dust and old bones. Only the tanbur was ever real.', legend:'A feast in the wilderness, a tanbur, and a lovely singer — until the Name of Yazdan was spoken over the cup.',
  tells:['VEILED: she takes half damage and heals while her tanbur plays.','Raises the tanbur and notes drift toward one man — the SONG OF DESIRE (Del resists; a charmed man fights his friend).','Unveiled she is a hag of claws: quick flurries, a shriek ring and a leap.'],
  counters:['A Kamandgir\'s lasso tears the veil.','The Morshed\'s call "Be Nam-e Yazdan" breaks the glamour.','High Del resists the song; "Hazar!" during the song drowns it.'],
  phases:[{at:1},{at:0.5,name:'HER TRUE FACE',sub:'no more songs — only claws',sfx:'hiss'}],
  moves:[
    { id:'lash', name:'Veil lash', icon:'claw', danger:0, light:true, range:20, w:(c)=>c.bst.veiled?2:0, tell:()=>PE.lashTell,
      zone:(c,F,T)=>coneAt(F,c,T,26,1.0,COL.light), onTell:(c)=>{ c.bst.pose='lashUp'; },
      strike:(c,F,T,z)=>{ c.bst.pose='lash'; AU.sfx('whoosh'); lightHit(F,c,z,PE.lash); }, rec:()=>PE.lashRec },
    periSong,
    { id:'glide', name:'Glides away', icon:'lunge', danger:0, light:true, noTarget:true,
      w:(c,F)=>c.bst.veiled&&freeHeroes(F).some(h=>dist(h,c)<24)?1:0, tell:()=>600,
      onTell:(c)=>{ c.bst.pose='rise'; },
      act:()=>380, onAct:(c,F)=>{ const h=nearestTo(c,freeHeroes(F)); const a=h?Math.atan2(c.y-h.y,c.x-h.x):0; c.bst.leap={x0:c.x,y0:c.y,x1:clamp(c.x+Math.cos(a)*64,80,400),y1:clamp(c.y+Math.sin(a)*30,158,238)}; AU.sfx('whoosh'); },
      tickAct:(c,F,T,z,sim,p)=>{ const L=c.bst.leap; c.x=lerp(L.x0,L.x1,p); c.y=lerp(L.y0,L.y1,p); c.bst.hop=Math.sin(p*PI)*8; },
      strike:(c)=>{ c.bst.hop=0; }, rec:()=>200 },
    { id:'flurry', name:'Claw flurry', icon:'claw', danger:0, light:true, range:18, w:(c)=>c.bst.veiled?0:3, tell:()=>PE.clawTell,
      zone:(c,F,T)=>coneAt(F,c,T,24,1.0,COL.light), onTell:(c)=>{ c.bst.pose='clawUp'; },
      strike:(c,F,T,z)=>{ c.bst.pose='clawHit'; AU.sfx('whoosh'); lightHit(F,c,z,PE.claw); lightHit(F,c,z,PE.claw); }, rec:()=>PE.clawRec },
    { id:'shriek', name:'Shriek', icon:'shriek', danger:1, noTarget:true, w:(c,F)=>!c.bst.veiled&&freeHeroes(F).some(h=>dist(h,c)<PE.shriekR)?1.2:0,
      tell:()=>PE.shriekTell, sfx:'hiss', zone:(c,F)=>mkZone(F,{shape:'ring',x:c.x,y:c.y,r:PE.shriekR,col:COL.charm}), onTell:(c)=>{ c.bst.pose='shriek'; },
      strike:(c,F,T,z)=>{ AU.sfx('roar'); FX.shake(0.3); strikeZone(F,c,z,null,(h,mul)=>{ hurt(F,c,h,PE.shriek*mul); if(live(h)) knock(h,c.x,c.y,24,240); }); }, rec:()=>700 },
    { id:'leap', name:'Leap', icon:'pounce', danger:1, blockable:true, range:130, w:(c)=>c.bst.veiled?0:1,
      target:(c,F)=>{ const h=freeHeroes(F); return h.sort((a,b)=>dist(b,c)-dist(a,c))[0]||null; },
      tell:()=>PE.leapTell, sfx:'hiss', zone:(c,F,T)=>circleAt(F,T.x,T.y,16,COL.heavy,{arrow:c}), onTell:(c)=>{ c.bst.pose='crouch'; },
      act:()=>280, onAct:(c,F,T,z)=>{ c.bst.leap={x0:c.x,y0:c.y,x1:z.x-(z.x>=c.x?1:-1)*6,y1:z.y}; c.bst.pose='leap'; },
      tickAct:(c,F,T,z,sim,p)=>{ const L=c.bst.leap; c.x=lerp(L.x0,L.x1,p); c.y=lerp(L.y0,L.y1,p); c.bst.hop=Math.sin(p*PI)*16; },
      strike:(c,F,T,z)=>{ c.bst.hop=0; c.bst.pose=null; FX.burst(z.x,z.y,'dust'); strikeZone(F,c,z,{blockable:true},(h,mul,how)=>{ hurt(F,c,h,PE.leap*mul); if(how!=='brace'&&live(h)) bfx(h).kd=Math.max(bfx(h).kd,500); }); },
      rec:()=>900 },
  ],
  start:(F,c)=>{ c.bst.veiled=true; c.x=350; c.y=190; },
  onPhase:(c,F,p)=>{ if(p>=1) breakVeil(F,c,'wound'); },
  tick:(F,sim)=>{ const p=F.bs.boss; if(!live(p)) return; const st=p.bst;
    if(p.entangled>0&&!st.wasEnt){ if(st.veiled) breakVeil(F,p,'lasso'); else p.entangled*=PE.ropeMulTrue; }      // unveiled she slips a kamand quickly
    st.wasEnt=p.entangled>0;
    if(st.veiled&&F.t-F.bs.t0>=PE.veilMaxMs){ breakVeil(F,p,'time'); return; }
    if(st.veiled&&st.mode!=='recover'&&st.mode!=='stun'&&p.entangled<=0&&p.hp<p.maxhp){
      const add=Math.min(p.maxhp-p.hp, p.maxhp*PE.healPct*sim/1000); p.hp+=add; st.healAcc=(st.healAcc||0)+add;
      if(st.healAcc>=8){ FX.float(p.x,p.y-46,'+'+Math.round(st.healAcc),'heal'); st.healAcc=0; } } },
  modify:(hc,F,t)=>{ if(t.bst.veiled) hc.dmg*=PE.veilMul; },
  draw:(c,F)=>{ const st=c.bst; let pose=st.pose||(st.walking?'walk':'idle'); if(c.dead) pose='dead'; else if(st.mode==='stun') pose='stun'; else if(st.mode==='phase') pose='shriek';
    shadowAt(c.x,c.y,10,0.28); SPRITES['boss:peri'](c.x,c.y-(st.hop||0)-(st.veiled?2+Math.round(Math.sin(F.t*0.004)):0),{dir:c.dir,pose,t:F.t,flash:st.flash,veiled:st.veiled}); },
};

/* ---------------- KHAN V — Owlad, Marchlord of Mazandaran (+ 2 riders) ---------------- */
const OW=BZ.owlad;
function challengeTarget(c,F){ const ch=F.bs.challenge; return ch&&live(ch.champ)&&!bfx(ch.champ).held?ch.champ:nearestTo(c,freeHeroes(F)); }
DEFS.owlad={
  key:'owlad', khan:'V', name:'Owlad', title:'Owlad, Marchlord of Mazandaran', hudName:'OWLAD · MARCHLORD OF MAZANDARAN',
  houseName:'The Fifth Khan — Owlad of Mazandaran', arena:'dust', party:[2,2], hp:OW.hp, armor:OW.armor, speed:OW.speed,
  charkh:OW.charkh, gap:OW.gap, height:36, width:18, ropeMul:0.3,
  deathLine:'OWLAD FALLS', legend:'The marchlord of Mazandaran met Rostam with his riders, was beaten, and was spared to show the road to the divs.',
  tells:['Two riders wheel at the edges; a DUST LINE across the sand means a charge is coming.','Swings his kamand overhead — a LASSO that roots a man for two seconds.','CHALLENGE: he calls out your strongest man — the others deal half damage to him until the duel resolves.'],
  counters:['Shields brace a rider\'s charge; step off the dust line.','Cut down the riders first.','He yields at a fifth of his strength — then his fate is yours.'],
  phases:[{at:1}],
  moves:[
    { id:'cut', name:'Cut', icon:'claw', danger:0, light:true, range:18, w:()=>3, target:challengeTarget, tell:()=>OW.cutTell,
      zone:(c,F,T)=>coneAt(F,c,T,26,1.0,COL.light), onTell:(c)=>{ c.bst.pose='windup'; },
      strike:(c,F,T,z)=>{ c.bst.pose='attack'; AU.sfx('whoosh'); lightHit(F,c,z,OW.cut); }, rec:()=>OW.cutRec },
    { id:'lasso', name:'Kamand', icon:'lasso', danger:1,
      w:(c,F)=>freeHeroes(F).some(h=>{ const d=dist(h,c); return d>30&&d<110&&!(h.entangled>0); })?1.4:0,
      target:(c,F)=>pick(freeHeroes(F).filter(h=>{ const d=dist(h,c); return d>30&&d<110&&!(h.entangled>0); })),
      tell:()=>OW.lassoTell, sfx:'whoosh', zone:(c,F,T)=>circleAt(F,T.x,T.y,14,COL.gold,{arrow:c}), onTell:(c)=>{ c.bst.pose='lasso'; },
      strike:(c,F,T,z)=>{ c.bst.pose='attack'; strikeZone(F,c,z,null,(h)=>{ if(!live(h)) return; h.entangled=OW.lassoRoot; F.ropes.push({x1:c.x,y1:c.y-26,x2:h.x,y2:h.y-18,t:800});
          const a=Math.atan2(c.y-h.y,c.x-h.x); h.x+=Math.cos(a)*18; h.y+=Math.sin(a)*10; arenaClamp(h); FX.float(h.x,h.y-50,'ROPED!','gold'); AU.sfx('whoosh'); }); },
      rec:()=>500 },
    { id:'challenge', name:'Challenge', icon:'challenge', danger:1, noTarget:true,
      w:(c,F)=>!F.bs.challenge&&F.t>=F.bs.nextChallenge?50:0, force:(c,F)=>!F.bs.challenge&&F.t>=F.bs.nextChallenge,
      begin:(c,F)=>{ const st=c.bst, T=strongest(F); if(!T){ endMove(c,F,300); return; } st.T=T; st.pose='raise'; faceTo(c,T); setMode(c,'challenge',1100); AU.sfx('roar');
        banner(F,'OWLAD CHALLENGES '+String(T.name).toUpperCase(),'the others strike him at half strength until the duel is done'); } },
  ],
  modes:{ challenge:(c,F)=>{ const st=c.bst; if(st.t>=st.left){ const T=st.T; if(live(T)) F.bs.challenge={champ:T,t0:F.t,hpC:T.hp,hpO:c.hp,until:F.t+OW.challengeMs}; F.bs.nextChallenge=F.t+OW.challengeEvery; endMove(c,F,200); } } },
  start:(F,c)=>{ F.bs.nextChallenge=F.t+BZ.introMs+OW.challengeFirst; c.x=345; c.y=196;
    const rs=F.all.filter(a=>a.add==='rider'); rs.forEach((r,i)=>{ r.x=402; r.y=i?236:162; r.dir=-1; r.bst.next=F.t+BZ.introMs+1500+i*2600; }); },
  tick:(F)=>{ const bs=F.bs, ch=bs.challenge, o=bs.boss; if(!ch) return;
    const champDown=!live(ch.champ), lostC=ch.hpC-ch.champ.hp, lostO=ch.hpO-o.hp;
    if(champDown||lostC>=ch.champ.maxhp*0.3||lostO>=o.maxhp*0.2||F.t>=ch.until||!live(o)){
      bs.challenge=null;
      if(!live(o)) return;
      if(!champDown&&lostO>=lostC*(o.maxhp/Math.max(1,ch.champ.maxhp))){ banner(F,'THE DUEL IS YOURS','Owlad reels'); stunBoss(o,F,1500,'reels!'); }
      else banner(F,'OWLAD WINS THE EXCHANGE','his riders cheer'); } },
  modify:(hc,F)=>{ const ch=F.bs.challenge; if(ch&&hc.a!==ch.champ&&hc.a.side==='L') hc.dmg*=OW.challengeMul; },
  draw:(c,F)=>{ const st=c.bst; let pose=st.pose||(st.walking?'walk':'idle'); if(c.dead) pose='dead'; else if(c.yielded||c.kneel) pose='kneel'; else if(st.mode==='stun') pose='stun';
    shadowAt(c.x,c.y,10,0.3); SPRITES['boss:owlad'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash,frame:c.frame}); },
};
function owladYields(F,o){
  o.hp=Math.max(1,o.hp); o.yielded=true; o.kneel=true; cancelMove(o,F); o.bst.mode='yield';
  for(const a of F.all) if(a.add&&live(a)){ a.yielded=true; a.bst.mode='yield'; }
  F.bs.owladYielded=true; F.bs.challenge=null;
  banner(F,'OWLAD YIELDS','he offers his blade hilt-first — his fate is yours');
  FX.float(o.x,o.y-48,'yields!','gold'); F.slowmo=Math.max(F.slowmo,700); FX.shake(0.3); AU.sfx('fanfare'); Crowd.burst(); F.crowd=clamp(F.crowd+12,0,100);
}

/* ---------------- KHAN VI — Arzhang Div at the fortress gate ---------------- */
const AR=BZ.arzhang;
DEFS.arzhang={
  key:'arzhang', khan:'VI', name:'Arzhang Div', title:'Arzhang Div at the Fortress Gate', hudName:'ARZHANG DIV · AT THE FORTRESS GATE',
  houseName:'The Sixth Khan — Arzhang Div at the Gate', arena:'gate', party:[3,3], hp:AR.hp, armor:AR.armor, speed:AR.speed,
  charkh:AR.charkh, gap:AR.gap, height:46, width:30, ropeMul:0.5,
  deathLine:'ARZHANG DIV FALLS', winLine:'The fortress gate hangs open and the div-lings scatter into the hills, masterless.', legend:'Rostam came to the div-commander\'s gate at noon, when the divs are dull, and took his head with one blow.',
  tells:['NOON on the sun-dial: 10 s of every 30 he is slowed and takes +25%.','Beats his chest — a FEAR ROAR (men with Del under 12 flee for 2 s; the Lion-Heart never does).','Raises his studded club — a SMASH on a red circle; reaches for a man — a THROW.'],
  counters:['Save your Hala! for noon.','Kill the div-lings (he heals for every one alive when more come).','At 12% or less, a critical blow takes his head.'],
  phases:[{at:1},{at:AR.addsAt[0],name:'DIV-LINGS!',sub:'the gate opens',sfx:'roar'},{at:AR.addsAt[1],name:'MORE DIV-LINGS',sub:'kill them fast',sfx:'roar'},{at:AR.addsAt[2],name:'THE LAST OF HIS BROOD',sub:'one clean blow will end him',sfx:'roar'}],
  speedMul:(c,F)=>F.bs.noon?AR.noonSlow:1,
  moves:[
    { id:'club', name:'Club smash', icon:'slam', danger:1, blockable:true, range:30, w:()=>3, tell:()=>AR.clubTell, sfx:'growl',
      zone:(c,F,T)=>{ const p=aheadOf(c,T,Math.min(22,dist(c,T))); return circleAt(F,p.x,p.y,22,COL.heavy); }, onTell:(c)=>{ c.bst.pose='raise'; },
      strike:(c,F,T,z)=>{ c.bst.pose='smash'; AU.sfx('boom'); FX.shake(0.35); FX.burst(z.x,z.y,'dust'); strikeZone(F,c,z,{blockable:true},(h,mul)=>hurt(F,c,h,RR(AR.club[0],AR.club[1])*mul)); },
      rec:()=>AR.clubRec },
    { id:'roar', name:'Fear roar', icon:'roar', danger:1, noTarget:true, w:(c,F)=>F.t-(F.bs.lastRoar||-1e9)>=AR.roarEvery?1.1:0,
      tell:()=>AR.roarTell, zone:(c,F)=>mkZone(F,{shape:'ring',x:c.x,y:c.y,r:AR.roarR,col:COL.fear,readable:false,roar:true}),
      onTell:(c,F)=>{ c.bst.pose='beat'; F.bs.lastRoar=F.t; AU.sfx('growl'); },
      tickTell:(c,F)=>{ if(Math.floor(c.bst.t/230)!==Math.floor((c.bst.t-16)/230)) AU.sfx('thud'); },
      act:()=>400, onAct:(c,F,T,z)=>{ c.bst.pose='roar'; z.rNow=0; AU.sfx('roar'); FX.shake(0.5); },
      tickAct:(c,F,T,z,sim,p)=>{ if(z) z.rNow=AR.roarR*p; },
      strike:(c,F,T,z)=>{ for(const h of freeHeroes(F)){ if(!inZone({shape:'circle',x:z.x,y:z.y,r:AR.roarR},h.x,h.y,0)) continue; const b=bfx(h);
          if(h.f.stats.del>=AR.fearDel||h.f.traits.includes('lionheart')||b.steel>F.t){ FX.float(h.x,h.y-50,'stands firm!','info'); continue; }
          b.fear=AR.fearMs; b.react=null; ev(F,'feared'); FX.float(h.x,h.y-50,'FLEES!','dmg'); AU.sfx('scream'); } },
      rec:()=>600 },
    { id:'throw', name:'Grab & throw', icon:'grab', danger:1, range:24, w:()=>1.2, tell:()=>AR.throwTell, sfx:'growl',
      zone:(c,F,T)=>circleAt(F,T.x,T.y,14,COL.heavy), onTell:(c)=>{ c.bst.pose='reach'; },
      strike:(c,F,T,z)=>{ c.bst.pose='throw'; strikeZone(F,c,z,null,(h)=>{ hurt(F,c,h,AR.throwDmg); if(live(h)){ bfx(h).kd=AR.throwStun; knock(h,c.x,c.y,AR.throwDist,300); FX.float(h.x,h.y-54,'THROWN!','dmg'); } }); AU.sfx('whoosh'); },
      rec:()=>800 },
  ],
  start:(F,c)=>{ c.x=330; c.y=190; F.bs.noon=false; },
  onPhase:(c,F,p)=>{ if(p<1) return; const adds=F.all.filter(a=>a.add==='divling'&&live(a));
    if(adds.length){ const h=c.maxhp*AR.addHeal*adds.length; c.hp=Math.min(c.maxhp,c.hp+h); FX.float(c.x,c.y-54,'+'+Math.round(h)+' (his brood)','heal'); }
    const n=Math.min(2,AR.addMax-adds.length);
    for(let i=0;i<n;i++){ const d=spawnAdd(F,'divling',{name:'Div-ling', hp:AR.addHp, armor:0, speed:0.036, charkh:10, dmg:AR.addClaw, tell:650, rec:450, gap:[500,1000], range:16, r:22});
      d.x=222+i*36; d.y=152; d.dir=R()<0.5?1:-1; FX.burst(d.x,d.y-6,'dust'); } },
  tick:(F)=>{ const bs=F.bs, cyc=(F.t-bs.t0)%AR.noonCycle, was=bs.noon;
    bs.noon=cyc>=AR.noonStart&&cyc<AR.noonStart+AR.noonMs; bs.dial=cyc/AR.noonCycle;
    if(bs.noon&&!was){ banner(F,'NOON','the sun stands high — the divs grow sluggish'); AU.sfx('good'); } },
  draw:(c,F)=>{ const st=c.bst; let pose=st.pose||(st.walking?'walk':'idle'); if(c.dead) pose='dead'; else if(st.mode==='stun') pose='stun'; else if(st.mode==='phase'||st.mode==='intro') pose='beat';
    shadowAt(c.x,c.y,16,0.34); SPRITES['boss:arzhang'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash,noon:F.bs.noon}); },
};

/* ---------------- KHAN VII — the White Div in his cave ---------------- */
const WD=BZ.whitediv;
function stormOn(F){ return F.bs.key==='whitediv'&&F.bs.boss&&F.bs.boss.bst.phase===1&&live(F.bs.boss); }
DEFS.whitediv={
  key:'whitediv', khan:'VII', name:'Div-e Sefid', title:'The White Div in his Cave', hudName:'DIV-E SEFID · THE WHITE DIV',
  houseName:'The Seventh Khan — the White Div\'s Cave', arena:'cave', party:[3,3], hp:WD.hp, armor:WD.armor, speed:WD.speed,
  charkh:WD.charkh, gap:WD.gap, height:62, width:34, ropeMul:0.35,
  deathLine:'THE WHITE DIV IS SLAIN', winLine:'A few drops of the White Div\'s blood in blinded eyes, and the Shah sees the sun again.', legend:'The king of the divs blinded an army with storm and stone. Rostam found him in his cave by day, and his blood gave the Shah back his eyes.',
  tells:['Lifts his tree-trunk club high — a SLAM on a red circle; draws it back — a SWEEP across the half-circle in front.','THE STORM (two-thirds to one-third): the cave goes dark, and shadows on the ground mean falling BOULDERS.','Below one-third he rages: faster, shorter tells, and he will seize a man in his fist.'],
  counters:['Owlad as your guide: the Div sleeps at the start (×1.5 damage while he dreams).','The Flame of Atar or Mithra\'s Eye keeps your aim true in the storm; helms blunt the boulders.','Hit him after a slam — his recovery is long.'],
  phases:[{at:1},{at:WD.storm,name:'THE STORM',sub:'hail and falling stone — watch the shadows',sfx:'boom'},{at:WD.rage,name:'THE WHITE DIV RAGES',sub:'faster · shorter tells · he grabs',sfx:'roar'}],
  speedMul:(c)=>c.bst.phase>=2?WD.rageSpeed:1,
  gapMul:(c)=>c.bst.phase>=2?WD.rageGap:(c.bst.phase===1?1.25:1),
  moves:[
    { id:'slam', name:'Club slam', icon:'slam', danger:2, blockable:true, range:38, w:()=>2, tell:(c)=>c.bst.phase>=2?WD.slamTellRage:WD.slamTell, sfx:'growl',
      zone:(c,F,T)=>{ const p=aheadOf(c,T,Math.min(24,dist(c,T))); return circleAt(F,p.x,p.y,WD.slamR,COL.heavy); }, onTell:(c)=>{ c.bst.pose='raise'; },
      strike:(c,F,T,z)=>{ c.bst.pose='slam'; AU.sfx('boom'); FX.shake(0.6); FX.burst(z.x,z.y,'dust'); FX.burst(z.x+10,z.y,'dust');
        strikeZone(F,c,z,{blockable:true},(h,mul,how)=>{ hurt(F,c,h,WD.slam*mul); if(how!=='brace'&&live(h)) bfx(h).kd=Math.max(bfx(h).kd,700); }); },
      rec:(c)=>c.bst.phase>=2?800:WD.slamRec },
    { id:'sweep', name:'Sweep', icon:'sweep', danger:1, blockable:true, range:32, w:()=>2, tell:(c)=>c.bst.phase>=2?WD.sweepTellRage:WD.sweepTell, sfx:'whoosh',
      zone:(c,F,T)=>mkZone(F,{shape:'cone',x:c.x,y:c.y,dir:gdir(c.x,c.y,T.x,T.y),ang:PI/2,r:44,col:COL.heavy}), onTell:(c)=>{ c.bst.pose='sweepBack'; },
      strike:(c,F,T,z)=>{ c.bst.pose='sweep'; AU.sfx('whoosh'); strikeZone(F,c,z,{blockable:true},(h,mul)=>{ hurt(F,c,h,WD.sweep*mul); if(live(h)) knock(h,c.x,c.y,24,240); }); },
      rec:()=>WD.sweepRec },
    { id:'grab', name:'Seize', icon:'grab', danger:2, range:28, w:(c,F)=>c.bst.phase>=2&&freeHeroes(F).length>=2&&F.t-(F.bs.lastGrab||-1e9)>=WD.grabEvery?1:0,
      tell:()=>WD.grabTell, sfx:'growl', zone:(c,F,T)=>circleAt(F,T.x,T.y,14,COL.heavy), onTell:(c)=>{ c.bst.pose='reach'; },
      strike:(c,F,T,z)=>{ F.bs.lastGrab=F.t; c.bst.pose='hold'; let got=false;
        strikeZone(F,c,z,null,(h)=>{ if(got||!live(h)) return; got=true; ev(F,'seized'); hold(F,h,c,'grab',WD.grabDrain,WD.grabFree,WD.grabMax); FX.float(h.x,h.y-54,'SEIZED!','dmg'); AU.sfx('roar'); }); },
      rec:()=>700 },
  ],
  modes:{ sleep:(c,F)=>{ const st=c.bst; st.pose='sleep'; if(st.t>=st.left){ banner(F,'THE WHITE DIV WAKES','and he is not pleased'); AU.sfx('roar'); FX.shake(0.5); endMove(c,F,500); } } },
  start:(F,c)=>{ c.x=335; c.y=192; F.bs.cave=true; const g=owladGuide(F.bs.opts); F.bs.guide=g; F.bs.nextBoulder=0; },
  afterIntro:(c,F)=>{ if(F.bs.guide){ setMode(c,'sleep',WD.sleepMs); c.bst.pose='sleep'; banner(F,'HE SLEEPS','Owlad led you in while the sun is hot — strike (×1.5)'); } else endMove(c,F,300); },
  onPhase:(c,F,p)=>{ if(p===1){ F.bs.nextBoulder=F.t+1500; FX.flash('#C8D8F0',160); if(typeof Rain!=='undefined'&&Rain.thunder) try{ Rain.thunder(); }catch(e){} }
    if(p===2){ for(const z of F.bs.zones.slice()) if(z.boulder) dropZone(F,z); } },
  tick:(F,sim)=>{ const bs=F.bs; bs.storm=stormOn(F);
    if(bs.storm&&F.t>=bs.nextBoulder){ bs.nextBoulder=F.t+WD.boulderEvery; dropBoulders(F); }
    for(const z of bs.zones.slice()) if(z.boulder&&F.t>=z.t0+z.dur) landBoulder(F,z);
    if(bs.storm&&R()<sim*0.00012){ FX.flash('#DDE6FF',70); if(typeof Rain!=='undefined'&&Rain.thunder) try{ Rain.thunder(); }catch(e){} } },
  draw:(c,F)=>{ const st=c.bst; let pose=st.pose||(st.walking?'walk':'idle'); if(c.dead) pose='dead'; else if(st.mode==='stun') pose='stun'; else if(st.mode==='phase'||st.mode==='intro') pose='roar';
    shadowAt(c.x,c.y,20,0.36); SPRITES['boss:whitediv'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash,rage:st.phase>=2});
    const held=F.all.find(h=>h.bfx&&h.bfx.held&&h.bfx.held.by===c&&live(h));
    if(held){ const hx=c.x+c.dir*20, hy=c.y-40; drawBig(hx,hy+14,{skin:held.f.skin,tunic:held.f.tunic,hair:held.f.hair,beard:held.f.beard,cls:held.cls,gear:held.f.gear,pose:'flee',frame:Math.floor(F.t/120),dir:-c.dir,noWeapon:true,hideShield:!held.shield});
      px(hx-4,hy-2,9,6,'#E6E8EC'); px(hx-4,hy+2,9,1,'#AAB2BE'); } },
};
function dropBoulders(F){ ev(F,'boulders'); const hs=freeHeroes(F); const n=RI(WD.boulderN[0],WD.boulderN[1]); const pts=[];
  for(const h of hs.slice(0,3)) pts.push({x:h.x+RR(-6,6),y:h.y+RR(-4,4)});
  while(pts.length<n) pts.push({x:RR(90,390),y:RR(160,236)});
  for(const p of pts){ const z=mkZone(F,{shape:'circle',x:clamp(p.x,70,410),y:clamp(p.y,152,242),r:WD.boulderR,col:'40,30,24',boulder:true,dur:WD.boulderTell}); rollReads(F,z,{blockable:true}); }
  AU.sfx('warn'); }
function landBoulder(F,z){ AU.sfx('boom'); FX.burst(z.x,z.y,'dust'); FX.shake(0.25);
  strikeZone(F,null,z,{blockable:true},(h,mul,how)=>{ const helm=(h.f.gear&&h.f.gear.helmet)||0;
    hurt(F,F.bs.boss,h,Math.max(4,WD.boulderDmg-helm*WD.boulderHelm)*mul,{kind:'boulder'}); if(how!=='brace'&&live(h)) bfx(h).kd=Math.max(bfx(h).kd,600); });
  F.bs.rocks=(F.bs.rocks||[]); F.bs.rocks.push({x:z.x,y:z.y,t:F.t}); if(F.bs.rocks.length>14) F.bs.rocks.shift(); }
function owladGuide(opts){
  if(opts&&opts.owladGuide!=null) return !!opts.owladGuide;
  try{ const cs=Campaign.state&&Campaign.state(); if(!cs) return false;
    return !!(cs.owladGuide||cs.owlad==='guide'||cs.owlad==='spare'||cs.owlad==='spared'||cs.owladSpared||cs.owladChoice==='spare'||cs.owladChoice==='guide'||(cs.flags&&cs.flags.owladGuide)); }catch(e){ return false; } }

/* =================================================================================================
   HELD HEROES (swallowed / seized) — freed when the others deal enough damage, a lasso lands, or time runs out
   ================================================================================================= */
function hold(F,h,by,kind,drain,free,max){ const b=bfx(h); b.held={by,kind,t0:F.t,dmg0:F.bs.dmgTaken,drain,free,max}; b.react=null; b.kd=0; h.state='idle'; h.swingT=0; }
function releaseHeld(F,h,why){ const b=bfx(h), hd=b.held; if(!hd) return; b.held=null; const by=hd.by;
  if(by){ h.x=clamp(by.x+(by.dir||1)*24,66,414); h.y=clamp(by.y+6,151,244); }
  if(live(h)){ b.kd=Math.max(b.kd,hd.kind==='swallow'?1000:800); FX.float(h.x,h.y-50,hd.kind==='swallow'?'spat out!':'breaks free!','info'); if(hd.kind==='grab') knock(h,by?by.x:h.x-1,by?by.y:h.y,30,260); }
  FX.burst(h.x,h.y-10,hd.kind==='swallow'?'blood':'dust'); AU.sfx('thud'); }
function tickHeld(F,sim){
  for(const h of F.all){ if(h.side!=='L'||!h.bfx||!h.bfx.held) continue; const hd=h.bfx.held, by=hd.by;
    if(!live(h)){ h.bfx.held=null; continue; }
    if(!live(by)){ releaseHeld(F,h,'dead'); continue; }
    if(hd.kind==='swallow'){ const p=trailAt(by,16); h.x=p.x; h.y=p.y; } else { h.x=by.x+(by.dir||1)*20; h.y=by.y+1; }
    dot(F,h,hd.drain*h.maxhp*sim/1000);
    if(!live(h)){ continue; }
    const freed=F.bs.dmgTaken-hd.dmg0>=hd.free||F.t-hd.t0>=hd.max||by.entangled>0;
    if(freed){ ev(F,'freed:'+hd.kind); if(by.entangled>0) FX.float(by.x,by.y-50,'the kamand forces his grip!','gold'); releaseHeld(F,h,'free'); }
  }
}

/* =================================================================================================
   ADDS (div-lings, riders, mirages) — extra combatants pushed into F.all with their own small AI
   ================================================================================================= */
function pseudoFighter(name,cls,o){ o=o||{};
  const st=o.stats||{zur:12,tab:12,charkh:o.charkh||10,fan:10,del:14};
  return { id:'b'+(o.id||uid()), name, cls:cls||'pahlevan', stats:Object.assign({},st), caps:{zur:20,tab:20,charkh:20,fan:20},
    gear:Object.assign(newGear(),o.gear||{}), traits:[], fame:0, kills:0, wins:0, losses:0, epithet:'', hp:100, wound:0, wcond:100,
    skin:o.skin||2, tunic:0, hair:0, beard:2, houseCol:o.houseCol||'#3A2B22', training:'idle', post:-1, dead:false, origin:'khan', boss:o.boss, bossAdd:o.add, addP:o.addP, level:1, xp:0 }; }
function spawnAdd(F,kind,P){
  const mult=F.bs.hpMult||1;
  const f=pseudoFighter(P.name,'pahlevan',{add:kind,addP:P,charkh:P.charkh});
  const c=mkCombatant(f,'R',0,1);
  c.add=kind; c.addP=P; c.maxhp=c.hp=Math.max(1,Math.round(P.hp*(kind==='mirage'?1:mult))); c.armor=P.armor||0; c.shield=false; c.armed=true; c.speed=P.speed;
  c.bcharkh=P.charkh; c.bornT=F.t; c.lassoT=1e9; c.cool=1e9;
  c.bst={mode:'spawn',t:0,left:500,flash:0,hist:[],count:0,phase:0};
  F.all.push(c); F.bs.adds.push(c);
  return c; }
function vanishAdd(F,a,quiet){ a.yielded=true; a.gone=true; if(a.bst&&a.bst.z) dropZone(F,a.bst.z); if(!quiet) FX.float(a.x,a.y-30,'a mirage!','info'); FX.burst(a.x,a.y-8,'dust'); }
function addTick(c,F,sim){
  const st=c.bst; st.t+=sim; if(st.flash>0) st.flash-=sim;
  if(c.add==='rider') return riderTick(c,F,sim);
  const P=c.addP;
  switch(st.mode){
    case 'spawn': if(st.t>=st.left) setMode(c,'gap',200); break;
    case 'gap': c.state='circle'; if(st.t>=st.left){ st.T=nearestTo(c,freeHeroes(F)); if(st.T) setMode(c,'approach',0); else st.t=0; } break;
    case 'approach': { const T=st.T; if(!live(T)||bfx(T).held){ setMode(c,'gap',200); break; } const d=dist(c,T); c.target=T;
      if(d>P.range){ stepTo(c,T.x-(T.x>=c.x?1:-1)*P.range*0.8,T.y,c.speed,sim); c.state='approach'; if(st.t>4000) setMode(c,'gap',300); }
      else { faceTo(c,T); setMode(c,'windup',Math.max(BZ.minTell,P.tell)); st.z=coneAt(F,c,T,P.r,1.0,COL.light); st.z.owner=c; st.z.readable=false; st.z.light=true; st.z.dur=st.left; c.state='windup'; st.intent=ADD_INTENT; }
    } break;
    case 'windup': if(st.t>=st.left){ const z=st.z; st.z=null; st.intent=null; c.state='attack'; AU.sfx('whoosh'); if(z){ lightHit(F,c,z,P.dmg); dropZone(F,z); } setMode(c,'recover',P.rec); } break;
    case 'recover': if(st.t>=st.left){ c.state='circle'; setMode(c,'gap',RR(P.gap[0],P.gap[1])); } break;
    default: break;
  }
}
const ADD_INTENT={name:'Claw',icon:'claw',danger:0}, CHARGE_INTENT={name:'Charge',icon:'lunge',danger:1};
const RIDER_PERCH=[{x:90,y:160},{x:390,y:160},{x:80,y:236},{x:400,y:236},{x:240,y:152},{x:240,y:244}];
function riderTick(c,F,sim){
  const st=c.bst;
  switch(st.mode){
    case 'spawn': if(st.t>=st.left) setMode(c,'wait',800); break;
    case 'ride': { const done=stepTo(c,st.to.x,st.to.y,OW.riderSpeed,sim); c.state='approach'; if(done||st.t>5000) setMode(c,'wait',RR(900,1600)); } break;
    case 'wait': { c.state='circle'; const hs=freeHeroes(F), roped=hs.filter(h=>h.entangled>0), T=roped.length?nearestTo(c,roped):nearestTo(c,hs); faceTo(c,T);
      if(st.t>=st.left&&F.t>=(st.next||0)&&T){ // tell the charge: a dust line from here, through the target, across the sand
        const a=Math.atan2(T.y-c.y,T.x-c.x), L=Math.max(150,dist(c,T)+80);
        const x2=clamp(c.x+Math.cos(a)*L,66,414), y2=clamp(c.y+Math.sin(a)*L,151,244);
        st.z=mkZone(F,{shape:'line',x1:c.x,y1:c.y,x2,y2,w:18,col:'200,150,80',dust:true,dur:OW.chargeTell}); st.z.owner=c;
        setMode(c,'windup',OW.chargeTell); st.intent=CHARGE_INTENT; ev(F,'riderCharge'); rollReads(F,st.z,{blockable:true}); AU.sfx('growl'); faceTo(c,{x:x2}); }
      else if(st.t>=st.left+2400){ st.to=pick(RIDER_PERCH); setMode(c,'ride',0); } } break;
    case 'windup': c.state='windup'; if(st.t>=st.left){ st.intent=null; setMode(c,'charge',0); st.hit=[]; AU.sfx('thud'); Crowd.burst(); } break;
    case 'charge': { const z=st.z; if(!z){ setMode(c,'winded',OW.windedMs); break; }
      const done=stepTo(c,z.x2,z.y2,OW.chargeSpeed,sim); c.state='attack';
      if(Math.floor(st.t/60)!==Math.floor((st.t-sim)/60)) FX.burst(c.x-c.dir*10,c.y,'dust');
      for(const h of freeHeroes(F)){ if(st.hit.includes(h)||dist(h,c)>13) continue; st.hit.push(h); const b=bfx(h), re=b.react&&F.bs.zones.includes(b.react.z)?b.react.kind:null;
        if(re==='evade'){ FX.float(h.x,h.y-46,'dodged!','info'); F.bs.stats.dodged++; continue; }
        if(re==='brace'){ AU.sfx('clang'); fSpawnSpark(h.x,h.y); F.bs.stats.braced++; hurt(F,c,h,OW.charge*BZ.brace.dmgMul); dropZone(F,z); st.z=null; setMode(c,'stagger',1000); FX.float(c.x,c.y-40,'the horse balks!','info'); return; }
        hurt(F,c,h,OW.charge); if(live(h)) knock(h,c.x-c.dir*6,c.y,22,220); }
      if(done){ dropZone(F,z); st.z=null; setMode(c,'winded',OW.windedMs); } } break;
    case 'stagger': case 'winded': c.state='circle'; if(st.t>=st.left){ st.next=F.t+RR(OW.chargeEvery[0],OW.chargeEvery[1]); st.to=pick(RIDER_PERCH); setMode(c,'ride',0); } break;
    default: setMode(c,'wait',600);
  }
}

/* =================================================================================================
   OUR FIGHTERS — taken over only while a boss effect controls them (read / brace / knocked down /
   charmed / afraid / held / the boss is hidden / the spring / seeing through a mirage)
   ================================================================================================= */
function standFight(c,F,sim,allowMove,forceT){
  regen(c,sim); c.cool-=sim;
  if(c.swingT>0){ c.swingT-=sim; if(c.swingT<=0) c.state='circle'; return; }
  if(!c.armed&&!c.temp){ c.state='circle'; return; }
  const foes=forceT?[forceT]:foesUp(F); if(!foes.length){ c.state='circle'; return; }
  const T=forceT||((c.target&&foes.includes(c.target))?c.target:nearestTo(c,foes)); c.target=T; faceTo(c,T);
  const d=dist(c,T), reach=cReach(c);
  if(d<=reach+3){ if(c.cool<=0) doAttack(c,T); else c.state='circle'; }
  else if(allowMove){ c.state='approach'; stepTo(c,T.x-(T.x>=c.x?1:-1)*reach*0.8,T.y,c.speed*(c.sta<25?0.6:1),sim); faceTo(c,T); }
  else c.state='circle';
}
function heroAI(c,F,sim){
  const b=bfx(c), bs=F.bs, boss=bs.boss;
  if(b.held){ c.state='idle'; c.swingT=0; return true; }
  if(b.kb){ c.x+=b.kb.vx*sim; c.y+=b.kb.vy*sim; arenaClamp(c); b.kb.left-=sim; if(b.kb.left<=0) b.kb=null; c.state='idle'; c.swingT=0; return true; }
  if(b.kd>0){ b.kd-=sim; c.state='idle'; c.swingT=0; regen(c,sim*0.5); return true; }
  if(b.hes>0){ b.hes-=sim; c.state='circle'; return true; }
  if(b.fear>0){ b.fear-=sim; const src=boss&&live(boss)?boss:{x:240,y:200}; const away=c.x<src.x?-1:1;
    c.x+=away*c.speed*1.25*sim; c.y+=((c.x*7)%50+170-c.y)*0.002*sim; arenaClamp(c); c.dir=away; c.state='flee'; c.swingT=0; return true; }
  if(b.charm>0){ b.charm-=sim; const allies=freeHeroes(F).filter(h=>h!==c);
    if(allies.length) standFight(c,F,sim,true,nearestTo(c,allies)); else { c.state='circle'; c.y+=Math.sin(F.t*0.004)*0.02*sim; arenaClamp(c); }
    if(b.charm<=0){ c.target=null; FX.float(c.x,c.y-50,'comes to his senses','info'); }   // never leave a brother as the core AI's target
    return true; }
  if(c.target&&c.target.side===c.side) c.target=null;
  // NOTE: c.target must only ever hold a real combatant — the core's resolveHit reads t.f.stats from it.
  const walkTo=(x,y,spd)=>{ const done=stepTo(c,x,y,spd,sim); c.state=done?'circle':'approach'; if(!done&&boss) c.target=boss; return done; };
  if(F.t<bs.introUntil){ c.state='circle'; faceTo(c,boss); return true; }
  const re=b.react;
  if(re){ if(!bs.zones.includes(re.z)||F.t>re.until) b.react=null;
    else { regen(c,sim);
      if(re.kind==='evade'){ if(re.delay>0){ re.delay-=sim; standFight(c,F,sim,false); return true; }
        if(!re.dest) re.dest=escapePoint(F,c,re.z);
        c.swingT=0; const done=walkTo(re.dest.x,re.dest.y,c.speed*1.7);
        if(done&&boss) faceTo(c,boss); return true; }
      if(re.kind==='brace'){ c.state='block'; c.swingT=0; const src=re.z.owner||boss; if(src) faceTo(c,src); return true; }
      standFight(c,F,sim,false); return true; } }
  if(boss&&live(boss)&&boss.bst.hidden&&!foesUp(F).length){ regen(c,sim); c.swingT=0;
    const i=freeHeroes(F).indexOf(c), gx=210+i*26, gy=196+(i%2?14:-8);
    if(walkTo(gx,gy,c.speed*0.6)) c.dir=(Math.floor(F.t/900)+i)%2?1:-1;
    return true; }
  if(bs.spring){ const needs=c.hp<c.maxhp*0.5||(bs.thirst&&b.quench<=0&&c.hp<c.maxhp*0.8), inside=inZone(bs.spring,c.x,c.y,0);
    if(inside&&c.hp<c.maxhp*0.85&&(needs||b.atSpring)){ b.atSpring=true; standFight(c,F,sim,false); return true; }
    b.atSpring=false;
    if(needs){ regen(c,sim); c.swingT=Math.max(0,c.swingT-sim); walkTo(bs.spring.x,bs.spring.y,c.speed); return true; } }
  if(b.insight&&boss&&live(boss)&&F.all.some(a=>a.add==='mirage'&&live(a))){ standFight(c,F,sim,true,boss); return true; }
  return false;
}

/* =================================================================================================
   THE DIRECTOR — world effects that tick once per frame (thirst, noon, storm, poison, holds, calls UI)
   ================================================================================================= */
function director(F,sim){
  const bs=F.bs, D=DEFS[bs.key];
  restoreStash(F);
  // core quirk (09-arena.js): entangled counts down past zero and stays negative, and resolveHit tests `if(t.entangled)`,
  // so one lasso would leave a target at +30% damage and unable to dodge for the rest of the fight. Normalise it here.
  for(const c of F.all) if(c.entangled<0) c.entangled=0;
  for(const c of F.all){ if(c.side!=='L'||!live(c)) continue; const b=bfx(c);
    if(b.psn>0){ b.psn-=sim; dot(F,c,b.psnDps*sim/1000); }
    if(b.quench>0) b.quench-=sim; }
  const boss=bs.boss;
  if(boss&&live(boss)){ const st=boss.bst;
    if(boss.entangled>0&&!st.entSeen){ st.entSeen=true;                     // a kamand only pauses a boss (its telegraph freezes)
      if(D.ropeMul!=null&&D.ropeMul!==1&&bs.key!=='peri') boss.entangled*=D.ropeMul;
      FX.float(boss.x,boss.y-(D.height||30)-8,st.mode==='windup'?'the kamand checks him mid-swing!':'roped!','gold'); ev(F,'roped'); }
    if(boss.entangled<=0) st.entSeen=false; }
  if(bs.threat) for(const i in bs.threat) bs.threat[i]*=Math.pow(0.9,sim/1000);        // grudges fade (~10%/s)
  if(D.tick) D.tick(F,sim);
  tickHeld(F,sim);
  if(bs.halaT&&bs.halaT<F.t) bs.halaT=0;
  if(F.t-bs.uiT>150){ bs.uiT=F.t; refreshCalls(F); }
}

/* =================================================================================================
   MORSHED'S CALLS — 2 charges (3 with a master Morshed): Hazar! in a wind-up, Hala! in a recovery
   ================================================================================================= */
function maxCharges(){ const m=S&&S.staff&&S.staff.morshed; if(!m||!m.hired) return 0; return m.lvl>=3?BZ.chargesMaster:BZ.charges; }
function callAvail(F){ const bs=F&&F.bs; const o={hazar:false,hala:false,yazdan:false,sistan:false};
  if(!bs||F.over||bs.charges<=0||F.t<bs.introUntil) return o;
  const boss=bs.boss;
  o.hazar=bs.zones.some(z=>!z.light&&!z.called&&(z.readable!==false||z.song||z.roar));
  o.hala=!!(boss&&live(boss)&&punishable(boss))&&!(bs.halaT>F.t);
  o.yazdan=bs.key==='peri'&&boss&&live(boss)&&boss.bst.veiled;
  o.sistan=bs.key==='arzhang'&&(heroes(F).some(h=>bfx(h).fear>0&&!(bfx(h).steel>F.t))||bs.zones.some(z=>z.roar&&!z.called));
  return o; }
function callsHTML(F){ const bs=F.bs, a=callAvail(F), n=bs.charges, m=bs.maxCharges;
  const btn=(v,label,tip,on)=>`<button class="pixbtn small ${on?'gold':''}" data-a="bosscall" data-v="${v}" ${on?'':'disabled'} title="${esc(tip)}">${label}</button>`;
  let h=btn('hazar','Hazar!','Beware! Use while a blow is being wound up: every man in the marked ground steps out or braces. (key Q)',a.hazar)
    +btn('hala','Hala!','Now! Use while the beast recovers: +50% damage for 2 seconds. (key W)',a.hala);
  if(bs.key==='peri') h+=btn('yazdan','Be Nam-e Yazdan','In the Name of Yazdan: the glamour breaks and the veil falls. (key E)',a.yazdan);
  if(bs.key==='arzhang') h+=btn('sistan','Na\'re-ye Sistan','The war-cry of Sistan: fear leaves your men, and the next roar will not move them. (key E)',a.sistan);
  h+=`<span class="muted" title="The Morshed's calls left in this trial">Morshed ${'●'.repeat(Math.max(0,n))}${'○'.repeat(Math.max(0,m-n))}</span>`;
  return h; }
function refreshCalls(F){ const box=typeof document!=='undefined'&&document.getElementById('bosscalls'); if(!box||!F||!F.bs) return;
  const a=callAvail(F), sig=F.bs.charges+'|'+a.hazar+a.hala+a.yazdan+a.sistan+'|'+!!F.over;
  if(box.dataset.sig===sig) return; box.dataset.sig=sig; box.innerHTML=F.over?'<span class="muted">The trial is decided.</span>':callsHTML(F); }
function useCall(F,kind){
  if(!F||!F.bs||F.over||RT.modal) return false;
  const bs=F.bs, a=callAvail(F); if(!a[kind]) return false;
  bs.charges--; bs.stats.calls++;
  AU.sfx('zang'); AU.sfx('thud');
  if(kind==='hazar'){ bs.hazarT=F.t+700;
    for(const z of bs.zones){ if(z.light) continue; z.called=true;
      if(z.song){ bs.songWard=true; continue; }
      if(z.roar){ for(const h of freeHeroes(F)) bfx(h).steel=F.t+3000; continue; }
      for(const h of freeHeroes(F)){ if(!canReact(h)) continue; const b=bfx(h), inside=inZone(z,h.x,h.y,4);
        if(b.react&&b.react.z!==z&&(b.react.kind==='evade'||b.react.kind==='brace')) continue;
        if(!inside&&b.react&&b.react.z===z) continue;
        const br=braceChance(h)>0&&z.readable!==false;
        b.react={kind:inside?(br?'brace':'evade'):'hold', z, until:F.t+z.dur+2500, dest:null, delay:0}; } }
    banner(F,'HAZAR!','beware — the Morshed\'s drum warns every man'); }
  if(kind==='hala'){ bs.halaT=F.t+BZ.halaMs; for(const h of freeHeroes(F)){ h.cool=Math.min(h.cool,0); } banner(F,'HALA!','now — strike while it reels (+50%)'); }
  if(kind==='yazdan'){ breakVeil(F,bs.boss,'name'); FX.flash('#FFF6C0',300); }
  if(kind==='sistan'){ for(const z of bs.zones) if(z.roar) z.called=true; for(const h of heroes(F)){ const b=bfx(h); b.fear=0; b.steel=F.t+AR.sistanMs; } banner(F,'NA\'RE-YE SISTAN!','the war-cry of Sistan — no man of yours will run'); }
  Crowd.burst(); F.crowd=clamp(F.crowd+4,0,100);
  refreshCalls(F);
  return true;
}
ACTIONS.bosscall=(el,ds)=>{ useCall(RT.fight,ds.v); };
if(typeof document!=='undefined') document.addEventListener('keydown',e=>{
  if(RT.mode!=='arena'||!RT.fight||!RT.fight.bs||RT.modal||e.repeat) return;
  if(e.target&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k=(e.key||'').toLowerCase(), F=RT.fight;
  if(k==='q') useCall(F,'hazar'); else if(k==='w') useCall(F,'hala');
  else if(k==='e') useCall(F,F.bs.key==='peri'?'yazdan':'sistan');
});

/* =================================================================================================
   HOOKS
   ================================================================================================= */
function tuneOf(key){ return (BZ.tune&&BZ.tune[key])||{}; }
function hpMultFor(diff,key){ return (BZ.diffHp[diff]||1)*(tuneOf(key).hp||1); }
HOOKS.combatantInit.push((c,f)=>{
  if(!f||!f.boss||f.bossAdd||!DEFS[f.boss]) return;
  const D=DEFS[f.boss], P=PEND||{diff:(S&&S.diff)||'pahlevan',opts:{}};
  const mult=hpMultFor(P.diff,f.boss);
  c.boss=f.boss; c.maxhp=c.hp=Math.round(D.hp*mult); c.armor=D.armor; c.shield=false; c.shieldT=0; c.armed=true; c.wTier=0;
  c.speed=D.speed; c.bcharkh=D.charkh; c.lassoT=1e9; c.cool=1e9; c.dmgMul=1; c.firstHit=false;
  c.bst={mode:'intro',t:0,left:0,phase:0,hist:[],count:0,flash:0,hidden:false,spd:D.speed};
  c.noTag=true; c.noRing=true;   // the boss has its own HUD bar and shadow
});
HOOKS.fightStart.push(F=>{
  const cfg=F.cfg; if(!cfg||cfg.kind!=='khan'||!DEFS[cfg.khan]) return;
  const key=cfg.khan, D=DEFS[key], boss=F.all.find(c=>c.boss===key&&!c.add); if(!boss) return;
  const P=PEND||{diff:(S&&S.diff)||'pahlevan',opts:{}};
  F.music='boss:'+key; F.noCrowd=true;
  for(const a of F.all) if(a.add){ a.noTag=true; if(a.add==='mirage') a.noRing=true; }
  const mc=maxCharges();
  F.bs={ key, boss, zones:[], zid:0, adds:F.all.filter(c=>c.add), t0:F.t, introUntil:F.t+BZ.introMs, opts:P.opts||{}, diff:P.diff, hpMult:hpMultFor(P.diff,key),
    charges:mc, maxCharges:mc, halaT:0, hazarT:0, banner:null, stash:[], uiT:-1e9, dmgTaken:0, ghost:1, lastT:F.t,
    stats:{tells:0,read:0,dodged:0,braced:0,calls:0} };
  const L=F.all.filter(c=>c.side==='L');
  L.forEach((c,i)=>{ c.x=118-(i%2)*16; c.y=L.length===1?196:172+i*30; c.dir=1; bfx(c); });
  boss.x=350; boss.y=196; boss.dir=-1;
  if(D.start) D.start(F,boss);
  banner(F,('The '+(KORD[D.khan]||'')+' Khan').toUpperCase(),D.title,true);
  AU.sfx(key==='lion'?'roar':key==='azhdaha'?'hiss':'boom');
});
HOOKS.combatantAI.push((c,F,sim)=>{
  const bs=F&&F.bs; if(!bs) return false;
  if(bs.lastT!==F.t){ bs.lastT=F.t; try{ director(F,sim); }catch(e){ console.error('bosses director:', e&&e.stack||e); } }
  if(c.boss&&c.bst){ bossTick(c,F,sim); return true; }
  if(c.add&&c.bst){ addTick(c,F,sim); return true; }
  if(c.side==='L') return heroAI(c,F,sim);
  return false;
});
HOOKS.modifyHit.push(hc=>{
  const F=hc.F, bs=F&&F.bs; if(!bs) return;
  const a=hc.a, t=hc.t;
  if(hc.bossHit) return;                                        // our own boss→hero blows (built by hurt())
  if(t&&t.side==='R'&&(t.boss||t.add)){
    if(t.bst&&t.bst.hidden){ hc.dmg=0; hc.crit=false; return; }
    let m=1;
    if(t.boss){ const st=t.bst, D=DEFS[t.boss];
      if(punishable(t)) m*=st.belly?AZ.bellyMul:BZ.recoverMul;
      if(st.mode==='sleep') m*=WD.sleepMul;
      if(D.modify) D.modify(hc,F,t); }
    else if(punishable(t)) m*=BZ.recoverMul;
    if(t.entangled>0) m*=BZ.ropedMul/1.3;                           // the core adds +30% vs a roped man; a beast shrugs most of that off
    if(bs.noon&&(t.boss==='arzhang'||t.add==='divling')) m*=AR.noonMul;
    if(a&&a.side==='L'&&bs.halaT>F.t) m*=BZ.halaMul;
    if(a&&a.side==='L'&&bs.storm&&!hasBless('atar')&&!hasBless('mithra')) m*=WD.stormMul;
    hc.dmg*=m;
  }
  if(a&&t&&a.side==='L'&&t.side==='L'&&a.bfx&&a.bfx.charm>0) hc.dmg*=PE.charmMul;
});
HOOKS.afterHit.push(hc=>{
  const F=hc.F, bs=F&&F.bs; if(!bs) return;
  const t=hc.t, a=hc.a;
  if(t&&(t.boss||t.add)&&t.side==='R'){
    if(t.bst) t.bst.flash=110;
    if(t.boss){ bs.dmgTaken+=Math.max(0,hc.dmg); if(a&&a.side==='L'){ const th=bs.threat||(bs.threat={}), i=F.all.indexOf(a); th[i]=(th[i]||0)+hc.dmg; } }
    if(t.boss==='owlad'&&!t.yielded&&t.hp<=t.maxhp*OW.yieldAt){ owladYields(F,t); return; }
    if(t.boss==='arzhang'&&hc.crit&&t.hp>0&&t.hp<=t.maxhp*AR.execAt){ t.hp=0; banner(F,'ONE BLOW','the head of Arzhang rolls in the dust'); }
    if(t.hp<=0) killBossThing(F,t,a);
    if(t.boss==='arzhang'&&a&&a.side==='L'&&t.hp>0&&t.hp<=t.maxhp*AR.execAt&&!bs.execHint){ bs.execHint=true; FX.float(t.x,t.y-56,'his neck is open — a true blow ends him','gold'); }
  }
  if(a&&t&&a.side==='L'&&t.side==='L'&&t.hp<=0) t.hp=1;            // a charmed man never lands the killing blow on his brother
});
function killBossThing(F,t,by){
  const bs=F.bs; t.hp=0.0001;
  if(t.add==='mirage'){ vanishAdd(F,t); return; }
  t.dead=true; if(by&&by.side==='L'&&typeof recordKill==='function') recordKill(F,by,t);   // the hero who struck the last blow keeps the kill
  if(t.bst&&t.bst.z){ dropZone(F,t.bst.z); t.bst.z=null; }
  if(t.boss){ const D=DEFS[t.boss]; t.bst.hidden=false; cancelMove(t,F); t.bst.mode='dead';
    F.slowmo=Math.max(F.slowmo,900); FX.shake(0.9); FX.flash('#FFF6D0',200); FX.hitstop(160); AU.sfx('boom'); AU.sfx('roar'); Crowd.burst(); F.crowd=clamp(F.crowd+15,0,100);
    fSpawnBlood(t.x,t.y,22,true); bs.bossDead=true; bs.zones.length=0;
    if(!(bs.banner&&bs.banner.text==='ONE BLOW'&&F.t-bs.banner.t<100)) banner(F,D.deathLine||'THE TRIAL IS WON',D.title);
    for(const a of F.all) if(a.add&&live(a)){ if(a.add==='mirage') vanishAdd(F,a,true); else { a.yielded=true; a.gone=a.add!=='rider'; if(a.gone) FX.burst(a.x,a.y-8,'dust'); } }
    for(const h of F.all) if(h.bfx&&h.bfx.held) releaseHeld(F,h,'dead');
  } else { fSpawnBlood(t.x,t.y,10,false); AU.sfx('thud'); FX.burst(t.x,t.y-6,'blood'); F.crowd=clamp(F.crowd+4,0,100); }
}
HOOKS.fightEnd.push((F,won)=>{
  const bs=F.bs; if(!bs) return;
  restoreStash(F);
  bs.over=true; bs.won=!!won;
  for(const h of F.all) if(h.bfx&&h.bfx.held) releaseHeld(F,h,'end');
  for(const h of F.all) if(h.bfx){ h.bfx.react=null; h.bfx.charm=0; h.bfx.fear=0; }
  bs.zones.length=0;
  Bosses.lastOutcome={ key:bs.key, won:!!won, owladYielded:!!bs.owladYielded, fightMs:Math.round(F.t-bs.t0), stats:Object.assign({},bs.stats),
    bossHpPct:bs.boss?clamp(bs.boss.hp/bs.boss.maxhp,0,1):0, difficulty:bs.diff, lethal:F.cfg.type==='blood' };
  F.bossOutcome=Bosses.lastOutcome;
  refreshCalls(F);
});
HOOKS.fightResult.push((F,lines,won)=>{
  const bs=F.bs; if(!bs) return; const D=DEFS[bs.key], s=bs.stats;
  if(!bs.owladYielded&&won&&D.winLine) lines.push(esc(D.winLine));
  lines.push(`<span class="muted">${esc(D.title)} — ${Math.round((F.t-bs.t0)/1000)} s on the sand · ${s.read} of ${s.tells} tells read${s.dodged||s.braced?` (${s.dodged} dodged, ${s.braced} braced)`:''}${s.calls?` · ${s.calls} of the Morshed's calls`:''}.</span>`);
});
HOOKS.actionBar.push(()=>{
  const F=RT.fight; if(RT.mode!=='arena'||!F||!F.bs) return '';
  return `<div class="row" id="bosscalls" data-sig="">${F.over?'<span class="muted">The trial is decided.</span>':callsHTML(F)}</div>`;
});

/* ---- hide the core's little HP bar under big bosses: park x off-canvas between our draw and the core's bar,
        then restore before anything else reads it (ground/overlay hooks and the next logic tick). ---- */
function stashHide(F,c){ if(c._sx==null){ c._sx=c.x; c.x=-9999; F.bs.stash.push(c); } }
function restoreStash(F){ const s=F.bs&&F.bs.stash; if(!s||!s.length) return; for(const c of s){ if(c._sx!=null){ c.x=c._sx; c._sx=null; } } s.length=0; }

HOOKS.drawCombatant.push((c)=>{
  const F=RT.fight; if(!F||!F.bs) return false;
  if(c.boss&&c.bst){ c.noTag=c.noRing=true; try{ DEFS[c.boss].draw(c,F); drawRopeRings(c); }catch(e){ console.error('boss draw:',e&&e.stack||e); } return true; }
  if(c.add&&c.bst){ c.noTag=true; c.noRing=!!c.gone||c.add==='mirage'; if(!c.gone) drawAddC(c,F); return true; }   // adds draw their own small bars; a mirage casts no ring (only the real Ghul has a shadow)
  if(c.side==='L'&&c.bfx){ const b=c.bfx;
    c.noTag=c.noRing=c.noPush=!!b.held;
    if(b.held) return true;
    if((b.kd>0||b.kb)&&!c.dead&&!c.kneel&&!c.yielded){ drawBig(c.x,c.y,{skin:c.f.skin,tunic:c.f.tunic,hair:c.f.hair,beard:c.f.beard,cls:c.cls,gear:c.f.gear,pose:'rest',frame:0,dir:c.dir,noWeapon:true,hideShield:!c.shield});
      const k=Math.floor(F.t/120)%4; px(c.x-5+k*3,c.y-30,2,2,'#F6E27A'); px(c.x+4-k*2,c.y-32,1,1,'#FFFFFF'); return true; }
  }
  return false;
});
function drawRopeRings(c){ if(!(c.entangled>0)) return; const h=(DEFS[c.boss]&&DEFS[c.boss].height)||30; CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1;
  for(let i=0;i<3;i++){ CTX.beginPath(); CTX.ellipse(c.x,c.y-h*0.3-i*5,10+h*0.1,3,0,0,TAU); CTX.stroke(); } }
HOOKS.drawArenaBackdrop.push(F=>{
  if(!F.bs) return false;
  try{ drawBackdrop(F); }catch(e){ console.error('boss backdrop:',e&&e.stack||e); }
  return true;
});
HOOKS.drawArenaGround.push(F=>{
  if(!F.bs) return;
  restoreStash(F);
  try{ drawGroundExtras(F); for(const z of F.bs.zones) drawZone(F,z,false); }catch(e){ console.error('boss ground:',e&&e.stack||e); }
});
HOOKS.drawArenaOverlay.push(F=>{
  if(!F.bs) return;
  restoreStash(F);
  try{ drawOverlay(F); }catch(e){ console.error('boss overlay:',e&&e.stack||e); }
});

/* =================================================================================================
   DRAWING — zones, intent icons, HUD, darkness
   ================================================================================================= */
function drawZone(F,z,glow){
  const p=zoneProg(F,z), left=(1-p)*(z.dur||600), blink=left<200&&Math.floor(F.t/50)%2===0;
  const col=z.col, light=!!z.light;
  CTX.lineWidth=1;
  if(z.shape==='circle'||z.shape==='ring'){
    const r=z.r, ry=r*0.55;
    if(z.boulder){ const k=0.35+0.65*p; if(!glow){ CTX.fillStyle=rgba('15,10,8',0.18+0.45*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,r*k,ry*k,0,0,TAU); CTX.fill(); }
      CTX.strokeStyle=blink?'rgba(255,255,255,0.9)':rgba('240,220,200',0.35+0.5*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,r,ry,0,0,TAU); CTX.stroke(); return; }
    if(z.shape==='ring'&&z.rNow!=null){ CTX.strokeStyle=rgba(col,0.85); CTX.lineWidth=2; CTX.beginPath(); CTX.ellipse(z.x,z.y,Math.max(1,z.rNow),Math.max(1,z.rNow*0.55),0,0,TAU); CTX.stroke(); CTX.lineWidth=1; return; }
    if(!glow){ CTX.fillStyle=rgba(col,(light?0.06:0.12)+(light?0.1:0.16)*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,r,ry,0,0,TAU); CTX.fill();
      if(z.shape==='circle'){ CTX.fillStyle=rgba(col,(light?0.12:0.22)+0.25*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,Math.max(1,r*p),Math.max(1,ry*p),0,0,TAU); CTX.fill(); }
      else { CTX.strokeStyle=rgba(col,0.3+0.4*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,Math.max(1,r*p),Math.max(1,ry*p),0,0,TAU); CTX.stroke(); } }
    CTX.strokeStyle=blink?'rgba(255,255,255,0.95)':rgba(col,(glow?0.55:0.5)+0.45*p); CTX.beginPath(); CTX.ellipse(z.x,z.y,r,ry,0,0,TAU); CTX.stroke();
    if(z.dust&&!glow){ for(let i=0;i<8;i++){ const a=i*TAU/8+F.t*0.001; const rr=r*(0.6+0.4*((i*37)%10)/10); px(z.x+Math.cos(a)*rr,z.y+Math.sin(a)*rr*0.55,2,1,'#8A7A5A'); }
      CTX.strokeStyle=rgba('40,26,16',0.5*p); CTX.beginPath(); CTX.moveTo(z.x-r*0.5,z.y); CTX.lineTo(z.x-2,z.y-2); CTX.lineTo(z.x+r*0.4,z.y+3); CTX.moveTo(z.x,z.y-ry*0.7); CTX.lineTo(z.x+3,z.y+ry*0.6); CTX.stroke(); }
    if(z.song&&!glow){ const src=z.src; if(src&&live(src)){ for(let i=0;i<4;i++){ const q=((F.t*0.0012)+i/4)%1; const nx=lerp(src.x,z.x,q), ny=lerp(src.y-30,z.y-26,q)-Math.sin(q*PI)*22; drawIcon('note',nx-3,ny-3,'#F7B8E8',true); } } }
  } else if(z.shape==='cone'){
    const steps=14, ang0=z.dir-z.ang, ang1=z.dir+z.ang;
    const path=(rr)=>{ CTX.beginPath(); CTX.moveTo(z.x,z.y); for(let i=0;i<=steps;i++){ const a=lerp(ang0,ang1,i/steps); CTX.lineTo(z.x+Math.cos(a)*rr,z.y+Math.sin(a)*rr*0.55); } CTX.closePath(); };
    if(!glow){ path(z.r); CTX.fillStyle=rgba(col,(light?0.06:0.12)+(light?0.1:0.16)*p); CTX.fill(); path(Math.max(1,z.r*p)); CTX.fillStyle=rgba(col,(light?0.1:0.2)+0.22*p); CTX.fill(); }
    path(z.r); CTX.strokeStyle=blink?'rgba(255,255,255,0.95)':rgba(col,0.45+0.45*p); CTX.stroke();
  } else if(z.shape==='line'){
    const dx=z.x2-z.x1, dy=z.y2-z.y1, L=Math.hypot(dx,dy)||1, nx=-dy/L*z.w/2, ny=dx/L*z.w/2;
    const quad=(k)=>{ CTX.beginPath(); CTX.moveTo(z.x1+nx,z.y1+ny); CTX.lineTo(z.x1+dx*k+nx,z.y1+dy*k+ny); CTX.lineTo(z.x1+dx*k-nx,z.y1+dy*k-ny); CTX.lineTo(z.x1-nx,z.y1-ny); CTX.closePath(); };
    if(!glow){ quad(1); CTX.fillStyle=rgba(col,0.1+0.16*p); CTX.fill(); quad(Math.max(0.02,p)); CTX.fillStyle=rgba(col,0.2+0.22*p); CTX.fill();
      if(z.dust){ for(let i=0;i<10;i++){ const k=((i/10)+F.t*0.0005)%1; px(z.x1+dx*k+Math.sin(i*3)*z.w*0.3,z.y1+dy*k,2,1,'#8A6A40'); } } }
    quad(1); CTX.strokeStyle=blink?'rgba(255,255,255,0.95)':rgba(col,0.45+0.45*p); CTX.stroke();
    const hx=z.x2, hy=z.y2, ux=dx/L, uy=dy/L; CTX.beginPath(); CTX.moveTo(hx,hy); CTX.lineTo(hx-ux*8+(-uy)*5,hy-uy*8+ux*5); CTX.moveTo(hx,hy); CTX.lineTo(hx-ux*8-(-uy)*5,hy-uy*8-ux*5); CTX.stroke();
  }
  if(z.arrow&&!glow&&z.arrow.bst&&!z.arrow.bst.hidden){ const s=z.arrow; const sx=s.x, sy=s.y-6, ex=z.x, ey=z.y; const L=Math.hypot(ex-sx,ey-sy);
    if(L>18){ CTX.strokeStyle=rgba(col,0.35+0.5*p); CTX.setLineDash&&CTX.setLineDash([3,3]); CTX.beginPath(); CTX.moveTo(sx,sy); CTX.quadraticCurveTo((sx+ex)/2,Math.min(sy,ey)-18,ex,ey-4); CTX.stroke(); CTX.setLineDash&&CTX.setLineDash([]); } }
}
const ICONS={
  claw:['#.#.#..','.#.#.#.','.#.#.#.','..#.#.#','..#.#.#'],
  pounce:['...#...','...#...','...#...','#..#..#','.#.#.#.','..###..','...#...'],
  roar:['.#..#..','#.#..#.','#.#..#.','#.#..#.','.#..#..'],
  breath:['...#...','..###..','.#####.','#######','#######','.#####.','..###..'],
  vanish:['#.....#','.#...#.','..#.#..','...#...','#.....#','.#...#.','..#.#..'],
  song:['...###.','...#.##','...#...','...#...','.###...','####...','.##....'],
  note:['..##','..#.','..#.','###.','##..'],
  lunge:['#..#...','.#..#..','..#..#.','...#..#','..#..#.','.#..#..','#..#...'],
  slam:['.#####.','.#####.','...#...','...#...','...#...','...#...','..###..'],
  sweep:['.####..','#....#.','#.....#','#...###','#....#.'],
  lasso:['..###..','.#...#.','#.....#','.#...#.','..###..','....#..','.....##'],
  grab:['.#.#.#.','.#.#.#.','.#####.','######.','.#####.','..###..'],
  eye:['..###..','.#...#.','#..#..#','.#...#.','..###..'],
  bite:['#.#.#.#','.#####.','.......','.......','.#####.','#.#.#.#'],
  tail:['..###..','.#.....','..##...','....#..','.....#.','..###..'],
  rock:['..###..','.#####.','#######','#######','.#####.'],
  zzz:['#####..','...#...','..#....','#####..','....###','.....#.','....###'],
  challenge:['#.....#','.#...#.','..#.#..','...#...','..#.#..','.#...#.','##...##'],
  shriek:['#..#..#','.#.#.#.','..###..','#######','..###..','.#.#.#.','#..#..#'],
  open:['.###.','.###.','.###.','.###.','..#..','.....','.###.'],
  heart:['.#.#.','#####','#####','.###.','..#..'],
  drop:['..#..','.###.','#####','#####','.###.'],
};
function drawIcon(k,x,y,col,bare){ const bm=ICONS[k]; if(!bm) return; x=Math.round(x); y=Math.round(y);
  if(!bare){ const w=bm[0].length+2, h=bm.length+2; px(x-1,y-1,w,h,'#1E1410'); px(x-1,y-1,w,1,'#3A2A1E'); }
  for(let j=0;j<bm.length;j++){ const row=bm[j]; for(let i=0;i<row.length;i++) if(row[i]==='#'){ if(bare) px(x+i+1,y+j+1,1,1,'#1E1410'); px(x+i,y+j,1,1,col); } } }
function dangerCol(d){ return d>=2?'#FF5A4A':d===1?'#F6A24A':'#F6ECC9'; }
function drawIntent(F,c,h){
  const st=c.bst; if(!st||c.dead||!live(c)) return;
  const x=Math.round(c.x), y=Math.round(c.y-(st.hop||0)-h-12);
  if(punishable(c)){ const blink=Math.floor(F.t/140)%2; drawIcon('open',x-3,y,blink?'#FFE27A':'#E3B93C'); if(c.boss) say('OPEN',x,y-3,{size:9,col:'#FFE27A',align:'center'}); return; }
  if(st.mode==='sleep'){ drawIcon('zzz',x-4+Math.round(Math.sin(F.t*0.003)*2),y-Math.round((F.t*0.01)%6),'#CFE0FF',true); return; }
  const mv=st.intent; if(!mv||!mv.icon) return;
  const ramp=st.mode==='windup'?clamp(st.t/Math.max(1,st.left),0,1):0;
  const late=st.mode==='windup'&&st.left-st.t<200&&Math.floor(F.t/50)%2===0;
  const col=late?'#FFFFFF':dangerCol(mv.danger||0);
  drawIcon(mv.icon,x-4,y-Math.round(ramp*2),col);
  if(st.mode==='windup'&&c.boss){ px(x-6,y+9,12,1,'#1E1410'); px(x-6,y+9,Math.round(12*ramp),1,col); }
}
function drawHud(F){
  const bs=F.bs, c=bs.boss, D=DEFS[bs.key]; if(!c) return;
  const x0=120, w=240, y0=15;
  px(x0-6,3,w+12,28,'#1E1410'); px(x0-5,4,w+10,26,'#2E2218'); px(x0-5,4,w+10,1,'#5C4A2E');
  say(D.hudName,240,12,{size:10,col:'#F6ECC9',align:'center'});
  const pct=clamp(c.hp/c.maxhp,0,1); bs.ghost=bs.ghost>pct?Math.max(pct,bs.ghost-0.004):pct;
  const open=punishable(c);
  px(x0-1,y0-1,w+2,7,open&&Math.floor(F.t/140)%2?'#FFE27A':'#0E0A08');
  px(x0,y0,w,5,'#4A1810'); px(x0,y0,Math.round(w*bs.ghost),5,'#E8C8A0');
  px(x0,y0,Math.round(w*pct),5,open?'#E3B93C':(c.bst.veiled?'#C07AC0':'#C0392B')); px(x0,y0,Math.round(w*pct),1,'rgba(255,255,255,0.25)');
  for(let i=1;i<D.phases.length;i++){ const tx=x0+Math.round(w*D.phases[i].at); px(tx,y0-2,1,9,'#F6ECC9'); }
  if(bs.key==='owlad') { const tx=x0+Math.round(w*OW.yieldAt); px(tx,y0-2,1,9,'#9FE2A0'); }
  // status (left) and the coming move (right)
  let status='';
  if(c.dead) status='SLAIN'; else if(bs.owladYielded) status='YIELDED';
  else if(c.bst.mode==='sleep') status='ASLEEP — ×1.5';
  else if(open) status=c.bst.belly?'BELLY OPEN — ×1.6':'RECOVERING — +25%';
  else if(c.bst.veiled) status='VEILED — ½ damage, heals';
  else if(bs.challenge) status='DUEL: '+String(bs.challenge.champ.name).toUpperCase();
  else if(bs.storm) status='THE STORM'+(hasBless('atar')||hasBless('mithra')?' (your aim holds)':' — −25% aim');
  else if(D.phases[c.bst.phase]&&D.phases[c.bst.phase].name) status=D.phases[c.bst.phase].name;
  if(bs.halaT>F.t) status='HALA! +50%';
  say(status,x0,28,{size:9,col:open||bs.halaT>F.t?'#FFE27A':'#CDB98A'});
  const mv=c.bst.intent; if(mv&&!c.dead&&live(c)) say('> '+mv.name.toUpperCase(),x0+w,28,{size:9,col:dangerCol(mv.danger||0),align:'right'});
  // khan-specific gauges
  if(bs.key==='thirst') drawThirstGauge(F);
  if(bs.key==='arzhang') drawSunDial(F);
}
function drawThirstGauge(F){ const bs=F.bs; px(6,4,98,24,'#1E1410'); px(7,5,96,22,'#3A2618');
  for(let i=0;i<TH.maxSkins;i++){ const has=i<bs.skins; px(10+i*9,8,6,8,has?'#8A6A3A':'#4A3A2A'); px(11+i*9,7,4,2,has?'#6A4A28':'#3A2A1E'); if(has) px(11+i*9,10,4,4,'#2FA7A0'); }
  if(!bs.thirst){ const s=Math.max(0,Math.ceil((bs.thirstAt-F.t)/1000)); say('THIRST IN '+s+'s',40,15,{size:9,col:'#CDE7F0'}); }
  else { const k=Math.floor(F.t/300)%2; drawIcon('drop',40,9,k?'#FF6A5A':'#C0392B',true); say('THIRST',50,15,{size:10,col:'#FF8B7B'}); }
  if(bs.spring) say('the spring flows',10,25,{size:8,col:'#9FE2E0'}); else if(bs.ram&&bs.ram.st!=='gone') say('follow the ram!',10,25,{size:8,col:'#F6ECC9'}); }
function drawSunDial(F){ const bs=F.bs, cx=440, cy=26; px(400,4,76,26,'#1E1410'); px(401,5,74,24,'#3A2E22');
  CTX.fillStyle='#8A7A5A'; CTX.beginPath(); CTX.arc(cx,cy,18,PI,TAU); CTX.fill();
  const nA=PI+(AR.noonStart/AR.noonCycle)*PI, nB=PI+((AR.noonStart+AR.noonMs)/AR.noonCycle)*PI;
  CTX.fillStyle=bs.noon?'#FFE27A':'#C9A055'; CTX.beginPath(); CTX.moveTo(cx,cy); CTX.arc(cx,cy,18,nA,nB); CTX.closePath(); CTX.fill();
  const a=PI+(bs.dial||0)*PI; CTX.strokeStyle='#1E1410'; CTX.lineWidth=2; CTX.beginPath(); CTX.moveTo(cx,cy); CTX.lineTo(cx+Math.cos(a)*17,cy+Math.sin(a)*17); CTX.stroke(); CTX.lineWidth=1;
  say(bs.noon?'NOON':'sun-dial',406,14,{size:9,col:bs.noon?'#FFE27A':'#CDB98A'}); }
let DK=null;
function darkLayer(amb,lights){
  if(typeof document==='undefined') return;
  if(!DK){ DK=document.createElement('canvas'); DK.width=240; DK.height=135; }
  const g=DK.getContext&&DK.getContext('2d'); if(!g) return;
  g.globalCompositeOperation='source-over'; g.clearRect(0,0,240,135); g.fillStyle=amb; g.fillRect(0,0,240,135);
  g.globalCompositeOperation='destination-out';
  for(const L of lights){ const gr=g.createRadialGradient(L.x/2,L.y/2,0,L.x/2,L.y/2,L.r/2); gr.addColorStop(0,'rgba(0,0,0,'+(L.a||1)+')'); gr.addColorStop(0.6,'rgba(0,0,0,'+(L.a||1)*0.8+')'); gr.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=gr; g.beginPath(); g.arc(L.x/2,L.y/2,L.r/2,0,TAU); g.fill(); }
  g.globalCompositeOperation='source-over';
  CTX.drawImage(DK,0,0,480,270);
}
function drawOverlay(F){
  const bs=F.bs, D=DEFS[bs.key], boss=bs.boss;
  // foreground scenery
  if(D.arena==='reeds') drawFrontReeds(F);
  if(D.arena==='dust') drawDustHaze(F);
  // darkness: the night pass, the cave, the storm
  if(bs.key==='azhdaha'){ const atar=hasBless('atar'); const L=TORCHES.map(t=>({x:t.x,y:t.y-12,r:atar?120:86}));
    for(const h of heroes(F)) L.push({x:h.x,y:h.y-14,r:atar?64:44,a:0.9}); if(boss&&live(boss)&&!boss.bst.hidden) L.push({x:boss.x,y:boss.y-18,r:30,a:0.5});
    for(const z of bs.zones) if(!z.light) L.push({x:z.x!=null?z.x:(z.x1+z.x2)/2,y:z.y!=null?z.y:(z.y1+z.y2)/2,r:40,a:0.6});
    darkLayer(atar?'rgba(10,10,28,0.62)':'rgba(8,8,24,0.8)',L); drawEyesInDark(F); for(const z of bs.zones) drawZone(F,z,true); }
  if(bs.key==='whitediv'){ const storm=bs.storm; const L=[{x:70,y:100,r:90},{x:410,y:100,r:90},{x:240,y:40,r:storm?0:240,a:0.8}];
    for(const h of heroes(F)) L.push({x:h.x,y:h.y-14,r:storm?80:60,a:0.95}); if(boss&&live(boss)) L.push({x:boss.x,y:boss.y-30,r:storm?48:70,a:storm?0.55:0.8});
    darkLayer(storm?'rgba(14,16,30,0.86)':'rgba(10,10,20,0.45)',L); if(storm){ drawStorm(F); drawFallingRocks(F); } for(const z of bs.zones) drawZone(F,z,true); }
  // hero status marks
  for(const h of F.all){ if(h.side!=='L'||!live(h)||!h.bfx) continue; const b=h.bfx, hx=Math.round(h.x), hy=Math.round(h.y-48);
    if(b.held&&b.held.kind==='swallow'){ const p=boss?trailAt(boss,16):h; say('SWALLOWED — hit the beast!',p.x,p.y+12,{size:9,col:'#FF8B7B',align:'center'}); continue; }
    if(b.held&&b.held.kind==='grab'){ say('SEIZED — hit the Div!',h.x,h.y+12,{size:9,col:'#FF8B7B',align:'center'}); continue; }
    if(b.charm>0){ drawIcon('heart',hx-2,hy-6-Math.round(Math.sin(F.t*0.008)*2),'#F77AC8',true); }
    else if(b.fear>0){ drawIcon('drop',hx+6,hy-2,'#CFE8F6',true); say('!',hx-2,hy,{size:10,col:'#F6ECC9'}); }
    if(b.psn>0&&Math.floor(F.t/200)%3===0) px(hx-3+Math.floor(F.t/200)%7,hy+4,2,2,'#7FD07A');
    if(bs.thirst&&b.quench<=0&&Math.floor(F.t/500)%2===0) px(hx+8,hy+6,2,3,'#C0392B'); }
  // adds' small bars & intents, the boss's intent
  for(const a of F.all){ if(!a.add||!live(a)) continue; const h=a.add==='rider'?38:a.add==='divling'?24:34;
    drawIntent(F,a,h); if(a.add!=='mirage'){ const w=18, hx=Math.round(a.x)-9, hy=Math.round(a.y-h-4); px(hx,hy,w,3,'#1E1410'); px(hx,hy,Math.round(w*clamp(a.hp/a.maxhp,0,1)),3,'#C0392B'); } }
  const masked=bs.key==='thirst'&&F.all.some(a=>a.add==='mirage'&&live(a))&&boss&&boss.bst.mode!=='windup'&&!punishable(boss);   // among mirages only the shadow may tell
  if(boss&&live(boss)&&!boss.bst.hidden&&!masked) drawIntent(F,boss,D.height||30);
  if(bs.challenge&&boss&&live(boss)&&live(bs.challenge.champ)){ const ch=bs.challenge.champ; const mx=(boss.x+ch.x)/2, my=Math.min(boss.y,ch.y)-52; drawIcon('challenge',mx-4,my,'#E3B93C'); }
  hud(()=>drawHud(F));
  // banners: khan intro card, phase changes, calls (screen-fixed)
  const bn=bs.banner; if(bn){ const age=F.t-bn.t, dur=bn.big?2400:2000; if(age<dur){ const a=clamp(Math.min(age/150,(dur-age)/300),0,1);
      hud(()=>{ CTX.globalAlpha=a;
        if(bn.big){ px(0,36,480,40,'rgba(20,14,10,0.7)'); CTX.globalAlpha=1; say(bn.text,240,49,{size:12,col:'#E3B93C',align:'center',alpha:a}); say(String(bn.sub).toUpperCase(),240,68,{size:18,col:'#F6ECC9',align:'center',alpha:a}); }
        else { px(90,36,300,28,'rgba(20,14,10,0.62)'); CTX.globalAlpha=1; say(bn.text,240,50,{size:15,col:'#FFE27A',align:'center',alpha:a}); if(bn.sub) say(bn.sub,240,60,{size:9,col:'#F6ECC9',align:'center',alpha:a}); }
        CTX.globalAlpha=1; }); } else bs.banner=null; }
}
function drawEyesInDark(F){ const c=F.bs.boss; if(!c||!live(c)) return;
  if(c.bst.hidden){ const k=Math.floor(F.t/90)%2; px(c.x-6+(k?1:0),c.y-3,3,1,'#6A5A3A'); px(c.x+4,c.y-2,2,1,'#6A5A3A'); return; }
  const hp=azHeadPos(c), e=c.dir>0?1:-1; px(hp.x+e*2,hp.y-4,2,1,'#FF5A2A'); px(hp.x+e*2-1,hp.y-5,4,3,'rgba(255,90,40,0.35)'); }
function drawStorm(F){ const t=F.t; CTX.strokeStyle='rgba(220,230,250,0.45)'; CTX.lineWidth=1;
  for(let i=0;i<60;i++){ const x=((i*83+t*0.35*(1+(i%5)*0.2))%520)-20, y=((i*47+t*0.5*(1+(i%3)*0.3))%290)-10; CTX.beginPath(); CTX.moveTo(x,y); CTX.lineTo(x-5,y+6); CTX.stroke(); } }
function drawFallingRocks(F){ for(const z of F.bs.zones){ if(!z.boulder) continue; const p=zoneProg(F,z); if(p<0.55) continue; const k=(p-0.55)/0.45; const y=lerp(-10,z.y-6,k*k);
  pxEll(z.x,y,5,4,'#5A5460'); pxEll(z.x-1,y-1,3,2,'#7A7480'); } }

/* =================================================================================================
   ARENAS — each khan gets its own ground (drawn over the core's stands), props and foreground
   ================================================================================================= */
const TORCHES=[{x:96,y:150},{x:384,y:150},{x:70,y:236},{x:410,y:236}];
function bands(cols,y0,h){ for(let i=0;i<cols.length;i++) px(0,y0+i*h,480,h+1,cols[i]); }
function redrawFloor(F){
  for(const st of F.stains){ CTX.fillStyle='#7E141488'; CTX.fillRect(Math.round(st.x),Math.round(st.y),Math.round(st.r*2),Math.round(st.r)); }
  for(const it of F.items){ if(it.kind==='club') px(it.x,it.y-7,3,8,'#7A5230'); else if(it.kind==='dagger'){ px(it.x,it.y-5,2,6,'#9aa3ad'); px(it.x-1,it.y-1,4,1,'#E3B93C'); }
    else { px(it.x,it.y-9,2,10,WBLADE[it.tier||0]); px(it.x-1,it.y-1,4,2,'#E3B93C'); } }
  for(const r of F.ropes){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1; CTX.beginPath(); CTX.moveTo(r.x1,r.y1); CTX.quadraticCurveTo((r.x1+r.x2)/2,(r.y1+r.y2)/2-8,r.x2,r.y2); CTX.stroke(); }
}
function drawBackdrop(F){ const a=DEFS[F.bs.key].arena;
  if(a==='reeds') bgReeds(F); else if(a==='dunes') bgDunes(F); else if(a==='pass') bgPass(F); else if(a==='garden') bgGarden(F);
  else if(a==='dust') bgDust(F); else if(a==='gate') bgGate(F); else if(a==='cave') bgCave(F); }
function reed(x,base,h,col,sway){ const s=Math.round(sway||0); px(x,base-h,1,h,col); px(x+s,base-h-4,1,5,col); px(x+s-1,base-h-7,3,4,'#D8C48A'); }
function bgReeds(F){ const t=F.t; px(0,0,480,270,'#8E8A50');
  bands(['#3A2E4E','#4E3858','#6A4260','#8E5460','#B8685A','#D8845A'],0,12);
  pxEll(372,70,11,11,'#F6C27A'); pxEll(372,70,8,8,'#FFE0A0');
  CTX.fillStyle='#5A4648'; CTX.beginPath(); CTX.moveTo(0,84); for(let i=0;i<=12;i++) CTX.lineTo(i*40,74+((i*7)%5)*3-(i%3)*4); CTX.lineTo(480,96); CTX.lineTo(0,96); CTX.fill();
  px(0,92,480,60,'#6E7A3A');
  for(let i=0;i<190;i++){ const x=(i*37+11)%480, h=16+hash(i)*30, col=['#7E8A40','#9AA04A','#B8A85A','#6A7436','#8C9444'][i%5]; reed(x,150,h,col,Math.sin(t*0.002+i)*1.5); }
  px(0,146,480,124,'#8E8A50');
  for(let i=0;i<70;i++) px((i*67+13)%478,152+(i*37)%112,3,1,i%2?'#7E7A44':'#A09C60');
  CTX.fillStyle='#9C9660'; CTX.beginPath(); CTX.ellipse(240,200,190,46,0,0,TAU); CTX.fill();
  for(const p of [[58,240,26],[432,170,18]]){ CTX.fillStyle='#4E6E78'; CTX.beginPath(); CTX.ellipse(p[0],p[1],p[2],p[2]*0.3,0,0,TAU); CTX.fill(); px(p[0]-p[2]*0.4,p[1]-1,p[2]*0.6,1,'#8AB0B8'); }
  for(let i=0;i<14;i++){ const x=12+i*8+(i%3)*2; reed(x,262-(i%2)*4,14+hash(i+50)*12,'#6A7436',0); reed(468-i*7,258-(i%3)*3,12+hash(i+80)*14,'#7E8A40',0); }
}
function drawFrontReeds(F){ for(let i=0;i<22;i++){ const x=(i*23+5)%480; if(x>150&&x<330) continue; reed(x,272,16+hash(i+200)*16,['#5E6A30','#6E7A3A','#7E8A40'][i%3],Math.sin(F.t*0.003+i)*2); } }
function drawLurkEyes(c,F){ const x=Math.round(c.x), y=Math.round(c.y-16), blink=Math.floor(F.t/90)%23===0;
  CTX.fillStyle='rgba(28,22,10,0.6)'; CTX.beginPath(); CTX.ellipse(x,y+1,11,5,0,0,TAU); CTX.fill();          // the parted reeds
  if(!blink){ px(x-5,y-1,4,3,'rgba(255,230,120,0.35)'); px(x+2,y-1,4,3,'rgba(255,230,120,0.35)'); px(x-4,y,2,1,'#FFF07A'); px(x+3,y,2,1,'#FFF07A'); }
  for(let i=0;i<7;i++){ const sw=Math.round(Math.sin(F.t*0.025+i*1.7)*2.5); px(x-12+i*4+sw,y-12,1,16,i%2?'#9AA04A':'#7E8A40'); px(x-13+i*4+sw,y-15,3,4,'#D8C48A'); } }
function bgDunes(F){ const t=F.t; px(0,0,480,270,'#D9924E');
  bands(['#F6D890','#F4C878','#F0B468','#EAA058','#E48E4E'],0,18);
  for(let r=26;r>10;r-=5){ CTX.fillStyle='rgba(255,248,210,'+(0.1+(26-r)*0.02)+')'; CTX.beginPath(); CTX.arc(108,36,r,0,TAU); CTX.fill(); } pxEll(108,36,10,10,'#FFF6D8');
  CTX.fillStyle='#D98A4A'; CTX.beginPath(); CTX.moveTo(0,110); for(let x=0;x<=480;x+=12) CTX.lineTo(x,92+Math.sin(x*0.018)*9+Math.sin(x*0.05)*3); CTX.lineTo(480,130); CTX.lineTo(0,130); CTX.fill();
  CTX.fillStyle='#C87438'; CTX.beginPath(); CTX.moveTo(0,130); for(let x=0;x<=480;x+=12) CTX.lineTo(x,112+Math.sin(x*0.013+1.5)*10); CTX.lineTo(480,150); CTX.lineTo(0,150); CTX.fill();
  px(0,142,480,128,F.bs.thirst?'#D4864A':'#D9924E');
  CTX.strokeStyle='#C47A3E'; CTX.lineWidth=1; for(let r=0;r<11;r++){ const y=152+r*11; CTX.beginPath(); for(let x=0;x<=480;x+=16) CTX.lineTo(x,y+Math.sin(x*0.04+r)*2); CTX.stroke(); }
  px(56,104,2,34,'#5A3A24'); px(50,110,8,1,'#5A3A24'); px(57,116,9,1,'#5A3A24'); px(48,108,2,3,'#5A3A24'); px(64,113,2,4,'#5A3A24');
  px(418,166,8,5,'#EDE3CB'); px(419,168,2,2,'#3A2A1E'); px(423,168,2,2,'#3A2A1E'); px(416,171,12,1,'#D8CDB0');
  CTX.strokeStyle='rgba(255,240,210,0.22)'; for(let i=0;i<6;i++){ const y=150+i*18+((t*0.02+i*7)%10); CTX.beginPath(); for(let x=0;x<=480;x+=10) CTX.lineTo(x,y+Math.sin(x*0.08+t*0.004+i)*1.5); CTX.stroke(); }
  if(F.bs.spring){ const s=F.bs.spring; CTX.fillStyle='rgba(47,167,160,0.55)'; CTX.beginPath(); CTX.ellipse(s.x,s.y,s.r,s.r*0.55,0,0,TAU); CTX.fill(); CTX.strokeStyle='#9FE2E0'; CTX.beginPath(); CTX.ellipse(s.x,s.y,s.r,s.r*0.55,0,0,TAU); CTX.stroke();
    const k=Math.floor(t/200)%3; px(s.x-4+k*3,s.y-2,2,1,'#E6FFFF'); px(s.x+6-k*2,s.y+2,2,1,'#E6FFFF'); px(s.x-10,s.y-6,3,5,'#4D7C3A'); px(s.x+9,s.y-5,3,4,'#4D7C3A'); }
}
function bgPass(F){ const t=F.t; px(0,0,480,270,'#1E1C26');
  bands(['#0A0C1E','#0E1024','#12162C','#161A34'],0,24);
  CTX.fillStyle='#22212C'; CTX.beginPath(); CTX.moveTo(0,140); for(let x=0;x<=480;x+=30) CTX.lineTo(x,104+Math.sin(x*0.05)*6+((x*7)%9)); CTX.lineTo(480,140); CTX.fill();
  CTX.fillStyle='#2C2A34'; CTX.beginPath(); CTX.moveTo(150,140); CTX.lineTo(200,116); CTX.lineTo(240,122); CTX.lineTo(290,112); CTX.lineTo(330,140); CTX.fill();
  for(let i=0;i<40;i++) px((i*97+13)%480,(i*53)%80,1,1,(i%4)?'#8A90B0':'#E6ECFF');
  pxEll(404,30,8,8,'#E8E4C8'); pxEll(408,28,7,7,'#12162C');
  CTX.fillStyle='#1C1C28'; CTX.beginPath(); CTX.moveTo(0,0); CTX.lineTo(130,40); CTX.lineTo(110,90); CTX.lineTo(150,150); CTX.lineTo(0,160); CTX.fill();
  CTX.beginPath(); CTX.moveTo(480,0); CTX.lineTo(350,50); CTX.lineTo(372,96); CTX.lineTo(330,150); CTX.lineTo(480,160); CTX.fill();
  CTX.fillStyle='#262634'; CTX.beginPath(); CTX.moveTo(0,60); CTX.lineTo(90,80); CTX.lineTo(70,130); CTX.lineTo(0,140); CTX.fill(); CTX.beginPath(); CTX.moveTo(480,70); CTX.lineTo(400,90); CTX.lineTo(420,136); CTX.lineTo(480,140); CTX.fill();
  px(0,140,480,130,'#3A342E'); CTX.fillStyle='#443C34'; CTX.beginPath(); CTX.ellipse(240,200,200,50,0,0,TAU); CTX.fill();
  for(let i=0;i<90;i++) px((i*71+7)%478,146+(i*29)%118,2+(i%2),1,i%3?'#2E2A24':'#524A3E');
  for(const tc of TORCHES){ px(tc.x,tc.y-20,2,20,'#3A2A1A'); const fl=Math.floor(t/90+tc.x)%3; px(tc.x-2,tc.y-26+fl%2,6,6,'#E3742C'); px(tc.x-1,tc.y-28-fl,4,5,'#F6C24A'); px(tc.x,tc.y-29-fl,2,2,'#FFF1C0'); }
}
function bgGarden(F){ const t=F.t, wd=!!F.bs.withered; px(0,0,480,270,wd?'#6E6A56':'#6A9A4A');
  bands(wd?['#6A6070','#5E5668','#524C60','#48445A']:['#F2B898','#E6A8A4','#C898B4','#9A86B0'],0,22);
  px(0,70,480,56,wd?'#8A8278':'#E8D8C0'); for(let i=0;i<8;i++){ const x=20+i*60; CTX.fillStyle=wd?'#5A544C':'#C8B89C'; CTX.beginPath(); CTX.moveTo(x,126); CTX.lineTo(x,92); CTX.quadraticCurveTo(x+20,72,x+40,92); CTX.lineTo(x+40,126); CTX.fill(); }
  px(0,74,480,4,wd?'#4A5A5A':'#2FA7A0'); px(0,78,480,2,wd?'#6A6040':'#E3B93C');
  for(const x of [40,100,380,440]){ if(wd){ px(x-1,90,3,48,'#4A3A2A'); px(x-8,100,8,1,'#4A3A2A'); px(x+2,108,8,1,'#4A3A2A'); px(x-6,118,6,1,'#4A3A2A'); }
    else { pxEll(x,112,9,26,'#2E5A34'); pxEll(x-2,108,5,18,'#3F7044'); px(x-1,136,3,6,'#4A3320'); } }
  CTX.fillStyle=wd?'#3E4A4A':'#5AB0C0'; CTX.beginPath(); CTX.ellipse(240,134,40,7,0,0,TAU); CTX.fill(); px(238,118,4,14,wd?'#6A6A6A':'#E8D8C0'); if(!wd){ const k=Math.floor(t/150)%3; px(236-k,114,2,3,'#CFF4FA'); px(242+k,114,2,3,'#CFF4FA'); }
  px(0,126,480,144,wd?'#6E6A56':'#6A9A4A'); px(0,126,480,2,wd?'#5A5648':'#557E3A'); for(let i=0;i<80;i++) px((i*61+3)%478,146+(i*23)%120,2,1,wd?'#5E5A48':(i%4?'#5A8A3E':['#F7B8E8','#FFE27A','#F6ECC9'][i%3]));
  const cx=240, cy=200; px(cx-120,cy-30,240,60,wd?'#3A2226':'#8A2A2A'); px(cx-118,cy-28,236,56,wd?'#4A2A2E':'#A43434'); px(cx-120,cy-30,240,3,'#E3B93C'); px(cx-120,cy+27,240,3,'#E3B93C');
  for(let i=0;i<9;i++){ const x=cx-100+i*25; px(x,cy-4,8,8,wd?'#5A3A3A':'#2B4C8C'); px(x+3,cy-8,2,16,wd?'#6A5040':'#E3B93C'); }
  for(const p of [[70,160],[400,160],[60,232],[420,232]]){ px(p[0]-14,p[1]-6,28,6,'#6A4A2A'); px(p[0]-12,p[1]-10,6,4,wd?'#5A4040':'#C0392B'); px(p[0]-4,p[1]-12,5,6,wd?'#4A3A48':'#7A3060'); px(p[0]+4,p[1]-9,7,3,wd?'#6A6A40':'#E3B93C'); px(p[0]-18,p[1]-2,8,4,wd?'#4A4038':'#B7842B'); }
  for(const lx of [150,330]){ px(lx,0,1,40,'#3A2415'); const fl=Math.floor(t/200+lx)%2; px(lx-3,40,7,8,'#5A4632'); px(lx-2,42,5,5,wd?'#6A7A9A':(fl?'#F6C24A':'#E3742C')); }
  if(!wd) for(let i=0;i<6;i++){ const x=(i*83+t*0.01)%480, y=150+((i*41+t*0.006)%110); px(x,y,2,1,'#F7B8E8'); }
}
function bgDust(F){ const t=F.t; px(0,0,480,270,'#C8A870');
  bands(['#EAD8A8','#E4CE98','#DCC288','#D4B67A'],0,24); px(0,96,480,32,'#CDB27E');
  CTX.fillStyle='#A8987E'; CTX.beginPath(); CTX.moveTo(0,96); for(let i=0;i<=8;i++) CTX.lineTo(i*60,70+((i*13)%4)*6); CTX.lineTo(480,100); CTX.lineTo(0,100); CTX.fill();
  for(const x of [60,130,350,420]){ CTX.fillStyle='#8A6A4A'; CTX.beginPath(); CTX.moveTo(x-18,128); CTX.lineTo(x,98); CTX.lineTo(x+18,128); CTX.fill(); px(x-6,112,12,2,'#2E4A34'); px(x-1,118,3,10,'#3A2A1A');
    px(x,86,1,14,'#3A2A1A'); const w=Math.floor(t/200+x)%2; px(x+1,86,8+w,4,'#2E4A34'); px(x+1,90,6+w,2,'#A93A3A'); }
  px(0,126,480,144,'#C8A870'); for(let i=0;i<90;i++) px((i*59+17)%478,132+(i*31)%132,2,1,i%3?'#B0925A':'#D8BC84');
  for(let i=0;i<16;i++){ const x=(i*97)%460+10, y=150+(i*53)%90; px(x,y,2,2,'#A8885A'); px(x+4,y+1,2,2,'#A8885A'); }
}
function drawDustHaze(F){ const t=F.t; for(let i=0;i<5;i++){ const x=((i*130+t*0.012*(1+i*0.2))%620)-70, y=150+i*22; CTX.fillStyle='rgba(216,190,140,0.16)'; CTX.beginPath(); CTX.ellipse(x,y,60,10,0,0,TAU); CTX.fill(); } }
function bgGate(F){ const t=F.t, noon=!!F.bs.noon; px(0,0,480,270,'#A08A6A');
  bands(noon?['#9CC8E8','#A8D0EC','#B4D8EE']:['#D8A870','#E0B478','#E8C088'],0,10);
  const sa=PI+(F.bs.dial||0)*PI; pxEll(240+Math.cos(sa)*200,26+Math.sin(sa)*12+12,noon?9:7,noon?9:7,noon?'#FFF6C0':'#F6C27A');
  px(0,18,480,112,'#6E645A'); for(let r=0;r<9;r++){ const y=20+r*12; px(0,y,480,1,'#564E46'); for(let i=0;i<20;i++){ const x=((i*26)+(r%2)*13)%480; px(x,y,1,12,'#564E46'); } }
  for(let i=0;i<24;i++) px(i*20,12,12,8,'#6E645A');
  CTX.fillStyle='#1E1612'; CTX.beginPath(); CTX.moveTo(196,130); CTX.lineTo(196,72); CTX.quadraticCurveTo(240,34,284,72); CTX.lineTo(284,130); CTX.fill();
  for(let r=0;r<4;r++) for(let i=0;i<5;i++) px(204+i*16,80+r*12,2,2,'#5A5A60');
  px(194,70,2,60,'#3A322C'); px(284,70,2,60,'#3A322C');
  for(const x of [120,360]){ px(x-8,30,16,40,'#2A1E2E'); px(x-6,34,12,32,'#3A2A3E'); pxEll(x,48,4,4,'#A93A3A'); px(x-2,46,1,1,'#FFE27A'); px(x+1,46,1,1,'#FFE27A'); }
  for(const x of [40,440]){ px(x-5,112,10,6,'#3A2A1A'); const fl=Math.floor(t/100+x)%3; px(x-4,106-fl,8,6,'#E3742C'); px(x-2,103-fl,4,4,'#F6C24A'); }
  px(0,130,480,140,'#A08A6A'); for(let i=0;i<80;i++) px((i*53+9)%478,136+(i*37)%128,3,2,i%2?'#8A765A':'#B09A78');
  if(noon){ CTX.fillStyle='rgba(255,244,200,0.08)'; CTX.fillRect(0,0,480,270); }
}
function bgCave(F){ const t=F.t;
  px(0,0,480,270,'#1C1C24');
  CTX.fillStyle='#262630'; CTX.beginPath(); CTX.moveTo(0,0); CTX.lineTo(480,0); CTX.lineTo(480,110); for(let x=480;x>=0;x-=24) CTX.lineTo(x,112+Math.sin(x*0.07)*10+((x*13)%7)); CTX.fill();
  CTX.fillStyle='#30303C'; for(let i=0;i<14;i++){ const x=i*36+10, h=18+hash(i)*30; CTX.beginPath(); CTX.moveTo(x-7,0); CTX.lineTo(x+7,0); CTX.lineTo(x,h); CTX.fill(); }
  CTX.fillStyle='rgba(200,210,235,0.07)'; CTX.beginPath(); CTX.moveTo(226,0); CTX.lineTo(254,0); CTX.lineTo(300,200); CTX.lineTo(180,200); CTX.fill();
  px(0,118,480,152,'#34343C'); CTX.fillStyle='#3C3C46'; CTX.beginPath(); CTX.ellipse(240,200,200,52,0,0,TAU); CTX.fill();
  for(let i=0;i<80;i++) px((i*43+5)%478,124+(i*29)%140,3,2,i%2?'#2A2A32':'#46464F');
  CTX.fillStyle='#3A4A5A'; CTX.beginPath(); CTX.ellipse(420,238,34,7,0,0,TAU); CTX.fill(); px(400,236,24,1,'#6A7A8A');
  for(const b of [[70,236],[96,244],[392,160]]){ px(b[0],b[1],10,2,'#D8D0C0'); px(b[0]+2,b[1]-2,2,2,'#D8D0C0'); px(b[0]+8,b[1]-2,3,3,'#CFC6B0'); }
  for(const x of [70,410]){ px(x-1,96,3,14,'#3A2A1A'); const fl=Math.floor(t/90+x)%3; px(x-3,88-fl%2,7,7,'#E3742C'); px(x-2,86-fl,5,5,'#F6C24A'); }
  if(F.bs.rocks) for(const r of F.bs.rocks){ pxEll(r.x,r.y-3,5,3,'#4A4450'); pxEll(r.x-1,r.y-4,3,2,'#6A6470'); }
}
function drawGroundExtras(F){ const bs=F.bs;
  if(bs.ram&&bs.ram.st!=='gone') drawRam(bs.ram.x,bs.ram.y,bs.ram.dir,F.t,bs.ram.st==='drink');
  for(const h of F.all){ if(h.side==='L'&&live(h)&&h.bfx&&h.bfx.atSpring){ /* standing in the water */ px(h.x-6,h.y,12,1,'#9FE2E0'); } }
}
function drawRam(x,y,dir,t,drink){ const W=painter(x,y,dir,null), k=drink?0:Math.floor(t/120)%2;
  W(-9,-12,16,7,'#F2EFE6'); W(-8,-13,14,2,'#FFFFFF'); W(-8,-5,2,5+k,'#D8D2C4'); W(-4,-5,2,5-k,'#D8D2C4'); W(2,-5,2,5+k,'#D8D2C4'); W(5,-5,2,5-k,'#D8D2C4');
  const hy=drink?-7:-14; W(6,hy,6,5,'#F2EFE6'); W(10,hy+2,3,2,'#D8D2C4'); W(7,hy-1,4,3,'#C8B27A'); W(5,hy+1,2,3,'#C8B27A'); W(9,hy+1,1,1,'#1E1410'); W(-11,-11,3,3,'#FFFFFF'); }

/* =================================================================================================
   SPRITES — procedural, feet at (x,y); registered as SPRITES['boss:<key>'] so the campaign scroll can draw portraits
   ================================================================================================= */
SPRITES['boss:lion']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const F1='#C8913F',F2='#A0702C',F3='#E4B868',M1='#5E3216',M2='#86491E',M3='#A8632A',K='#24140A',EYE='#F6E27A',CLAW='#F2EAD8',NOSE='#3A1E10';
  if(pose==='dead'){ W(-30,-8,32,7,F1); W(-28,-9,28,1,F3); W(-30,-2,32,2,F2); W(-6,-12,14,10,M1); W(-4,-11,11,8,M2); W(6,-9,9,7,F1); W(10,-6,5,3,F3); W(8,-8,2,1,K); W(12,-3,3,1,'#B84A4A');
    W(-26,-1,9,2,F2); W(-14,-1,9,2,F2); W(-2,-1,9,2,F2); W(-38,-5,8,2,F2); W(-41,-7,3,3,M1); return; }
  const crouch=pose==='crouch', leap=pose==='leap', lo=crouch?3:0, wf=(pose==='walk')?(Math.floor(t/140)%2):0, br=Math.floor(t/600)%2;
  const lash=crouch?Math.round(Math.sin(t*0.03)*3):Math.round(Math.sin(t*0.004));
  W(-33,-16+lo,5,2,F2); W(-37,-18+lo+Math.round(lash*0.3),4,2,F2); W(-40,-21+lo+Math.round(lash*0.6),3,3,F2); W(-43,-25+lo+lash,4,4,M1);
  if(leap){ W(-40,-13,10,3,F2); W(-38,-10,9,3,F1); W(2,-15,11,3,F1); W(3,-12,11,3,F2); W(13,-15,2,1,CLAW); W(14,-12,2,1,CLAW); }
  else { const hl=crouch?7:10;
    W(-28+wf,-hl,4,hl,F2); W(-29+wf,-2,6,2,F2); W(-23-wf,-hl,4,hl,F1); W(-24-wf,-2,6,2,F1);
    const fl=crouch?7:10, fy=crouch?-7:-10;
    W(-4-wf,fy,4,fl,F2); W(-5-wf,-2,6,2,F2);
    if(pose==='clawUp'){ W(3,-18+lo,4,7,F1); W(4,-21+lo,4,3,F1); W(7,-22+lo,1,2,CLAW); W(5,-22+lo,1,1,CLAW); }
    else if(pose==='clawHit'){ W(3,-12,10,3,F1); W(13,-13,2,1,CLAW); W(13,-11,2,1,CLAW); W(13,-9,2,1,CLAW); }
    else { W(1+wf,fy,4,fl,F1); W(0+wf,-2,6,2,F1); } }
  W(-30,-20+lo+(leap?-2:0),32,11,F1); W(-28,-21+lo+(leap?-2:0),28,1,F3); W(-26,-11+lo+(leap?-2:0),24,2,F2);
  W(-31,-19+lo-(crouch?2:0),6,9,F1); W(-31,-19+lo-(crouch?2:0),6,1,F3); W(-2,-19+lo,5,9,F1);
  const hy=lo+(crouch?2:0)+(leap?-2:0), j=Math.floor(t/90)%3===0?1:0;
  W(-6,-27+hy,15,19,M1); W(-4-j,-26+hy,12,16,M2); W(-5,-24+hy,2,6,M3); W(-1,-26+hy+j,2,5,M3); W(-5,-15+hy,3,4,M3); W(-7,-22+hy,1,8,M1);
  W(4,-24+hy,9,9,F1); W(5,-25+hy,7,2,F3); W(10,-19+hy,5,5,F3); W(13,-20+hy,2,2,NOSE); W(8,-22+hy,2,1,EYE); W(9,-22+hy,1,1,K); W(5,-27+hy,3,3,F2); W(6,-26+hy,1,1,K);
  if(pose==='roar'||leap||pose==='clawHit'){ W(10,-16+hy,5,3,K); W(11,-15+hy,3,1,'#B84A4A'); W(10,-16+hy,1,1,CLAW); W(14,-16+hy,1,1,CLAW); } else { W(10,-15+hy,5,1,K); W(9,-14+hy,4,1,F2); }
  if(br&&pose==='idle') W(-20,-21,10,1,F3);
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+dir*6+Math.cos(a)*8,y-30+Math.sin(a)*3,2,2,'#F6E27A'); } }
};
SPRITES['boss:thirst']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W0=painter(x,y,dir,o);
  const wob=o.wobble||0; const W=(ox,oy,w,h,col)=>W0(ox+Math.round(Math.sin((oy+t*0.02)*0.7)*wob),oy,w,h,col);
  const G1='#B8A382',G2='#8E7A5C',G3='#D8C8A6',RAG='#5E4632',RAG2='#7A5C40',HAIR='#3A2C20',EYE='#F6E24A',K='#1E1410',CL='#E8E0C8';
  if(pose==='dead'){ W(-14,-5,26,5,RAG); W(-12,-6,8,2,G2); W(8,-7,8,6,G1); W(10,-6,2,1,K); W(-18,-2,6,2,G2); W(14,-1,8,1,CL); return; }
  const wf=pose==='walk'?Math.floor(t/150)%2:0, lunge=pose==='lunge', coil=pose==='coil';
  const lean=lunge?4:coil?-2:0, dn=coil?3:0;
  W(-5-wf,-12+dn,2,12-dn,G2); W(-6-wf,-1,4,1,G2); W(2+wf,-12+dn,2,12-dn,G1); W(2+wf,-1,5,1,G1);
  W(-6+lean,-24+dn,10,12,RAG); W(-5+lean,-22+dn,8,2,RAG2); W(-4+lean,-17+dn,7,1,RAG2); W(-7+lean,-26+dn,6,4,G2); W(-6+lean,-27+dn,4,1,G3);
  W(-8+lean,-22+dn,2,12,G2); W(-9+lean,-10+dn,3,2,CL);
  const ax=lean+(pose==='rakeHit'||lunge?4:0), ay=pose==='rakeUp'?-8:0;
  if(pose==='rakeUp'){ W(5+lean,-30,2,10,G1); W(5+lean,-33,4,3,CL); }
  else if(pose==='rakeHit'||lunge){ W(6+lean,-20+dn,10,2,G1); W(16+lean,-21+dn,3,1,CL); W(16+lean,-19+dn,3,1,CL); }
  else { W(6+ax,-22+dn+ay,2,14,G1); W(6+ax,-8+dn,4,2,CL); }
  W(2+lean,-31+dn,8,7,G1); W(3+lean,-32+dn,6,1,G3); W(6+lean,-29+dn,2,1,EYE); W(8+lean,-29+dn,1,1,EYE); W(6+lean,-26+dn,4,1,K); W(7+lean,-26+dn,1,1,CL);
  W(0+lean,-34+dn,8,3,HAIR); W(-1+lean,-31+dn,2,6,HAIR); W(1+lean,-28+dn,1,4,HAIR);
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+dir*6+Math.cos(a)*7,y-36+Math.sin(a)*3,2,2,'#F6E27A'); } }
};
function drawGhulC(c,F,isCopy){ const st=c.bst; let pose=st.pose||(st.walking?'walk':'idle');
  if(c.add==='mirage'){ pose=st.mode==='windup'?'rakeUp':st.mode==='recover'?'rakeHit':(st.mode==='approach'?'walk':'idle'); }
  if(c.dead) pose='dead'; else if(st.mode==='stun') pose='stun';
  const boss=F.bs.boss, shimmer=boss&&boss.bst.mode==='phase'&&boss.bst.phase>=1;
  if(!c.add) shadowAt(c.x,c.y,11,0.4);                       // the tell: only the true Ghul casts a shadow
  const wob=shimmer?2:(c.add==='mirage'?0.6:0);
  SPRITES['boss:thirst'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash,wobble:wob}); }
DEFS.thirst.draw=(c,F)=>drawGhulC(c,F,false);

function azHeadPos(c){ const st=c.bst||{}; const rear=st.pose==='rear'||st.pose==='belly'?14:(st.pose==='breath'?10:(st.pose==='gape'?6:0)); return {x:c.x, y:c.y-16-rear-(st.pose==='erupt'?6:0)}; }
SPRITES['boss:azhdaha']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0;
  const segs=o.segs||(()=>{ const s=[]; for(let i=0;i<7;i++) s.push({x:x-dir*(14+i*10), y:y-Math.sin(i*0.9)*6+i}); return s; })();
  drawAzBody(segs,o); drawAzHead(x,y,dir,o); };
function drawAzBody(segs,o){ const S1='#3E6A3A',S2='#2A4A2A',S3='#6A9A4A',BEL='#C8B878',SP='#8A2A2A', fl=o&&o.flash>0?(c=>lighten(c,0.6)):(c=>c);
  for(let i=segs.length-1;i>=0;i--){ const s=segs[i], r=s.r||Math.max(4,10-i*0.8), ry=r*0.8, cy=s.neck?s.y:s.y-ry-(s.hump||0);
    pxEll(s.x,cy,r,ry,fl(S2)); pxEll(s.x,cy-1,r-1,ry-1,fl(S1)); pxEll(s.x-1,cy-ry*0.45,r*0.55,ry*0.35,fl(S3)); px(Math.round(s.x-r+2),Math.round(cy+ry-2),Math.round(r*2-4),2,fl(BEL));
    px(Math.round(s.x-1),Math.round(cy-ry-2),2,3,fl(SP)); } }
function drawAzHead(x,y,dir,o){ const t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const S1='#3E6A3A',S2='#2A4A2A',S3='#6A9A4A',BEL2='#A89858',EYE='#FF4A2A',HORN='#D8C8A0',HORN2='#9A8A68',TEETH='#F0EAD8',MOUTH='#5A1A1A',K='#101810',VEN='#8AE070';
  const rear=pose==='rear'||pose==='belly'?14:(pose==='breath'?10:(pose==='gape'?6:0))+(pose==='erupt'?6:0);
  const hy=-rear, open=pose==='jaws'||pose==='bite'||pose==='breath'||pose==='gape'||pose==='rear'||pose==='erupt';
  if(!o.noNeck){ W(-10,-14+hy*0.5,8,14-hy*0.5,S1); W(-9,-12+hy*0.5,3,12,S3); W(-4,-10+hy*0.3,7,10,S1); W(-2,-6,6,6,S2); }
  if(pose==='belly'){ W(-8,-22,7,20,'#E0D090'); for(let i=0;i<5;i++) W(-8,-20+i*4,7,1,BEL2); }
  W(-8,-26+hy,13,9,S1); W(-8,-27+hy,12,1,S2); W(-6,-25+hy,6,2,S3);
  const up=open?2:0; W(4,-24+hy-up,10,6,S1); W(4,-25+hy-up,9,1,S3); W(12,-23+hy-up,1,1,K);
  if(open){ W(4,-18+hy,10,3,MOUTH); W(3,-16+hy+up,11,2,BEL2); W(5,-19+hy,1,2,TEETH); W(8,-19+hy,1,2,TEETH); W(11,-19+hy,1,2,TEETH); W(6,-16+hy+up,1,1,TEETH); W(10,-16+hy+up,1,1,TEETH);
    if(pose==='rear'||pose==='breath'){ const k=Math.floor(t/80)%2; W(6,-17+hy,5,2,k?VEN:'#5AB04A'); W(9,-14+hy+up,1,2+k,VEN); } }
  else { W(2,-18+hy,11,2,BEL2); W(4,-19+hy,1,1,TEETH); W(7,-19+hy,1,1,TEETH); W(10,-19+hy,1,1,TEETH); }
  W(1,-24+hy,3,2,EYE); W(2,-24+hy,1,1,'#FFD04A');
  W(-11,-29+hy,5,2,HORN); W(-14,-31+hy,4,2,HORN); W(-16,-33+hy,2,2,HORN2); W(-8,-30+hy,3,2,HORN); W(-10,-32+hy,2,2,HORN2);
  W(13,-21+hy-up,3,1,S3); W(15,-20+hy-up,2,1,S3);
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+dir*2+Math.cos(a)*9,y-36+hy+Math.sin(a)*3,2,2,'#F6E27A'); } } }
function drawAzhdahaC(c,F){ const st=c.bst;
  if(st.hidden){ const k=Math.floor(F.t/100)%2; pxEll(c.x,c.y-1,10,3,'#4E463A'); pxEll(c.x,c.y-2,7,2,'#5E5446'); px(c.x-6+k,c.y-4,2,2,'#6A604E'); px(c.x+4-k,c.y-5,2,2,'#6A604E'); return; }
  if(st.mode==='sink'){ const k=clamp(st.t/Math.max(1,st.left),0,1); CTX.save(); CTX.beginPath(); CTX.rect(0,0,480,Math.round(c.y+1)); CTX.clip();
    drawAzCombined(c,F,Math.round(k*22)); CTX.restore(); pxEll(c.x,c.y,14,4,'#4E463A'); return; }
  drawAzCombined(c,F,0); }
function drawAzCombined(c,F,sinkY){ const st=c.bst, segs=[];
  const tail=st.tailLash>0?Math.sin(F.t*0.06)*6:0;
  for(let i=0;i<7;i++){ const p=trailAt(c,16+i*11); segs.push({x:p.x+(i>4?tail*(i-4)/2:0), y:p.y+sinkY, hump:Math.max(0,Math.sin(i*1.25+0.4))*5, r:Math.max(4,10-i*0.8)}); }
  // the neck: a few scaled links from the first coil up to the back of the head, whichever way the head has turned
  const hp=azHeadPos(c), s0=segs[0], nb={x:hp.x-c.dir*6, y:hp.y+8+sinkY};
  for(let k=3;k>=1;k--){ const q=k/4; segs.unshift({x:lerp(nb.x,s0.x,q), y:lerp(nb.y,s0.y-6,q), neck:true, r:6.5}); }
  shadowAt(c.x-c.dir*30,c.y,34,0.3);
  const pose=c.dead?'dead':st.mode==='stun'?'stun':(st.pose||'idle');
  if(c.dead){ drawAzBody(segs,{flash:0}); const W=painter(c.x,c.y+2,c.dir,null); W(-8,-9,13,8,'#3E6A3A'); W(4,-8,10,5,'#3E6A3A'); W(1,-7,3,1,'#1E1410'); W(2,-8,1,3,'#1E1410'); W(5,-4,8,2,'#5A1A1A'); return; }
  drawAzBody(segs,{flash:st.flash}); drawAzHead(c.x,c.y+sinkY,c.dir,{t:F.t,pose,flash:st.flash,noNeck:true});
  const held=F.all.find(h=>h.bfx&&h.bfx.held&&h.bfx.held.by===c&&live(h));
  if(held){ const p=trailAt(c,16); pxEll(p.x,p.y-11,10,8,'#4E7A46'); pxEll(p.x,p.y-12,6,5,'#6A9A4A'); const k=Math.floor(F.t/200)%2; px(p.x-2+k*3,p.y-16,2,2,'#C8B878'); }
  if(st.breath&&F.t-st.breath.t0<700){ const z=st.breath.z; const hp=azHeadPos(c); for(let i=0;i<26;i++){ const q=((F.t-st.breath.t0)/700+i/26)%1; const a=z.dir+(hash(i)-0.5)*z.ang*2; const r=q*z.r;
    px(hp.x+c.dir*10+Math.cos(a)*r,hp.y+4+Math.sin(a)*r*0.55+q*12,2+(i%2),2,i%3?'#8AE070':'#5AB04A'); } } }

SPRITES['boss:peri']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o), veiled=o.veiled!==false&&!o.trueForm;
  if(!veiled||o.trueForm){ // the div-hag beneath the glamour
    const R1='#1E1A22',R2='#2E2834',SK='#6A6A70',SK2='#4E4E56',EYE='#FF3A3A',CL='#D8D0C0',HAIR='#DADADA';
    if(pose==='dead'){ W(-14,-5,26,5,R1); W(8,-7,7,6,SK); W(10,-6,2,1,'#1E1410'); W(-6,-7,6,2,HAIR); return; }
    const crouch=pose==='crouch'?3:0, sh=pose==='shriek';
    W(-6,-4,4,4,SK2); W(3,-4,4,4,SK2); W(-8,-20+crouch,16,17-crouch,R1); W(-7,-18+crouch,14,2,R2); W(-6,-10,12,1,R2);
    W(-9,-30+crouch,10,12,R1); W(-2,-32+crouch,8,8,SK); W(3,-29+crouch,2,1,EYE); W(5,-29+crouch,1,1,EYE); W(2,-26+crouch,5,1+(sh?2:0),'#1E1410'); W(-6,-34+crouch,10,4,HAIR); W(-8,-31+crouch,3,14,HAIR);
    if(pose==='clawUp'||sh){ W(6,-36,2,8,SK); W(6,-38,4,2,CL); W(-8,-36,2,8,SK); W(-10,-38,4,2,CL); }
    else if(pose==='clawHit'){ W(6,-22,11,2,SK); W(17,-23,3,1,CL); W(17,-21,3,1,CL); W(17,-19,3,1,CL); }
    else { W(6,-24+crouch,2,12,SK); W(6,-12+crouch,4,1,CL); W(-9,-24+crouch,2,10,SK); }
    if(sh){ for(let i=0;i<3;i++){ CTX.strokeStyle='rgba(247,184,232,'+(0.6-i*0.15)+')'; CTX.beginPath(); CTX.ellipse(x,y-24,10+i*6+(t*0.02%6),5+i*3,0,0,TAU); CTX.stroke(); } }
    if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+Math.cos(a)*8,y-38+Math.sin(a)*3,2,2,'#F6E27A'); } }
    return; }
  const RO='#3FA7A0',RO2='#2A7A76',TR='#E3B93C',SK='#F0C8A8',HAIR='#1A0E14',TB='#B07A3A',TB2='#7A5024',ST='#F6ECC9',LIP='#B83A5A';
  CTX.globalAlpha=0.35; W(-14,-36,8,16,'#CFE8F0'); W(-12,-30,10,10,'#E6F4F8'); CTX.globalAlpha=1;
  const sw=Math.round(Math.sin(t*0.003)*1);
  W(-7+sw,-16,14,16,RO); W(-8+sw,-2,16,2,TR); W(-6,-14,12,1,RO2); W(-4,-8,2,6,RO2); W(3,-9,2,7,RO2);
  W(-5,-26,10,10,RO); W(-5,-17,10,2,TR); W(-2,-25,4,2,'#F7B8E8');
  W(-6,-35,4,20,HAIR); W(-3,-34,7,8,SK); W(-3,-35,7,2,HAIR); W(1,-31,1,1,HAIR); W(3,-31,1,1,HAIR); W(1,-28,2,1,LIP);
  CTX.globalAlpha=0.55; W(-6,-37,11,6,'#F2E6F2'); W(-7,-31,3,10,'#F2E6F2'); CTX.globalAlpha=1; W(-2,-38,4,1,TR);
  const play=pose==='play'||pose==='idle'||pose==='walk', raise=pose==='play'?-3:0;
  W(-7,-20+raise,6,5,TB); W(-6,-19+raise,4,3,TB2); W(-1,-23+raise,2,2,TB); W(1,-26+raise,2,2,TB); W(3,-29+raise,2,2,TB); W(5,-32+raise,2,2,TB); W(6,-34+raise,2,2,TB2);
  W(-4,-21+raise,1,1,ST); if(play&&Math.floor(t/150)%2) W(-3,-22+raise,1,1,'#FFFFFF');
  W(-3,-22+raise,3,2,SK); W(3,-27+raise,2,2,SK);
  if(pose==='lashUp') { W(5,-34,2,8,SK); W(4,-36,6,2,'#F2E6F2'); } else if(pose==='lash'){ W(5,-22,10,2,'#F2E6F2'); W(14,-23,3,1,'#FFFFFF'); }
  if(pose==='rise') { for(let i=0;i<4;i++) px(x+Math.cos(t*0.01+i*1.6)*12,y-10+Math.sin(t*0.01+i*1.6)*4,2,1,'#F7B8E8'); }
};
SPRITES['boss:owlad']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle';
  const bp={idle:'idle',walk:'walk',windup:'windup',attack:'attack',lasso:'windup',raise:'trainZur',kneel:'kneel',dead:'dead',stun:'block'}[pose]||'idle';
  const w=Math.floor(t/220)%2;
  if(pose!=='dead'){ const W=painter(x,y,dir,o); W(-9,-44,1,22,'#3A2A1A'); W(-8,-44,7+w,4,'#2E4A34'); W(-8,-40,5+w,2,'#A93A3A'); W(-8,-44,1,1,'#E3B93C'); }
  drawBig(x,y,{skin:4,tunic:0,houseCol:'#2E4A34',hair:0,beard:2,cls:'kamandgir',gear:{helmet:3,shoulderR:4,shoulderL:4,chest:4,shinR:3,shinL:3,weapon:4,shield:0},pose:bp,frame:w,dir,tint:o.flash>0?'#FFFFFF':undefined});
  if(pose==='dead'||pose==='kneel') return;
  const W=painter(x,y,dir,o);
  W(-8,-27,16,3,'#5A3A24'); W(-9,-26,3,6,'#6A4A2E'); W(6,-26,3,6,'#6A4A2E');
  W(-6,-39,2,4,'#E0D6B8'); W(4,-39,2,4,'#E0D6B8'); W(-7,-41,2,2,'#E0D6B8'); W(5,-41,2,2,'#E0D6B8');
  if(pose==='lasso'){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1; const r=7+Math.sin(t*0.03)*2; CTX.beginPath(); CTX.ellipse(x+dir*3,y-46,r,r*0.4,0,0,TAU); CTX.stroke(); }
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+Math.cos(a)*8,y-44+Math.sin(a)*3,2,2,'#F6E27A'); } }
};
SPRITES['boss:rider']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const H1='#6A4428',H2='#4A2E18',MN='#1E1410',HF='#2A1A10',BL='#E8E0D0',TK='#8A2A2A';
  if(pose==='dead'){ W(-14,-8,26,7,H1); W(10,-6,8,4,H1); W(-18,-5,5,2,MN); W(-10,-2,20,2,H2); return; }
  const gal=pose==='charge'?Math.floor(t/70)%2:(pose==='walk'?Math.floor(t/150)%2:0), rear=pose==='rear'?3:0;
  W(-15,-20,3,8,MN); W(-12,-21,22,9,H1); W(-11,-22,20,1,'#8A5C38'); W(-10,-13,18,1,H2);
  const lg=(ox,ph)=>{ const k=gal?(ph?2:-2):0; W(ox+k,-12,2,10,H2); W(ox+k,-2,3,2,HF); };
  lg(-11,0); lg(-7,1); lg(4,1); lg(7,0);
  W(7,-28-rear,5,9,H1); W(10,-30-rear,7,5,H1); W(15,-28-rear,2,3,H2); W(12,-29-rear,1,1,'#1E1410'); W(11,-30-rear,5,1,BL); W(6,-30-rear,3,10,MN);
  W(-6,-20,10,3,TK); W(-4,-23,6,3,'#5A3A24');
  drawBig(x-dir*1,y-12,{skin:3,tunic:0,houseCol:'#2E4A34',hair:1,beard:2,cls:'none',gear:{helmet:2,chest:2,shoulderR:1,shoulderL:1,shinR:0,shinL:0,weapon:0,shield:0},pose:pose==='charge'?'attack':'idle',frame:0,dir});
  if(pose==='charge'||pose==='windup'){ W(2,-35,26,1,'#7A5230'); W(28,-36,3,3,'#cdd6e0'); } else { W(6,-52,1,28,'#7A5230'); W(5,-55,3,3,'#cdd6e0'); W(7,-50,5,3,'#2E4A34'); }
};
SPRITES['boss:arzhang']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const D1='#46506E',D2='#323A54',D3='#6A7696',SP='#2A3046',HM='#8A8E96',HM2='#5E626A',HN='#E0D6B8',EYE='#FF3A2A',TU='#F0EAD8',LO='#7A2A2A',BE='#E3B93C',CB='#5A3A20',CB2='#3A2412',ST='#9AA3AD';
  if(pose==='dead'){ W(-22,-10,40,9,D1); W(-20,-11,36,1,D3); W(-20,-4,36,3,LO); W(18,-9,10,8,HM); W(20,-7,2,1,EYE); W(-30,-6,10,4,CB); for(let i=0;i<4;i++) W(-24+i*10,-7,2,2,SP); return; }
  const wf=pose==='walk'?Math.floor(t/180)%2:0, slow=o.noon?1:0;
  W(-9+wf,-16,7,16,D2); W(3-wf,-16,7,16,D1); W(-10+wf,-2,9,2,D2); W(3-wf,-2,9,2,D1); W(-7,-12,2,2,SP); W(6,-9,2,2,SP);
  W(-11,-22,22,8,LO); W(-11,-22,22,2,BE); W(-4,-20,8,6,'#9A3A3A');
  W(-12,-38,24,17,D1); W(-10,-36,9,6,D3); W(1,-36,9,6,D3); W(-6,-29,12,1,D2); W(-6,-26,12,1,D2); W(-9,-33,2,2,SP); W(7,-27,2,2,SP); W(-3,-24,2,2,SP);
  const beat=pose==='beat'&&Math.floor(t/230)%2===0;
  if(beat){ W(-12,-36,6,8,D1); W(-6,-34,6,5,D3); W(6,-36,6,8,D1); W(0,-34,6,5,D3); }
  else { W(-17,-37,6,18,D2); W(-17,-20,6,4,D1); }
  const raise=pose==='raise', smash=pose==='smash', reach=pose==='reach'||pose==='throw';
  if(raise){ W(11,-50,6,14,D1); W(10,-66,5,18,CB); W(9,-68,7,4,CB2); for(let i=0;i<3;i++) W(9+(i%2)*5,-64+i*5,2,2,ST); }
  else if(smash){ W(11,-30,14,5,D1); W(22,-14,5,16,CB); W(20,-4,9,4,CB2); for(let i=0;i<3;i++) W(21+(i%2)*5,-12+i*4,2,2,ST); }
  else if(reach){ W(11,-34,16,5,D1); W(26,-36,5,8,D3); W(27,-38,1,3,HN); W(29,-38,1,3,HN); }
  else if(!beat){ W(11,-37,6,18,D1); W(11,-20,6,4,D3); W(15,-46,5,28,CB); W(14,-48,7,4,CB2); for(let i=0;i<4;i++) W(14+(i%2)*5,-44+i*6,2,2,ST); }
  const hy=pose==='roar'?-2:0;
  W(-6,-47+hy,12,10,D1); W(-6,-40+hy,12,3,D2); W(-7,-49+hy,14,5,HM); W(-7,-45+hy,14,1,HM2); W(-1,-51+hy,2,3,HM2);
  W(-9,-53+hy,3,5,HN); W(-11,-56+hy,3,4,HN); W(6,-53+hy,3,5,HN); W(8,-56+hy,3,4,HN);
  W(1,-43+hy,2,2,EYE); W(4,-43+hy,2,2,EYE); if(slow) W(1,-43+hy,5,1,D2);
  W(0,-39+hy,6,1+(pose==='roar'?2:0),'#1E1410'); W(0,-39+hy,1,3,TU); W(5,-39+hy,1,3,TU);
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+Math.cos(a)*10,y-58+Math.sin(a)*3,2,2,'#F6E27A'); } }
};
SPRITES['boss:divling']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const D1='#7A3A34',D2='#5A2622',HN='#E0D6B8',EYE='#F6E24A',CL='#F0EAD8';
  if(pose==='dead'){ W(-8,-4,16,4,D1); W(6,-5,5,4,D2); W(-10,-2,4,1,HN); return; }
  const wf=pose==='walk'?Math.floor(t/120)%2:0;
  W(-4+wf,-7,2,7,D2); W(2-wf,-7,2,7,D2); W(-5,-15,10,8,D1); W(-4,-13,8,1,D2); W(-8,-12,4,1,D2); W(-10,-13,2,2,D1);
  W(-4,-21,8,7,D1); W(-5,-23,2,3,HN); W(3,-23,2,3,HN); W(1,-19,2,1,EYE); W(3,-19,1,1,EYE); W(0,-16,4,1,'#1E1410');
  if(pose==='windup'){ W(5,-24,2,8,D1); W(5,-26,3,2,CL); } else if(pose==='attack'){ W(5,-14,8,2,D1); W(13,-15,2,1,CL); W(13,-13,2,1,CL); } else { W(5,-14,2,6,D1); W(5,-8,3,1,CL); }
};
SPRITES['boss:whitediv']=function(x,y,o){ o=o||{}; const dir=o.dir||1, t=o.t||0, pose=o.pose||'idle', W=painter(x,y,dir,o);
  const W1='#F2F2EC',W2='#D6DAE0',W3='#AAB2BE',W4='#7A8294',HA='#FFFFFF',HN='#D8CFA8',HN2='#9A906E',EYE=o.rage?'#FF3A1A':'#FF6A2A',MO='#5A2A3A',TE='#F8F4E8',PE='#C8913F',PS='#5A3A18',CB='#6E4A2A',CB2='#4A2E18',BA='#E3B93C';
  if(pose==='dead'){ W(-34,-12,56,11,W2); W(-32,-13,50,2,W1); W(-30,-5,50,3,W3); W(18,-14,12,11,W1); W(22,-10,3,1,'#6A6A6A'); W(-10,-8,16,5,PE); W(-44,-6,14,5,CB); W(-24,-3,10,3,W3); return; }
  if(pose==='sleep'){ W(-18,-10,34,10,W3); W(-16,-12,30,3,W2); W(-14,-30,26,20,W2); W(-10,-28,12,8,W1); W(-12,-14,24,5,PE); W(-4,-16,2,2,PS); W(4,-15,2,2,PS);
    W(-6,-40,13,12,W1); W(-2,-34,6,1,W4); W(-8,-44,3,5,HN); W(5,-44,3,5,HN); W(-11,-40,5,18,HA); W(10,-26,4,24,CB); W(9,-4,6,4,CB2);
    for(let i=0;i<3;i++){ const q=((t*0.0006)+i/3)%1; drawIcon('zzz',x+dir*(6+q*10),y-48-q*18,'#CFE0FF',true); } return; }
  const wf=pose==='walk'?Math.floor(t/200)%2:0, rg=o.rage?1:0;
  W(-12+wf,-20,8,20,W3); W(-13+wf,-2,10,2,W4); W(3-wf,-20,8,20,W2); W(4-wf,-19,3,17,W1); W(3-wf,-2,11,2,W3);
  W(-14,-26,26,8,PE); W(-10,-24,2,2,PS); W(-3,-22,2,2,PS); W(4,-25,2,2,PS); W(8,-21,2,2,PS); W(-14,-26,26,1,'#A87430');
  W(-15,-46,28,21,W2); W(-8,-44,14,8,W1); W(-10,-32,20,6,W1); W(-4,-35,8,1,W3); W(-4,-30,8,1,W3); W(-15,-46,3,21,W3);
  W(-20,-45,6,20,W3); W(-21,-26,7,4,W4);
  W(-11,-58,5,26,HA); W(-13,-50,3,16,W1);
  const hy=pose==='roar'?-2:0;
  W(-6,-58+hy,13,12,W1); W(-6,-54+hy,13,1,W3); W(-6,-48+hy,13,2,W2);
  W(2,-53+hy,3,2,EYE); W(-2,-53+hy,2,2,EYE); if(rg||pose==='roar'){ CTX.fillStyle='rgba(255,90,40,0.35)'; CTX.fillRect(Math.round(dir>0?x-4:x-6),Math.round(y-55+hy),10,5); }
  W(0,-49+hy,7,2+(pose==='roar'?2:0),MO); W(1,-49+hy,1,2,TE); W(5,-49+hy,1,2,TE);
  W(-7,-62+hy,3,4,HN); W(-9,-65+hy,3,3,HN); W(-10,-68+hy,2,3,HN2); W(4,-61+hy,3,3,HN); W(5,-64+hy,2,3,HN); W(6,-66+hy,1,2,HN2);
  const raise=pose==='raise', slam=pose==='slam', back=pose==='sweepBack', sweep=pose==='sweep', reach=pose==='reach'||pose==='hold';
  if(raise){ W(12,-62,6,18,W2); W(12,-50,6,2,BA); W(8,-84,8,26,CB); W(6,-86,12,6,CB2); W(7,-78,3,3,CB2); }
  else if(slam){ W(12,-40,18,6,W2); W(18,-40,3,6,BA); W(26,-18,8,20,CB); W(24,-4,12,5,CB2); }
  else if(back){ W(-4,-44,6,16,W2); W(-32,-44,30,7,CB); W(-34,-46,6,10,CB2); }
  else if(sweep){ W(12,-40,14,6,W2); W(24,-44,26,7,CB); W(46,-46,6,10,CB2); }
  else if(reach){ W(12,-42,16,6,W2); W(26,-45,7,10,W1); W(27,-47,1,3,W3); W(30,-47,1,3,W3); }
  else { W(13,-45,6,20,W2); W(13,-38,6,2,BA); W(12,-26,7,4,W3); W(16,-60,6,40,CB); W(14,-62,10,6,CB2); W(17,-52,2,2,CB2); W(19,-40,2,2,CB2); }
  if(pose==='stun'){ for(let i=0;i<3;i++){ const a=t*0.01+i*2.1; px(x+Math.cos(a)*12,y-70+Math.sin(a)*3,2,2,'#F6E27A'); } }
  if(rg&&Math.floor(t/160)%3===0){ px(x-2,y-66,2,2,'rgba(240,240,250,0.5)'); px(x+3,y-70,2,2,'rgba(240,240,250,0.4)'); }
};
function drawAddC(c,F){ const st=c.bst;
  if(c.add==='mirage') return drawGhulC(c,F,true);
  if(c.add==='divling'){ const pose=c.dead?'dead':st.mode==='windup'?'windup':st.mode==='recover'?'attack':(st.mode==='approach'?'walk':'idle'); shadowAt(c.x,c.y,7,0.3); SPRITES['boss:divling'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash}); return; }
  if(c.add==='rider'){ const pose=c.dead?'dead':st.mode==='charge'?'charge':st.mode==='windup'?'windup':st.mode==='stagger'?'rear':(st.mode==='ride'?'walk':'idle'); shadowAt(c.x,c.y,15,0.3);
    SPRITES['boss:rider'](c.x,c.y,{dir:c.dir,pose,t:F.t,flash:st.flash}); if(st.mode==='winded'){ const k=Math.floor(F.t/200)%3; px(c.x+c.dir*16,c.y-30-k,2,2,'rgba(240,240,230,0.6)'); } }
}

/* =================================================================================================
   BOSSES.start — the public entry (the campaign's khan scroll and the test tools call this)
   ================================================================================================= */
function makeBossFighter(key){ const D=DEFS[key];
  const f=pseudoFighter(D.name,key==='owlad'?'kamandgir':'pahlevan',{id:key,boss:key,charkh:D.charkh,stats:{zur:16,tab:16,charkh:D.charkh,fan:12,del:20}});
  f.gear=key==='owlad'?{helmet:3,shoulderR:4,shoulderL:4,chest:4,shinR:3,shinL:3,weapon:4,shield:0}:newGear();
  f.houseCol=key==='owlad'?'#2E4A34':'#3A2B22'; return f; }
function makeRider(i){ return pseudoFighter('Rider of Mazandaran','kamandgir',{add:'rider',addP:{hp:OW.riderHp,armor:OW.riderArmor},charkh:12,houseCol:'#2E4A34'}); }
HOOKS.combatantInit.push((c,f)=>{
  if(!f||f.bossAdd!=='rider') return;
  const P=PEND||{diff:(S&&S.diff)||'pahlevan'}; const mult=hpMultFor(P.diff,'owlad');
  c.add='rider'; c.maxhp=c.hp=Math.round(OW.riderHp*mult); c.armor=OW.riderArmor; c.shield=false; c.armed=true; c.speed=OW.riderSpeed; c.bcharkh=12; c.lassoT=1e9; c.cool=1e9;
  c.bst={mode:'spawn',t:0,left:900,flash:0,hist:[],count:0,phase:0,next:0};
});
Object.assign(Bosses,{
  lastOutcome:null,
  keys:['lion','thirst','azhdaha','peri','owlad','arzhang','whitediv'],
  state(){ return RT.fight&&RT.fight.bs||null; },
  // convenience for tools / the campaign: the strongest fit men of the house, up to the khan's party size
  bestParty(key){ const D=DEFS[key]; if(!D||!S) return []; const pool=S.roster.filter(f=>{ try{ return fit(f); }catch(e){ return !f.dead; } });
    return pool.sort((a,b)=>fpow(b)-fpow(a)).slice(0,D.party[1]); },
  startBest(key, opts){ return this.start(key, this.bestParty(key), opts); },
  info(key){ const D=DEFS[key]; if(!D) return null; return {key, khan:D.khan, name:D.name, title:D.title, legend:D.legend, party:D.party.slice(), hp:D.hp, armor:D.armor, tells:D.tells.slice(), counters:D.counters.slice(), sprite:'boss:'+key}; },
  start(key, party, opts){
    const D=DEFS[key]; opts=opts||{};
    if(!D||RT.fight) return false;
    const mine=(party||[]).filter(f=>f&&!f.dead).slice(0,D.party[1]);
    if(!mine.length) return false;
    const diff=opts.difficulty||(S&&S.diff)||'pahlevan';
    const lethal=opts.lethal!=null?!!opts.lethal:diff==='legend';
    PEND={key, diff, opts};
    try{
      const opps=[makeBossFighter(key)];
      if(key==='owlad'){ opps.push(makeRider(0), makeRider(1)); }
      beginFight({kind:'khan', khan:key, type:lethal?'blood':'honor', purse:opts.purse||0, bet:0, mine, opps, houseName:opts.houseName||D.houseName, lethal});
    } finally { PEND=null; }
    return !!(RT.fight&&RT.fight.bs);
  },
});
})();
