'use strict';
/* ============================================================
   EVENTS, FINALE, ENDINGS, TITLE, LOOP
   ============================================================ */
function fireEvent(){
  const pool=[];
  for(const e of C.events){
    if(e.when&&!e.when(S)) continue;
    const alive=S.roster.filter(f=>!f.dead);
    if(e.need&&alive.length<e.need) continue;
    for(let i=0;i<(e.w||1);i++) pool.push(e);
  }
  if(!pool.length) return;
  const e=RP(pool);
  const alive=S.roster.filter(f=>!f.dead);
  const ctx={ a:alive[0]||null, b:alive[1]||null };
  if(alive.length) ctx.a=RP(alive);
  if(e.need>=2){ ctx.a=alive[0]; ctx.b=alive[1]; }
  RT.evCtx={e,ctx};
  const text=typeof e.t==='function'?e.t(ctx):e.t;
  openModal(`<h2>A matter at the gate</h2><div class="story">${text}</div>
  <div class="choices">${e.ch.map((c,i)=>`<button class="pixbtn" data-a="ev" data-i="${i}">${c.l}</button>`).join('')}</div>`);
}
function resolveEvent(i){
  const {e,ctx}=RT.evCtx; const ch=e.ch[i];
  if(ch.eff){ for(const k in ch.eff){
    if(k==='darics')S.darics+=ch.eff[k]; if(k==='food')S.food=Math.max(0,S.food+ch.eff[k]);
    if(k==='water')S.water=Math.max(0,S.water+ch.eff[k]); if(k==='farr')S.farr=Math.max(0,S.farr+ch.eff[k]);
    if(k==='satrap')S.favor.satrap=clamp(S.favor.satrap+ch.eff[k],-100,100); } }
  if(ch.run) ch.run(ctx);
  const r=typeof ch.r==='function'?ch.r(ctx):ch.r;
  log(`Event: ${ch.l.replace(/\(.*?\)/g,'').trim()}`);
  openModal(`<h2>So it goes</h2><div class="story">${r}</div><button class="pixbtn gold" data-a="closemodal">Continue</button>`);
  RT.evCtx=null; syncBars();
}
/* ---- Nowruz: the invitation, two blood bouts, and the year's ending (campaign-owned) ---- */
function openFinale(){
  if(!S||S.ending) return;
  const endYear=(typeof Campaign.endYear==='function')? Campaign.endYear : doEnding;
  const khans=(typeof Campaign.cleared==='function')? Campaign.cleared() : 0;
  const khanNeed=(B.campaign&&B.campaign.inviteKhans)||4;
  const invited=(typeof Campaign.invited==='function')? Campaign.invited() : S.farr>=B.finaleFameNeed;
  if(!invited){
    return endYear('lamps',`Nowruz came, and the heralds of the Grand Tournament rode past your gate. The invitation went to houses of greater name: you stood at ${Math.floor(S.farr)} Farr of ${B.finaleFameNeed}, with ${khans} of the ${khanNeed} khans that would have opened the lists.`);
  }
  const fitters=S.roster.filter(fit);
  if(!fitters.length) return endYear('lamps','Nowruz came with your invitation gilded and ready, and not one man fit to stand. The herald moved down his list without pausing.');
  S.finaleStage=1;
  AU.music('nowruz'); AU.sfx('fanfare');
  openModal(`<h2>NOWRUZ — THE GRAND TOURNAMENT</h2>
  <div class="story">The haft-sin is laid in every house in the city, the naqqareh sounds from the gatehouse, and the summons is gilded and real: your house is called to the great arena before the Satrap of Satraps. Two bouts stand between your champion and the title <b>JAHAN-PAHLEVAN — Champion of the World</b>: first <b>Puladvand, champion of the Black Lion</b>, then <b>Tahmtan of Turan, champion of champions</b>. Both are blood matches. The whole city is on the stands.</div>
  ${khans?`<div class="story muted">The heralds read out the road your house walked this year: ${khans} of the seven khans. The stands answer each one.</div>`:''}
  <div class="story">Choose your champion:</div>
  <div class="choices">${fitters.map(f=>`<button class="pixbtn" data-a="finalepick" data-fid="${f.id}">${esc(f.name)}${f.epithet?' "'+esc(f.epithet)+'"':''} — ${B.classes[f.cls].n}, hp ${Math.floor(f.hp)}/${maxHp(f)}</button>`).join('')}</div>`);
}
function startFinaleRound(fid, round){
  const f=S.roster.find(x=>x.id===fid); if(!f) return;
  S.finaleChampion=fid;
  const tier=5.4+round*1.1+(S.diff==='legend'?.8:0)-(S.diff==='story'?.9:0);
  const name=round===1?'Puladvand, champion of the Black Lion':'Tahmtan of Turan, champion of champions';
  const o=genOppFighter(tier,name,'#3A2B22');
  closeModal();
  beginFight({kind:'finale', type:'blood', purse:round===1?180:400, bet:0, mine:[f], opps:[o], houseName:round===1?'Nowruz — the first bout':'Nowruz — the final', round});
}
function openFinaleRound2(){
  const f=S.roster.find(x=>x.id===S.finaleChampion);
  if(!f||f.dead||S.lastFinaleLost){ return finishFinale(); }
  S.finaleStage=2;
  AU.music('nowruz');
  const healed=(typeof Campaign.hasRelic==='function') && Campaign.hasRelic('whitediv');
  if(healed){ f.hp=maxHp(f); f.wound=0; }
  openModal(`<h2>THE FINAL</h2>
  <div class="story">${esc(f.name)} stands bloodied but standing. Across the sand waits the last name on the list: Tahmtan of Turan, champion of champions, who has never once knelt. The Satrap of Satraps himself leans forward.</div>
  ${healed?`<div class="story">The Shah's own physicians attend a hero of the Seventh Khan between the bouts: ${esc(f.name)} walks out whole.</div>`:''}
  <div class="choices"><button class="pixbtn gold" data-a="finalego2">Send ${esc(f.name)} out one last time</button>
  <button class="pixbtn red" data-a="finaleforfeit">Forfeit — keep your champion alive</button></div>`);
}
function finishFinale(){
  S.finaleStage=0;
  const endYear=(typeof Campaign.endYear==='function')? Campaign.endYear : doEnding;
  const champ=S.roster.find(x=>x.id===S.finaleChampion);
  if(S.finaleWon){
    endYear('jahan',`${champ?champ.name+(champ.epithet?' "'+champ.epithet+'"':''):'Your champion'} kneels before the Satrap of Satraps and rises JAHAN-PAHLEVAN — Champion of the World. The arm-ring is bound on. The word goes out from the city to every road in the world: the ${S.house} has raised the champion of the age. ${S.mercies>S.killsOrdered?'And they tell, too, of a house that spared the beaten: javanmardi, the old code, kept whole.':'They speak of your house with awe, and a little fear.'}`);
  } else {
    endYear('lamps',`The Grand Tournament went to another house this year. ${champ&&champ.dead?'Your champion did not leave the sand, and the drum plays the long farewell.':'Your champion lives, and that is its own victory.'}`);
  }
}
const ENDINGS={
  jahan:{t:'JAHAN-PAHLEVAN', col:'#E3B93C'},
  lamps:{t:['','ONE LAMP BURNS','TWO LAMPS BURN','THREE LAMPS BURN','FOUR LAMPS BURN'], col:['','#C9A46A','#2FA7A0','#E3742C','#E3B93C']},
  quiet:{t:'THE YEAR TURNS', col:'#2FA7A0'},
  fallen:{t:'THE DRUM FALLS SILENT', col:'#C0392B'}
};
function showEnding(){
  RT.mode='ending';
  const key=S.ending.key, E=ENDINGS[key]||ENDINGS.quiet;
  let n=S.ending.lamps|0;
  if((key==='lamps'||key==='jahan') && !n && typeof Campaign.lamps==='function'){ const L=Campaign.lamps(); n=L.lamps; S.ending.points=L.points; S.ending.parts=L.parts; }
  if(key==='lamps') n=clamp(n||1,1,4);
  const title=Array.isArray(E.t)? E.t[n] : E.t, col=Array.isArray(E.col)? E.col[n] : E.col;
  const showLamps=(key==='lamps'||key==='jahan') && n>0;
  AU.music(key==='fallen'?'doom':(key==='jahan'||n>=3)?'nowruz':'title'); Rain.set(0); RT.rainWant=-1;
  if(key==='jahan') AU.sfx('fanfare'); else if(key==='lamps') AU.sfx('zang');
  closePanel();
  $('topbar').hidden=true; $('bottombar').hidden=true;
  if(RT.modal){ RT.modal=null; $('modalwrap').hidden=true; }
  const parts=Array.isArray(S.ending.parts)? S.ending.parts : [];
  openModal(`<h2 style="color:${col}">${title}</h2>
  ${showLamps?`<div class="camp-lamps"><canvas id="endlamps" width="160" height="56"></canvas><div class="muted">${n} of 4 lamps · ${S.ending.points|0} of 21 points</div></div>`:''}
  <div class="story">${esc(S.ending.note)}</div>
  ${showLamps&&parts.length?`<div class="camp-tally">${parts.map(p=>`<span>${esc(p.l)} <b>${p.p}/${p.max}</b></span>`).join('')}</div>`:''}
  <div class="story muted">Day ${S.day} · ${S.stats.wins} wins, ${S.stats.losses} losses · ${S.mercies} mercies shown · Farr ${Math.floor(S.farr)}</div>
  <button class="pixbtn gold" data-a="newrun">Begin a new year</button>`);
  const cvL=$('endlamps');
  if(cvL && typeof Campaign.drawLamps==='function'){
    const loop=ts=>{ if(RT.mode!=='ending'||!cvL.isConnected||$('modalwrap').hidden) return;
      try{ Campaign.drawLamps(cvL, n, ts||0); }catch(e){ console.error('lamps:', e); return; }
      requestAnimationFrame(loop); };
    loop(0);
  }
}
function showTitle(){
  RT.mode='title'; S=null; Rain.set(0); RT.rainWant=-1;
  $('title').hidden=false; $('topbar').hidden=true; $('bottombar').hidden=true;
  const has=!!Store.get('persia_rt3');
  $('titlemenu').innerHTML=`
    ${has?'<button class="pixbtn gold" data-a="continue">CONTINUE</button>':''}
    <button class="pixbtn" data-a="new" data-v="story">NEW — STORY (gentler)</button>
    <button class="pixbtn" data-a="new" data-v="pahlevan">NEW — PAHLEVAN</button>
    <button class="pixbtn" data-a="new" data-v="legend">NEW — LEGEND (cruel)</button>
    <button class="pixbtn dark" data-a="renamehouse">HOUSE: <span id="hname">${esc(RT.houseName||'House of Piruz')}</span></button>`;
  AU.music('title');
}
function startRun(diff){
  $('title').hidden=true;
  newGame(RT.houseName||'House of Piruz', diff);
  RT.mode='ludus'; RT.sprites=[]; RT.ludusFx=[];
  AU.music('ludus'); AU.sfx('sting');
  syncBars();
  if(S.flags.humbleName) toast('"A humble name," the Morshed says, smiling. The best banner is none.');
  setTimeout(()=>startTutorial(false), 500);
}
/* ---- settings panel ---- */
function openSettingsPanel(){
  openPanel(`<h2>Settings</h2>
  <h3>Sound</h3>
  <div class="rowflex">
    <label>Master <input type="range" min="0" max="1" step=".05" value="${AU.vols.master}" data-vol="master"></label>
    <label>Music <input type="range" min="0" max="1" step=".05" value="${AU.vols.music}" data-vol="music"></label>
    <label>Effects <input type="range" min="0" max="1" step=".05" value="${AU.vols.sfx}" data-vol="sfx"></label>
    <label><input type="checkbox" ${AU.vols.mute?'checked':''} data-a="mutetog"> mute all</label>
  </div>
  <h3>Help</h3>
  <div class="rowflex"><button class="pixbtn gold" data-a="tutstart">Replay the tutorial</button></div>
  <div class="muted" style="margin-top:6px">Quick reminders:
    <ul style="margin:4px 0 0 18px;line-height:1.4">
      <li>1 day ≈ 24 seconds at 1×. Use Pause / 1× / 2× / 3× top-right (Spacebar pauses).</li>
      <li>Click a fighter for his sheet; drag him between posts.</li>
      <li>In the sheet, <b>right-click his body</b> to upgrade armour & weapon, piece by piece.</li>
      <li>Earn darics by winning <b>Games</b> (scheduled — watch the banner) or <b>free Pit fights</b> (the Gate, any day). The Pit is your safety net — it never costs to enter.</li>
      <li><b>If darics stay below zero for 3 days you lose the house.</b> Keep food &amp; water above your fighter count.</li>
    </ul></div>
  ${runHooks('settingsPanel').filter(Boolean).join('')}
  <h3>Run</h3>
  <div class="rowflex"><button class="pixbtn red small" data-a="abandon">Abandon this run</button></div>`);
}
/* ---- tutorial ---- */
/* ---- guided, demonstrative tutorial: highlight a thing, wait for the player to do it ---- */
const INTRO=[
 {msg:"Welcome, master of the house. This is your zurkhaneh — let me walk you through it, hands-on. (I've paused time for now.)", run:()=>{ if(S){ S.speed=0; syncBars(); } }},
 {msg:"These are your pahlevans, at their training posts. Click one to open him.", target:{canvasFighter:true}, ev:'openFighter'},
 {msg:"Give him a drill — tap any one. Over the days you'll watch that stat climb.", target:{dom:'[data-a="train"]'}, ev:'train'},
 {msg:"Now his kit: RIGHT-CLICK a body part to forge it stronger. Try upgrading one piece.", target:{dom:'#doll'}, ev:'upgear'},
 {msg:"Well done. Close his sheet with the X.", target:{dom:'[data-a="closepanel"]'}, ev:'closePanel'},
 {msg:"Coin keeps the house breathing. Open the Gate, on the back wall to the right.", target:{canvas:[404,92,66,58]}, ev:'gate'},
 {msg:"In here: buy food & water (Market) and take quick fights for coin (Pit). Have a look, then close it.", target:{dom:'[data-a="gatetab"][data-v="pit"]'}, ev:'closePanel'},
 {msg:"That's the heart of it. I'll chime in with a quick word whenever something new turns up — and MENU (top-right) replays this. Now press Play to begin!", target:{dom:'[data-a="speed"][data-v="1"]'}, ev:'resume'}
];
function startTutorial(force){ if(!force && Store.get('persia_tutdone')) return; closePanel(); Coach.start(INTRO); }
function canvasRect(x,y,w,h){ const r=cv.getBoundingClientRect(), sx=r.width/480, sy=r.height/270; return {x:r.left+x*sx, y:r.top+y*sy, w:w*sx, h:h*sy}; }
const Coach={
  active:false, mode:null, steps:[], i:0, tip:null, box:null, bub:null,
  dom(){ if(this.box) return; this.box=document.createElement('div'); this.box.id='coachbox';
    this.bub=document.createElement('div'); this.bub.id='coachbubble';
    document.body.appendChild(this.box); document.body.appendChild(this.bub); },
  start(steps){ this.dom(); this.mode='guide'; this.steps=steps; this.i=0; this.active=true; this.showStep(); },
  showStep(){ const s=this.steps[this.i]; if(!s){ this.end(); return; } if(s.run) try{s.run();}catch(e){} this.build(s,false); },
  tipShow(msg,target){ if(this.active) return; this.dom(); this.mode='tip'; this.active=true; this.tip={msg,target}; this.build(this.tip,true); },
  build(s,isTip){
    const gated=!isTip && !!s.ev;
    this.bub.innerHTML=`<div class="cb">${s.msg}<div class="cbrow">${
      isTip? `<span></span><button class="pixbtn small gold" data-a="coachgot">Got it</button>`
      : gated? `<span class="cbhint">▲ try it to go on</span><button class="cbskip" data-a="coachskip">skip tour</button>`
      : `<button class="cbskip" data-a="coachskip">skip</button><button class="pixbtn small gold" data-a="coachnext">${this.i>=this.steps.length-1?'Done':'Next ▶'}</button>`
    }</div></div>`;
    this.bub.classList.add('on'); this.box.classList.add('on'); this.render();
  },
  notify(ev){ if(!this.active||this.mode!=='guide') return; const s=this.steps[this.i]; if(s&&s.ev===ev) this.next(); },
  next(){ this.i++; if(this.i>=this.steps.length) this.end(); else this.showStep(); },
  got(){ this.active=false; this.mode=null; this.hide(); },
  skip(){ this.end(); },
  end(){ this.active=false; this.mode=null; if(S){ Store.set('persia_tutdone','1'); if(S.speed===0){ S.speed=1; syncBars(); } } this.hide(); },
  hide(){ if(this.box) this.box.classList.remove('on'); if(this.bub) this.bub.classList.remove('on'); },
  rectFor(s){ if(!s||!s.target) return null; const t=s.target;
    if(t.canvasFighter){ const sp=RT.sprites&&RT.sprites[0]; return sp? canvasRect(sp.x-14,sp.y-46,28,48):null; }
    if(t.canvas){ return canvasRect(t.canvas[0],t.canvas[1],t.canvas[2],t.canvas[3]); }
    if(t.dom){ const el=document.querySelector(t.dom); if(!el) return null; const r=el.getBoundingClientRect(); return (r.width||r.height)? {x:r.left,y:r.top,w:r.width,h:r.height}:null; }
    return null; },
  render(){ if(!this.active||!this.box) return;
    const s = this.mode==='tip'? this.tip : this.steps[this.i];
    const rect=this.rectFor(s);
    if(rect){ this.box.style.display='block'; this.box.style.left=(rect.x-5)+'px'; this.box.style.top=(rect.y-5)+'px'; this.box.style.width=(rect.w+10)+'px'; this.box.style.height=(rect.h+10)+'px'; }
    else this.box.style.display='none';
    const bw=Math.min(286, window.innerWidth-16); this.bub.style.width=bw+'px';
    let bx,by;
    if(rect){ bx=clamp(rect.x+rect.w/2-bw/2,8,window.innerWidth-bw-8); by=rect.y+rect.h+12; if(by+130>window.innerHeight) by=Math.max(8,rect.y-140); }
    else { bx=clamp(window.innerWidth/2-bw/2,8,window.innerWidth-bw-8); by=Math.min(window.innerHeight*0.5, window.innerHeight-150); }
    this.bub.style.left=bx+'px'; this.bub.style.top=by+'px'; }
};
function firstTip(key,msg,target){ if(!S) return; if(!S.tipsSeen) S.tipsSeen={}; if(S.tipsSeen[key]||Coach.active) return; S.tipsSeen[key]=true; Coach.tipShow(msg,target); }
/* ---- dispatcher ---- */
document.body.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]'); if(!el||el.disabled) return;
  const a=el.dataset.a, v=el.dataset.v, fid=el.dataset.fid;
  AU.init(); if(a!=='ev') AU.sfx('click');
  const F=fid?S&&S.roster.find(x=>x.id===fid):null;
  switch(a){
    case 'continue': if(load()){ $('title').hidden=true; RT.mode='ludus'; RT.sprites=[]; assignPosts(); AU.music('ludus'); if(S.ending){showEnding();} syncBars(); } break;
    case 'new': startRun(v); break;
    case 'renamehouse': { const n=prompt('Name your house:', RT.houseName||'House of Piruz'); if(n){ RT.houseName=n.slice(0,28); const h=$('hname'); if(h)h.textContent=RT.houseName; } } break;
    case 'newrun': closeModal(); Store.del('persia_rt3'); showTitle(); break;
    case 'abandon': if(confirm('Abandon this run? The save is erased.')){ closePanel(); Store.del('persia_rt3'); showTitle(); } break;
    case 'speed': S.speed=+v; syncBars(); Coach.notify(+v===0?'pause':'resume'); break;
    case 'settings': openSettingsPanel(); break;
    case 'tutstart': closePanel(); startTutorial(true); break;
    case 'coachnext': Coach.next(); break;
    case 'coachskip': Coach.skip(); break;
    case 'coachgot': Coach.got(); break;
    case 'closepanel': closePanel(); break;
    case 'closemodal': closeModal(); break;
    case 'openfighter': closePanel(); openFighterPanel(fid); break;
    case 'train': if(F){ F.training=v; Coach.notify('train'); openFighterPanel(fid); } break;
    case 'setcls': if(F){ F.cls=v; if(!B.classes[v].shield) F.gear.shield=Math.min(F.gear.shield,0); openFighterPanel(fid); } break;
    case 'upgear': if(F){ upgradePiece(F, el.dataset.p); drawDoll(F); refreshPieceList(F); } break;
    case 'treat': if(F&&S.darics>=B.treatCost&&F.treatedDay!==S.day){ S.darics-=B.treatCost; F.treatedDay=S.day;
        F.hp=Math.min(maxHp(F),F.hp+30*(S.blessings.includes('anahita')?2:1)); if(F.wound>0)F.wound=Math.max(0,F.wound-1);
        AU.sfx('coin'); openFighterPanel(fid); } break;
    case 'repair': if(F&&S.darics>=B.repairCost&&F.wcond<100){ S.darics-=B.repairCost; F.wcond=100; AU.sfx('hammer'); openFighterPanel(fid); } break;
    case 'repairall': { if(S.darics>=B.repairCost*2){ S.darics-=B.repairCost*2; S.roster.forEach(f=>{if(!f.dead)f.wcond=100;}); AU.sfx('hammer'); openStaffPanel('kaveh'); } } break;
    case 'release': if(F&&confirm(`Release ${F.name} from the house?`)){ S.roster=S.roster.filter(x=>x.id!==fid); assignPosts(); log(`${F.name} left with a fair share and a long look back.`); closePanel(); } break;
    case 'hire': { if(S.darics>=B.hireCost[v]){ S.darics-=B.hireCost[v]; S.staff[v].hired=true; log(`${v==='kaveh'?'Ahangar Kaveh':v==='hakim'?'The Hakim':v==='ashpaz'?'The Ashpaz':'The Morshed'} joins the house.`); openStaffPanel(v); } } break;
    case 'upstaff': { const st=S.staff[v], c=B.upCost[st.lvl+1]; if(c&&S.darics>=c){ S.darics-=c; st.lvl++; openStaffPanel(v); } } break;
    case 'gatetab': openGatePanel(v); break;
    case 'gate': openGatePanel(v); break;
    case 'buyfood': { const n=+v; if(S.darics>=B.foodPrice*n){ S.darics-=B.foodPrice*n; S.food+=n; AU.sfx('coin'); openGatePanel('market'); } } break;
    case 'buywater': { const n=+v; if(S.darics>=B.waterPrice*n){ S.darics-=B.waterPrice*n; S.water+=n; AU.sfx('coin'); openGatePanel('market'); } } break;
    case 'bless': { if(!S.owned)S.owned=S.blessings.slice(); if(S.darics>=B.blessPrice&&!S.owned.includes(v)){ S.darics-=B.blessPrice; S.owned.push(v); if(S.blessings.length<3) S.blessings.push(v); AU.sfx('bell'); log(`${C.blessings[v].n} bought${S.blessings.includes(v)?' and hung':''}.`); openGatePanel('bless'); } } break;
    case 'hang': { if(S.owned.includes(v)&&!S.blessings.includes(v)&&S.blessings.length<3){ S.blessings.push(v); AU.sfx('bell'); log(`${C.blessings[v].n} hangs in the house.`); openGatePanel('bless'); } } break;
    case 'unhang': { const i=S.blessings.indexOf(v); if(i>=0){ S.blessings.splice(i,1); AU.sfx('click'); openGatePanel('bless'); } } break;
    case 'recruit': { const i=+el.dataset.i, cd=S.candidates[i]; if(!cd) break;
      const keep=v==='keep';
      const price=keep?Math.round(cd.price*.7):cd.price;
      if(S.darics<price) break;
      if(S.roster.filter(f=>!f.dead).length>=B.rosterCap) break;
      S.darics-=price; AU.sfx('coin');
      const f=cd.f;
      if(cd.kind==='captive'){
        if(keep){ f.indentured=true; f.stats.del=Math.min(f.stats.del,5); S.farr=Math.max(0,S.farr-2);
          log(`${f.name} ransomed and kept indentured. The Morshed drums a little flatter that evening.`); }
        else { f.freedman=true; f.stats.del=Math.min(20,f.stats.del+3); S.farr+=2;
          log(`${f.name}, ransomed and freed, chose to stay. Gratitude makes strong mortar.`); }
      } else log(`${f.name} signed to the house for ${price} darics.`);
      S.roster.push(f); assignPosts();
      S.candidates.splice(i,1); openGatePanel('serai'); syncBars(); } break;
    case 'pitpick': startPitFight(fid); break;
    case 'pitgo': { const pf=S.roster.find(x=>x.id===fid); const bet=clamp(parseInt(($('gbet')||{}).value)||0,0,Math.floor(S.darics)); S.darics-=bet;
      closeModal(); beginFight({kind:'pit', type:'blood', purse:RI(25,90), bet, mine:[pf], opps:[RT.pitOpp], houseName:'the pit'}); } break;
    case 'gamesgo': startGamesFight(); break;
    case 'gamesdecline': { closeModal(); S.farr=Math.max(0,S.farr-5); S.favor.satrap-=5;
      log('You declined the games. The city shrugs; the Farr dims.'); scheduleNextGames(); syncBars(); } break;
    case 'paytax': { S.darics-=+v; S.favor.satrap+=5; AU.sfx('coin'); log(`Tax paid: ${v} darics.`); closeModal(); syncBars(); } break;
    case 'defaulttax': { S.defaults++; S.favor.satrap-=25; log(`DEFAULT on the tax (${S.defaults}).`); closeModal();
      if(S.defaults>=2) doEnding('fallen','The Satrap\'s men nailed the seizure order to the gate. The deed is his; the drum is no one\'s.');
      else openModal('<h2>The clerk writes</h2><div class="story">He writes for a long time, in beautiful handwriting, and leaves without tea. One more default and the deed goes to the Satrap\'s table.</div><button class="pixbtn" data-a="closemodal">Next time</button>'); } break;
    case 'ev': closeModal(); resolveEvent(+el.dataset.i); break;
    case 'aman': { const Ft=RT.fight; const c=Ft.aman; Ft.aman=null; closeModal();
      if(v==='spare'){ c.yielded=true; S.mercies++; Ft.crowd=clamp(Ft.crowd+(Ft.crowd>55?10:-6),0,100);
        fFloat(c.x,c.y-46,'SPARED','#9FE2A0'); log('Mercy shown in the arena. The city talks of it warmly.'); }
      else if(v==='kill'){ c.dead=true; c.kneel=false; S.killsOrdered++; killFx(c);
        Ft.crowd=clamp(Ft.crowd+(Ft.crowd>55?-8:9),0,100); log('No mercy. The crowd got its blood.'); }
      else { c.yielded=true; fFloat(c.x,c.y-46,'yields'); } } break;
    case 'fightdone': closeModal();
      if(RT.fight&&RT.fight.cfg.kind==='finale'){
        const Ft=RT.fight;
        if(Ft.cfg.round===1){ if(Ft.result){ S.finaleStage=1; RT.fight=null; RT.mode='ludus'; openFinaleRound2(); }
          else { S.lastFinaleLost=true; S.finaleWon=false; RT.fight=null; RT.mode='ludus'; finishFinale(); } }
        else { S.finaleWon=!!Ft.result; S.finaleStage=3; leaveArena(); }
        syncBars(); break;
      }
      leaveArena(); break;
    case 'finalepick': closeModal(); startFinaleRound(fid,1); break;
    case 'finalego2': closeModal(); startFinaleRound(S.finaleChampion,2); break;
    case 'finaleforfeit': closeModal(); S.finaleWon=false; finishFinale(); break;
    case 'mutetog': AU.vols.mute=el.checked; AU.apply(); break;
    default:
      if(ACTIONS[a]){ try{ ACTIONS[a](el, el.dataset); }catch(err){ console.error('action '+a+':', err); } }
  }
});
document.body.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset&&el.dataset.vol){ AU.vols[el.dataset.vol]=parseFloat(el.value); AU.apply(); }
});
document.addEventListener('keydown',e=>{
  if(RT.mode!=='ludus'||!S) return;
  if(e.key===' '&&!RT.panel&&!RT.modal){ e.preventDefault(); S.speed=S.speed===0?1:0; syncBars(); Coach.notify(S.speed===0?'pause':'resume'); }
  if(e.key==='1') {S.speed=1; syncBars(); Coach.notify('resume');}
  if(e.key==='2') {S.speed=2; syncBars(); Coach.notify('resume');}
  if(e.key==='3') {S.speed=3; syncBars(); Coach.notify('resume');}
  if(e.key==='Escape'){ if(RT.panel) closePanel(); }
});
/* ---- main loop ---- */
function frame(ts){
  const dt=Math.min(50, ts-(RT.lastTs||ts)); RT.lastTs=ts;
  if(RT.mode==='ludus'&&S&&!S.ending){
    gameTick(dt);
    updateSprites(dt);
    updateLudusFx(dt);
    runHooks('frame', dt);
    drawLudus();
    drawSpritesLudus();
    drawLudusFx();
    runHooks('drawLudusOverlay');
    const rainy=isRainy();
    if(rainy) drawRain();
    const want = rainy ? (seasonIdx()===3?0.85:0.6) : 0;
    if(AU.ctx && RT.rainWant!==want){ RT.rainWant=want; Rain.set(want); }
    if(rainy && seasonIdx()===3 && AU.ctx){ RT.thunderT=(RT.thunderT||9000)-dt; if(RT.thunderT<=0){ RT.thunderT=11000+Math.random()*16000; Rain.thunder(); } }
    drawWarnRibbon();
    if(RT.dayFlash>0){ RT.dayFlash-=dt*0.002; CTX.fillStyle=`rgba(246,236,201,${clamp(RT.dayFlash*.25,0,.25)})`; CTX.fillRect(0,0,480,270); }
    CTX.fillStyle='#1E1410'; CTX.fillRect(6,6,58,16);
    CTX.fillStyle='#F6ECC9'; CTX.font='13px VT323'; CTX.fillText('DAY '+S.day,10,18);
    CTX.fillStyle='#E3B93C'; CTX.fillRect(6,22,Math.round(58*S.t/B.DAY_MS),2);
    if(RT.modal||S.speed===0){ CTX.fillStyle='#F6ECC9'; CTX.font='11px VT323'; CTX.fillText('· paused ·',10,32); }
  } else if(RT.mode==='arena'&&RT.fight){
    if(!RT.modal) updateFight(dt);
    drawArena();
  } else if(RT.mode==='title'){
    drawTitleScene(ts);
  }
  if(Coach.active) Coach.render();
  requestAnimationFrame(frame);
}
function drawTitleScene(ts){
  CTX.fillStyle='#2B2640'; CTX.fillRect(0,0,480,100);
  px(70,24,6,6,'#F6E27A');
  for(let i=0;i<16;i++) px((i*89+37)%470,(i*53)%66,1,1,'#cfd4e6');
  CTX.fillStyle='#4A3A60'; CTX.beginPath(); CTX.moveTo(0,100); for(let i=0;i<=8;i++) CTX.lineTo(i*60,74-(i%3)*10); CTX.lineTo(480,100); CTX.fill();
  px(0,96,480,18,'#6E5232'); px(0,114,480,156,'#8a7148');
  CTX.fillStyle='#7a6240'; CTX.beginPath(); CTX.ellipse(240,206,70,26,0,0,7); CTX.fill();
  const f=(ts/340|0)%2;
  drawBig(150,212,{skin:2,tunic:1,hair:0,beard:2,cls:'pahlevan',gear:{helmet:2,chest:2,shoulderR:2,shoulderL:2,shinR:1,shinL:1,weapon:2,shield:2},pose:f?'attack':'windup',frame:f,dir:1});
  drawBig(208,216,{skin:4,tunic:0,hair:1,beard:1,cls:'dotigh',gear:{helmet:1,chest:1,shoulderR:0,shoulderL:0,shinR:0,shinL:0,weapon:1,shield:0},pose:f?'block':'idle',frame:f,dir:-1});
  drawBig(300,210,{skin:1,tunic:4,hair:2,beard:2,cls:'kamandgir',gear:{helmet:0,chest:1,shoulderR:1,shoulderL:0,shinR:1,shinL:1,weapon:1,shield:0},pose:'idle',frame:f,dir:-1});
  drawBig(360,206,{skin:3,tunic:6,hair:1,beard:2,cls:'none',pose:'trainZur',frame:f,dir:-1,gear:{}});
  px(354-(10),206-34-(f?6:2),4,9,'#7A5230'); px(360+7,206-34-(f?2:6),4,9,'#7A5230');
}

/* end — PERSIA: House of Strength */
