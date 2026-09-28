'use strict';
/* ============================================================
   THE ARENA — automated class-based fights
   ============================================================ */
function openGamesModal(){
  const gi=S.gamesInfo; if(!gi){ S.nextGamesDay=0; return; }
  S.nextGamesDay=0;
  const oppHtml=gi.opps.map(o=>`<div class="between" style="border:2px solid var(--ink);background:#DCC994;padding:3px 6px;margin:3px 0">
    <span><b>${esc(o.name)}</b> — ${B.classes[o.cls].n}, gear ${B.tierNames[Math.round(gearSum(o)/6)||0]}</span>
    <span class="muted">Zur ${Math.floor(o.stats.zur)} · Charkh ${Math.floor(o.stats.charkh)} · Fan ${Math.floor(o.stats.fan)}</span></div>`).join('');
  const rk=Econ.houseRank(), fav=S.favor&&S.favor.satrap>=((B.econ||{}).favorHigh||20);
  const why=[rk.purseMult>1?`${rk.name} ×${rk.purseMult.toFixed(2)}`:'', fav?"the Satrap's favor +15%":''].filter(Boolean).join(', ');
  openModal(`<h2>The games of ${esc(gi.houseName)}</h2>
  <div class="story">${esc(gi.boss)} sends a herald with scented paper: ${gi.n} of theirs against ${gi.n} of yours, before the city. Purse <b>${gi.purse} darics</b> to the winning house${why?` <span class="muted">(${why})</span>`:''}, more if the crowd roars; a tenth of it even in defeat.
  ${gi.type==='blood'?'<br><b style="color:#9E1F1F">A BLOOD MATCH — to the death, unless mercy is begged and granted.</b>':'<br>An honor match — to yield or knockout.'}</div>
  ${oppHtml}
  <div class="story" style="margin-top:6px">Choose ${gi.n===1?'your fighter':'your '+gi.n+' fighters'}:</div>
  <div class="choices" id="gpick"></div>
  <div class="rowflex" style="margin-top:8px">
    <label>Wager on your house: <input type="number" id="gbet" value="0" min="0" max="${Math.max(0,Math.floor(S.darics))}" style="width:80px;font-family:VT323;font-size:19px"> darics (pays ×2)</label>
  </div>
  <div class="rowflex" style="margin-top:8px">
    <button class="pixbtn gold" id="gfight" disabled data-a="gamesgo">To the arena</button>
    <button class="pixbtn red" data-a="gamesdecline">Decline (−5 Farr, −favor)</button>
  </div>`);
  RT.gamesPick=[];
  const pickBox=$('gpick');
  for(const f of Econ.readyOrder(S.roster.filter(fit))){   // readiest men first
    const b=document.createElement('button'); b.className='pixbtn small';
    b.textContent=`${f.name} — ${B.classes[f.cls].n}, hp ${Math.floor(f.hp)}/${maxHp(f)}`;
    b.onclick=()=>{ AU.sfx('click');
      if(RT.gamesPick.includes(f.id)) RT.gamesPick=RT.gamesPick.filter(x=>x!==f.id);
      else { RT.gamesPick.push(f.id); if(RT.gamesPick.length>gi.n) RT.gamesPick.shift(); }
      pickBox.querySelectorAll('button').forEach(x=>x.classList.toggle('gold', RT.gamesPick.includes(x.dataset.fid)));
      $('gfight').disabled = RT.gamesPick.length!==gi.n;
    };
    b.dataset.fid=f.id;
    pickBox.appendChild(b);
  }
  if(!S.roster.filter(fit).length) pickBox.innerHTML='<span class="muted">No one fit to fight. You must decline.</span>';
}
function startGamesFight(){
  const gi=S.gamesInfo; if(!gi) return;
  const mine=RT.gamesPick.map(id=>S.roster.find(f=>f.id===id)).filter(Boolean);
  if(!mine.length) return;
  const bet=clamp(parseInt(($('gbet')||{}).value)||0,0,Math.floor(Math.max(0,S.darics)));
  if(bet) Econ.spend('wagers', bet, `wager on the house vs ${gi.houseName}`);
  closeModal();
  beginFight({ kind:'games', type:gi.type, purse:gi.purse, bet, mine, opps:gi.opps, houseName:gi.houseName });
}
function startPitFight(fid){
  const f=S.roster.find(x=>x.id===fid); if(!f||!fit(f)||S.pitDay===S.day) return;
  const blood=Econ.pitMode()==='blood';
  const o=Econ.pitGear(genOppFighter(Econ.pitTier(f),'A hooded stranger','#2A2A33'), f);
  if(RC(.2)){ o.gear=newGear(); }   // some pit men arrive with nothing but hands
  closePanel();
  openModal(`<h2>The pit — ${blood?'a blood match':'an honor bout'}</h2><div class="story">Torchlight, low ceiling, coins changing hands in the dark. Across the sand: a hooded shape — could be a farm boy, could be a murderer. The broker waves you down; he takes no fee, only a cut of the wagers.</div>
  <div class="story">${blood?`<b style="color:#9E1F1F">This is a blood match. Either man may die on the sand — ${esc(f.name)} included.</b> The purse is richer for it, and the city remembers.`
    :`An honor bout: it ends when a man yields or is knocked senseless. ${esc(f.name)} will come home — perhaps with a limp.`}</div>
  <div class="rowflex"><label>Wager on ${esc(f.name)}: <input type="number" id="gbet" value="0" min="0" max="${Math.max(0,Math.floor(S.darics))}" style="width:80px;font-family:VT323;font-size:19px"> darics (pays ×2)</label></div>
  <div class="rowflex" style="margin-top:8px"><button class="pixbtn ${blood?'red':'gold'}" data-a="pitgo" data-fid="${f.id}">Down the steps</button>
  <button class="pixbtn" data-a="closemodal">Walk away</button></div>`);
  RT.pitOpp=o; RT.pitBlood=blood;
}
function goPitFight(fid){
  const f=S.roster.find(x=>x.id===fid), o=RT.pitOpp;
  if(!f||!o||!fit(f)||S.pitDay===S.day){ closeModal(); return; }
  S.pitDay=S.day;
  const blood=!!RT.pitBlood;
  if(S.flags.fixedPit){ delete S.flags.fixedPit; o.stats.zur=Math.max(2,o.stats.zur-4); o.stats.charkh=Math.max(2,o.stats.charkh-4); }
  const bet=clamp(parseInt(($('gbet')||{}).value)||0,0,Math.floor(Math.max(0,S.darics)));
  if(bet) Econ.spend('wagers', bet, `wager on ${f.name} in the pit`);
  RT.pitOpp=null;
  closeModal();
  RT.econPitMatch=Econ.pitMatch(f);     // the broker pairs a bruised man with a bruised man (js/12-economy.js)
  beginFight({kind:'pit', type:blood?'blood':'honor', purse:Econ.pitPurse(blood), bet, mine:[f], opps:[o], houseName:'the pit',
    woundChance: blood?null:B.econ.pitWound, hpFloor: blood?0:B.econ.honorHpFloor});
  RT.econPitMatch=null;
}
/* ---- combatants ---- */
function mkCombatant(f, side, i, n){
  const c = {
    f, side, name:f.name, cls:f.cls,
    x: side==='L'? 130-(i*30) : 350+(i*30), y: 185+(i*30) - (n>1?14:0),
    dir: side==='L'?1:-1,
    hp: side==='L'? f.hp : maxHp(f), maxhp: maxHp(f),
    sta: 100, wTier: f.gear.weapon, wcond: side==='L'? f.wcond : 100, armed:true, temp:null,
    armor: armorRed(f), shield: B.classes[f.cls].shield && true, shieldT: f.gear.shield,
    state:'approach', cool: 700+rnd()*700, swingT:0, frame:0, ft:0,
    throwT:0, kneel:false, dead:false, yielded:false, entangled:0, lassoT: 3000+rnd()*2500,
    target:null, speed: 0.017+f.stats.charkh*0.0011,
    dmgMul:(side==='L'&&S.blessings.includes('bahram')?1.15:1)*(f.traits.includes('hotblood')?1.18:1),
    firstHit: side==='L'&&S.blessings.includes('atar')
  };
  runHooks('combatantInit', c, f, side);
  return c;
}
function cWdmg(c){
  if(!c.armed) return c.temp? (c.temp==='dagger'?4.5:5.5) : 2.5;
  return (B.classes[c.cls].wdmg + c.wTier*2) * (0.7+0.3*clamp(c.wcond,0,100)/100);
}
function cCd(c){
  if(!c.armed) return c.temp? 520 : 450;
  return B.classes[c.cls].cd;
}
function cReach(c){
  if(!c.armed) return c.temp? 11 : 9;
  return B.classes[c.cls].reach;
}
function beginFight(cfg){
  RT.mode='arena';
  closePanel();
  const Ls=cfg.mine.map((f,i)=>mkCombatant(f,'L',i,cfg.mine.length));
  const Rs=cfg.opps.map((f,i)=>mkCombatant(f,'R',i,cfg.opps.length));
  RT.fight={
    cfg, all:[...Ls,...Rs], items:[], parts:[], stains:[], floats:[], ropes:[], pending:[],
    t:0, over:false, slowmo:0, crowd:30, shoutT:1500, result:null, endT:0
  };
  runHooks('fightStart', RT.fight);
  AU.music(RT.fight.music||'fight'); Crowd.ensure(); Crowd.set(.18); AU.sfx('roarup'); Rain.set(0); RT.rainWant=-1;
  syncBars();
}
function fSpawnBlood(x,y,n,big){
  const F=RT.fight;
  for(let i=0;i<n;i++) F.parts.push({x,y:y-12,vx:(rnd()*2-1)*(big?.07:.045),vy:-rnd()*(big?.1:.06),g:.00038,t:600+rnd()*500,col:rndp(['#9E1F1F','#C0392B','#7E1414'])});
}
function fSpawnSpark(x,y){
  const F=RT.fight;
  for(let i=0;i<5;i++) F.parts.push({x,y:y-16,vx:(rnd()*2-1)*.08,vy:-rnd()*.07,g:.0004,t:240,col:rndp(['#F6E27A','#FFF','#E3B93C'])});
}
function fFloat(x,y,txt,col){ RT.fight.floats.push({x,y,txt,col:col||'#F6ECC9',t:1100}); }
function enemiesOf(c){ return RT.fight.all.filter(o=>o.side!==c.side && !o.dead && !o.yielded); }
function updateFight(dt){
  const F=RT.fight; if(!F) return;
  const sim=dt*(F.slowmo>0?0.35:1);
  F.slowmo=Math.max(0,F.slowmo-dt);
  F.t+=sim;
  for(const p of F.parts){ p.t-=sim; p.x+=p.vx*sim; p.y+=p.vy*sim; p.vy+=p.g*sim;
    if(p.t<=0&&p.col!=='#FFF'&&p.col!=='#F6E27A'&&F.stains.length<170){ F.stains.push({x:p.x,y:p.y,r:1+rnd()*2}); } }
  F.parts=F.parts.filter(p=>p.t>0);
  for(const fl of F.floats){ fl.t-=dt; fl.y-=dt*.012; }
  F.floats=F.floats.filter(f=>f.t>0);
  F.ropes=F.ropes.filter(r=>(r.t-=sim)>0);
  F.shoutT-=dt;
  if(F.shoutT<=0){ F.shoutT=2200+rnd()*2600;
    if(F.crowd>40&&!F.over) fFloat(60+rnd()*360, 56+rnd()*20, rndp(C.shouts.hit), '#E3B93C'); }
  for(const it of F.items){
    if(it.air){ it.x+=it.vx*sim; it.y+=it.vy*sim; it.vy+=.00045*sim;
      if(it.y>=it.gy){ it.y=it.gy; it.air=false; AU.sfx('thud'); } }
  }
  if(F.over){
    F.endT+=dt;
    if(F.endT>2400 && !F.resultShown){ F.resultShown=true; showFightResult(); }
    return;
  }
  if(F.aman) return;
  // resolve swings that have finished their wind-up (fight-clock time, so slow-mo and pauses apply)
  if(F.pending.length){
    const due=F.pending.filter(h=>h.at<=F.t);
    if(due.length){ F.pending=F.pending.filter(h=>h.at>F.t); for(const h of due){ resolveHit(F,h.a,h.t,h.strikes); if(F.over) break; } }
  }
  for(const c of F.all){
    if(c.dead) continue;
    c.ft+=sim; if(c.ft>240){ c.ft=0; c.frame++; }
    if(c.kneel||c.yielded) continue;
    if(c.entangled>0){ c.entangled-=sim; continue; }
    if(firstHook('combatantAI', c, F, sim)) continue;   // e.g. bosses run their own behaviour
    c.sta=clamp(c.sta + sim*0.006*(S.blessings.includes('rakhsh')&&c.side==='L'?2:1), 0, 100);
    c.cool-=sim;
    const foes=enemiesOf(c);
    if(!foes.length) continue;
    c.target=foes.reduce((a,b)=>dist(c,a||b)<dist(c,b)?a:b, c.target&&!c.target.dead&&!c.target.yielded?c.target:foes[0]);
    const T=c.target, d=dist(c,T);
    c.dir=T.x>c.x?1:-1;
    const brave=c.f.traits.includes('lionheart'), craven=c.f.traits.includes('coward');
    if(c.hp<c.maxhp*(craven?.3:.14) && !brave && c.state!=='flee' && c.state!=='pickup' && RC(.0035)){
      c.kneel=true; AU.sfx('scream'); Crowd.burst();
      if(F.cfg.type==='blood'){ queueAman(c); } else { c.yielded=true; fFloat(c.x,c.y-44,'yields!'); }
      continue;
    }
    // disarmed logic: recover own weapon, or flee and beg the crowd
    if(!c.armed && !c.temp){
      const own=F.items.find(it=>it.owner===c&&!it.air);
      const foeNearOwn=own?foes.some(o=>dist(o,own)<36):true;
      if(own && !foeNearOwn && c.state!=='pickup'){ c.state='pickup'; }
      else if(c.state!=='pickup' || !own){
        c.state='flee';
        c.throwT+=sim;
        if(c.throwT>3300+(c.crowdAsked?2600:0)){ c.throwT=0; c.crowdAsked=true;
          if(F.crowd>25||rnd()<.5){
            const fromX=rnd()<.5?20+rnd()*80:380+rnd()*80;
            const kind=rnd()<.35?'dagger':'club';
            F.items.push({x:fromX,y:46,gy:190+rnd()*44,vx:(c.x-fromX)*0.00045,vy:-.04,air:true,kind,thrown:true});
            fFloat(fromX,52,rndp(C.shouts.throwin),'#E3B93C'); AU.sfx('whoosh'); Crowd.burst();
          }
        }
      }
    }
    if(c.state==='flee'){
      const away=c.x<T.x?-1:1;
      c.x+=away*c.speed*1.25*sim; c.y+=(((c.x*7)%50)+170-c.y)*0.002*sim;
      c.x=clamp(c.x,70,410); c.y=clamp(c.y,150,245);
      c.dir=away>0?1:-1;
      const near=F.items.find(it=>!it.air&&dist(c,it)<12);
      if(near){
        if(near.kind){ c.temp=near.kind; } else { c.armed=true; c.wTier=near.tier; }
        F.items.splice(F.items.indexOf(near),1); c.state='approach';
        fFloat(c.x,c.y-44,'armed again!','#9FE2A0'); Crowd.burst();
      }
      continue;
    }
    if(c.state==='pickup'){
      const own=F.items.find(it=>it.owner===c&&!it.air);
      if(!own){ c.state='approach'; continue; }
      if(dist(c,own)<10){ c.armed=true; c.wTier=own.tier; F.items.splice(F.items.indexOf(own),1); c.state='approach'; fFloat(c.x,c.y-44,'rearmed!','#9FE2A0'); }
      else { c.x+=Math.sign(own.x-c.x)*c.speed*1.15*sim; c.y+=Math.sign(own.y-c.y)*c.speed*.8*sim; }
      continue;
    }
    if(c.swingT>0){ c.swingT-=sim; if(c.swingT<=0) c.state='approach'; continue; }
    // kamandgir: the lasso
    if(c.cls==='kamandgir' && c.armed && !T.entangled){
      c.lassoT-=sim;
      if(c.lassoT<=0 && d<34 && d>12){
        c.lassoT=5200+rnd()*2600;
        T.entangled=1100+c.f.stats.fan*25;
        F.ropes.push({x1:c.x,y1:c.y-24,x2:T.x,y2:T.y-18,t:700});
        fFloat(T.x,T.y-44,'ROPED!','#E3B93C'); AU.sfx('whoosh'); Crowd.burst();
        F.crowd=clamp(F.crowd+5,0,100);
      }
    }
    const reach=cReach(c);
    if(d>reach+3){
      c.state='approach';
      const spd=c.speed*(c.sta<25?.6:1);
      c.x+=Math.sign(T.x-c.x)*spd*sim;
      c.y+=Math.sign(T.y-c.y)*spd*.7*sim;
      c.x=clamp(c.x,70,410); c.y=clamp(c.y,150,245);
    } else if(c.cool<=0){
      doAttack(c,T);
    } else {
      c.state = (T.swingT>0 && (c.shield||c.armed) && rnd()<.55)?'block':'circle';
      if(c.state==='circle'){ c.y+=Math.sin(F.t*.002+c.x)*0.008*sim; }
    }
  }
  const Lup=F.all.some(c=>c.side==='L'&&!c.dead&&!c.yielded);
  const Rup=F.all.some(c=>c.side==='R'&&!c.dead&&!c.yielded);
  if(!Lup||!Rup){ endFight(Lup); }
}
function doAttack(a,t){
  const F=RT.fight;
  a.state='attack'; a.swingT=260;
  a.sta=Math.max(0,a.sta-10*(S.blessings.includes('rakhsh')&&a.side==='L'?.5:1));
  a.cool=cCd(a)*(1.35-a.f.stats.charkh*0.02)*(a.sta<25?1.5:1);
  const strikes = (a.cls==='dotigh'&&a.armed)? 2 : 1;
  for(let s=0;s<strikes;s++) F.pending.push({at:F.t+180+s*150, a, t, strikes});
}
function resolveHit(F,a,t,strikes){
      if(!RT.fight||RT.fight!==F||F.over||t.dead||a.dead||a.yielded||a.kneel) return;
      if(dist(a,t)>cReach(a)+6){ AU.sfx('whoosh'); return; }
      const blocking = t.state==='block' && !t.entangled;
      const dodge = t.entangled?0:clamp((t.f.stats.charkh-a.f.stats.charkh)*0.02+0.08+(t.cls==='dotigh'?.05:0),0.03,0.32);
      if(rnd()<dodge && !blocking){ fFloat(t.x,t.y-44,'dodge!'); return; }
      if(blocking){
        AU.sfx('clang'); fSpawnSpark((a.x+t.x)/2,(a.y+t.y)/2);
        F.crowd=clamp(F.crowd+1,0,100);
        const aFan=a.f.stats.fan+(a.f.traits.includes('cunning')?4:0);
        const tFan=t.f.stats.fan+(t.f.traits.includes('cunning')?4:0);
        if(t.armed&&rnd()<clamp(.05+(aFan-tFan)*.008 - (t.shield?0.02:0),.015,.18)) return disarm(t);
        if(a.armed&&rnd()<.025) return disarm(a);
        a.wcond=Math.max(20,a.wcond-1);
        return;
      }
      let dmg=(cWdmg(a)*a.dmgMul + a.f.stats.zur*0.35 + rnd()*3)*(strikes===2?0.62:0.85);
      if(a.firstHit){ dmg*=1.6; a.firstHit=false; fFloat(t.x,t.y-48,'ATAR BURNS!','#F6A24A'); }
      const helm=t.f.gear?t.f.gear.helmet:0;
      let crit=rnd()<clamp(0.05+a.f.stats.fan*0.008 - helm*0.008, 0.01, 0.3);
      if(crit){ dmg*=1.8; }
      if(t.entangled){ dmg*=1.3; }
      // hooks may change dmg (pre-armour), armour (e.g. piercing) or crit
      const hc={F, a, t, dmg, crit, armor: t.armor + (t.shield?t.shieldT*0.4:0)};
      runHooks('modifyHit', hc);
      crit=hc.crit; if(crit) AU.sfx('bell');
      dmg=Math.max(hc.dmg>0?1:0, Math.round(hc.dmg - hc.armor));
      hc.dmg=dmg;
      t.hp-=dmg;
      runHooks('afterHit', hc);
      t.x+=a.dir*3; t.x=clamp(t.x,70,410);
      fSpawnBlood(t.x,t.y,Math.min(14,3+dmg),crit);
      AU.sfx('hit'); if(crit){ Crowd.burst(); F.slowmo=300; }
      F.crowd=clamp(F.crowd+(crit?5:2)*(S.blessings.includes('mithra')?1.4:1)*(a.f.traits.includes('darling')?1.5:1),0,100);
      Crowd.set(.15+F.crowd*.004);
      fFloat(t.x,t.y-46,'-'+dmg, crit?'#FFD23E':'#FF8B8B');
      if(a.armed) a.wcond=Math.max(20,a.wcond-(0.8+rnd()*0.8));
      if(dmg>15&&rnd()<.3&&t.armed&&!t.f.traits.includes('ironjaw')) disarm(t);
      if(t.hp<=0){
        t.hp=0;
        if(F.cfg.type==='blood'){ t.dead=true; killFx(t); }
        else { t.yielded=true; t.kneel=true; fFloat(t.x,t.y-46,'knocked out!'); AU.sfx('scream'); }
      }
}
function disarm(c){
  const F=RT.fight;
  if(!c.armed) return;
  F.items.push({x:c.x,y:c.y-12,gy:188+rnd()*46,vx:(rnd()*2-1)*.05,vy:-.06,air:true,owner:c,tier:c.wTier,cls:c.cls});
  c.armed=false; c.temp=null;
  AU.sfx('clang'); AU.sfx('scream'); Crowd.burst();
  fFloat(c.x,c.y-48,'DISARMED!','#FFD23E');
  F.crowd=clamp(F.crowd+6,0,100);
}
function killFx(t){
  const F=RT.fight;
  AU.sfx('scream'); AU.sfx('thud'); Crowd.burst(); F.slowmo=600;
  fSpawnBlood(t.x,t.y,22,true);
  F.crowd=clamp(F.crowd+8,0,100);
}
function queueAman(c){
  const F=RT.fight;
  F.aman=c;
  const mercyCrowd=F.crowd>55;
  openModal(`<h2>AMAN! — the plea for mercy</h2>
  <div class="story">${esc(c.name)} ${c.side==='L'?'<b>of your house</b>':''} kneels in the bloody sand, one finger raised to the crowd. ${mercyCrowd?'The stands chant <b>"AMAN!"</b> — spare the brave!':'The stands howl <b>"TAMOOM KON!"</b> — finish it!'}</div>
  <div class="choices">
  ${c.side==='R'?`
    <button class="pixbtn gold" data-a="aman" data-v="spare">Spare him <span class="muted">(javanmardi — the city remembers mercy${mercyCrowd?', the crowd approves':''})</span></button>
    <button class="pixbtn red" data-a="aman" data-v="kill">Death <span class="muted">(${mercyCrowd?'the crowd wanted mercy':'the crowd wants blood'})</span></button>`
  :`<button class="pixbtn" data-a="aman" data-v="accept">Accept his surrender — better shamed than dead</button>`}
  </div>`);
}
function endFight(playerWon){
  const F=RT.fight;
  F.over=true; F.result=playerWon;
  Crowd.set(.4); Crowd.burst();
  for(const c of F.all){ if(!c.dead&&!c.yielded&&((c.side==='L')===playerWon)){ c.state='celebrate'; } }
  AU.sfx('sting');
  runHooks('fightEnd', F, playerWon);
}
function showFightResult(){
  const F=RT.fight, cfg=F.cfg, won=F.result;
  let lines=[];
  for(const c of F.all.filter(x=>x.side==='L')){
    const f=c.f;
    f.hp=Math.max(c.dead?0:6, Math.round(c.hp));
    f.wcond=Math.round(clamp(c.wcond-RI(4,10),15,100));
    if(c.dead){ f.dead=true; lines.push(`<b>${esc(f.name)}</b> died on the sand. The drum will play the long farewell.`); S.roster.filter(x=>!x.dead).forEach(x=>x.stats.del=Math.max(1,x.stats.del-2)); }
    else if(c.yielded){ f.losses++; if(RC(cfg.woundChance!=null?cfg.woundChance:.5)){ wound(f,0); lines.push(`<b>${esc(f.name)}</b> yielded, and limps home (${f.wound} days hurt).`); } else lines.push(`<b>${esc(f.name)}</b> yielded with bones intact.`); f.stats.del=Math.max(1,f.stats.del-1); }
    else if(won){ f.wins++; f.fame+=3; f.stats.del=Math.min(20,f.stats.del+1);
      if(f.fame>=8&&!f.epithet){ f.epithet=RP(C.epithets); lines.push(`The crowd names <b>${esc(f.name)}</b>: "${f.epithet}"!`); } }
  }
  // purses, wagers, Farr, the record and the games "heat" — all through the ledger (js/12-economy.js)
  const pay=Econ.settleFight(F, won, lines);
  const gold=pay.gold, farr=pay.farr;
  F.gold=gold; F.farrGain=farr;
  runHooks('fightResult', F, lines, won);
  log(pay.log);
  openModal(`<h2>${pay.title}</h2>
  <div class="story">${pay.story}</div>
  <div class="story">${lines.join('<br>')||''}</div>
  <button class="pixbtn gold" data-a="fightdone">Back to the house</button>`);
  save();
}
function leaveArena(){
  RT.fight=null; RT.mode='ludus';
  AU.music('ludus'); Crowd.set(0);
  assignPosts(); RT.sprites=[];
  if(!S.nextGamesDay && S.day<B.YEAR_DAYS-8) scheduleNextGames();
  if(S.finaleStage===1){ S.finaleStage=2; openFinaleRound2(); return; }
  if(S.finaleStage===3){ finishFinale(); return; }
  syncBars();
}
/* ---- arena drawing ---- */
function drawArena(){
  const F=RT.fight;
  CTX.fillStyle='#1B1730'; CTX.fillRect(0,0,480,270);
  for(let tier=0;tier<3;tier++){
    const y=14+tier*20;
    px(0,y+10,480,12,['#5C4226','#54391F','#4A3320'][tier]);
    for(let i=0;i<40;i++){
      const cxp=6+i*12+(i%3), jig=((i*31+(S?S.day:1)*7+tier*13)%5);
      const bounce=(F&&F.crowd>45)? Math.round(Math.sin((F?F.t:0)*.008+i)*1.5) : 0;
      px(cxp, y+2+(jig>3?1:0)+bounce, 5,5, ['#E2B488','#C99868','#8F6238','#B07F4F','#6F4A28'][(i+tier)%5]);
      px(cxp, y+(jig>3?1:0)+bounce, 5,2, ['#2B4C8C','#A4502E','#3F7044','#7A3060','#B7842B'][(i*7+tier)%5]);
      if(F&&F.crowd>70&&(i+tier)%4===0) px(cxp-1,y-2+bounce,2,3,'#E2B488');
    }
  }
  px(206,4,68,26,'#7A3060'); px(208,6,64,3,'#E3B93C'); px(230,12,18,14,'#1E1410');
  drawBig(240,30,{skin:1,tunic:3,hair:1,beard:2,cls:'none',pose:'rest',frame:0,dir:1,gear:{}});
  px(0,76,480,10,'#8F6238');
  CTX.fillStyle='#D9B36C'; CTX.fillRect(0,86,480,184);
  CTX.fillStyle='#C9A055'; CTX.beginPath(); CTX.ellipse(240,178,210,84,0,0,7); CTX.fill();
  CTX.fillStyle='#D9B36C'; CTX.beginPath(); CTX.ellipse(240,178,200,76,0,0,7); CTX.fill();
  px(8,116,28,44,'#4A3320'); px(444,116,28,44,'#4A3320');
  if(!F) return;
  for(const st of F.stains){ CTX.fillStyle='#7E141488'; CTX.fillRect(Math.round(st.x),Math.round(st.y),Math.round(st.r*2),Math.round(st.r)); }
  for(const it of F.items){
    if(it.kind==='club'){ px(it.x,it.y-7,3,8,'#7A5230'); }
    else if(it.kind==='dagger'){ px(it.x,it.y-5,2,6,'#9aa3ad'); px(it.x-1,it.y-1,4,1,'#E3B93C'); }
    else { px(it.x,it.y-9,2,10,WBLADE[it.tier||0]); px(it.x-1,it.y-1,4,2,'#E3B93C'); }
  }
  for(const r of F.ropes){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1;
    CTX.beginPath(); CTX.moveTo(r.x1,r.y1); CTX.quadraticCurveTo((r.x1+r.x2)/2,(r.y1+r.y2)/2-8,r.x2,r.y2); CTX.stroke(); }
  runHooks('drawArenaGround', F);      // ground-level telegraphs, props, markers (under the fighters)
  const sorted=F.all.slice().sort((a,b)=>a.y-b.y);
  for(const c of sorted){
    const pose=c.dead?'dead':(c.kneel||c.yielded)?'kneel':(c.state==='attack')?'attack':(c.state==='block')?'block':(c.state==='flee')?'flee':(c.state==='celebrate')?'trainZur':(c.swingT>120?'windup':(c.state==='approach'&&dist(c,c.target||c)>2?'walk':'idle'));
    if(!firstHook('drawCombatant', c, pose))
    drawBig(c.x,c.y,{skin:c.f.skin,tunic:c.f.tunic,houseCol:c.side==='R'?c.f.houseCol:null,hair:c.f.hair,beard:c.f.beard,
      cls:c.cls, gear:c.f.gear, pose, frame:c.frame, dir:c.dir, noWeapon:!c.armed&&!c.temp, hideShield:!c.shield });
    if(c.temp){ if(c.temp==='club') px(c.x+8*c.dir,c.y-26,3,9,'#7A5230'); else px(c.x+8*c.dir,c.y-26,2,7,'#9aa3ad'); }
    if(c.entangled>0){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1;
      for(let i=0;i<3;i++){ CTX.beginPath(); CTX.ellipse(c.x,c.y-16-i*5,8,2.4,0,0,7); CTX.stroke(); } }
    if(!c.dead){
      const w=20, hx=Math.round(c.x)-10, hy=Math.round(c.y)-44;
      px(hx,hy,w,3,'#1E1410'); px(hx,hy,Math.round(w*clamp(c.hp/c.maxhp,0,1)),3, c.side==='L'?'#6FA065':'#C0392B');
      px(hx,hy+4,Math.round(w*clamp(c.sta/100,0,1)),1,'#2FA7A0');
    }
  }
  for(const p of F.parts){ px(p.x,p.y,2,2,p.col); }
  runHooks('drawArenaOverlay', F);     // above the fighters: storms, vision masks, boss HUD
  CTX.font='10px VT323';
  for(const fl of F.floats){ CTX.fillStyle='#1E1410'; CTX.fillText(fl.txt,Math.round(fl.x)+1,Math.round(fl.y)+1); CTX.fillStyle=fl.col; CTX.fillText(fl.txt,Math.round(fl.x),Math.round(fl.y)); }
  px(190,254,100,8,'#1E1410'); px(192,256,Math.round(96*F.crowd/100),4,'#E3B93C');
  CTX.fillStyle='#F6ECC9'; CTX.font='10px VT323'; CTX.fillText('CROWD',146,262);
  CTX.font='12px VT323';
  const label=F.cfg.kind==='pit'?'THE PIT':(F.cfg.houseName||'THE GAMES').toUpperCase();
  CTX.fillText(label, 240-CTX.measureText(label).width/2, 96);
  if(F.over){ CTX.font='22px VT323'; const t=F.result?'VICTORY!':'DEFEAT';
    CTX.fillStyle='#1E1410'; CTX.fillText(t,242-CTX.measureText(t).width/2,142); CTX.fillStyle=F.result?'#E3B93C':'#C0392B'; CTX.fillText(t,240-CTX.measureText(t).width/2,140); }
}
