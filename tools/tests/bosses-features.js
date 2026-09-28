// Feature checks for js/15-bosses.js. Usage: node features.js <gameDir>
const HP = require('path').join(__dirname, '../harness/harness.js');
const dir = process.argv[2];
const fails = [];
const check = (name, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!cond) fails.push(name); };
(async () => {
  const H = await require(HP).boot(dir);
  const ev = (s) => H.w.eval(s);
  H.pump(3); H.w.localStorage.setItem('persia_tutdone', '1');
  H.click(H.$('[data-a="new"][data-v="pahlevan"]')); H.pump(40); H.resolveUI(10);
  const party = (n, avg, wt, cls) => ev(`(()=>{ S.roster=[]; const cl=${JSON.stringify(cls || ['pahlevan', 'kamandgir', 'dotigh'])};
    for(let i=0;i<${n};i++){ const f=newFighter({base:${avg},cls:cl[i%cl.length]}); for(const s of ['zur','tab','charkh','fan']) f.stats[s]=${avg}; f.stats.del=10;
      for(const p of PIECES) f.gear[p]=Math.max(0,${wt}-1); f.gear.weapon=${wt}; if(!B.classes[f.cls].shield) f.gear.shield=0; f.hp=maxHp(f); S.roster.push(f); }
    assignPosts(); return S.roster.length; })()`);
  const endFight = () => ev('RT.fight=null; RT.mode="ludus"; if(RT.modal) closeModal(); syncBars();');

  // --- API surface
  check('Bosses.defs has 7 khans', ev('Object.keys(Bosses.defs).sort().join()') === 'arzhang,azhdaha,lion,owlad,peri,thirst,whitediv');
  check('SPRITES registered for every boss', ev(`['lion','thirst','azhdaha','peri','owlad','arzhang','whitediv'].every(k=>typeof SPRITES['boss:'+k]==='function')`));
  check('Bosses.info returns tells & counters', ev(`(()=>{ const i=Bosses.info('azhdaha'); return i.tells.length>=2&&i.counters.length>=2&&i.party[1]===2; })()`));
  check('B.bosses tunables present', ev('!!(B.bosses&&B.bosses.lion&&B.bosses.whitediv&&B.bosses.minTell>=600)'));
  check('unknown khan / empty party refused', ev(`Bosses.start('nope',S.roster)===false && Bosses.start('lion',[])===false`));
  // every tell >= 600ms
  check('all move tells >= 600 ms', ev(`(()=>{ const bad=[]; for(const k in Bosses.defs){ const D=Bosses.defs[k]; const fake={bst:{phase:0,rage:false}};
      for(const m of D.moves){ if(!m.tell) continue; for(const ph of [0,1,2,3]){ fake.bst.phase=ph; const v=typeof m.tell==='function'?m.tell(fake,null):m.tell; if(v<600) bad.push(k+'.'+m.id+'@'+ph+'='+v); } } }
      const bz=B.bosses; for(const k of ['lion','thirst','azhdaha','peri','owlad','arzhang','whitediv']) for(const f in bz[k]) if(/Tell/.test(f)&&bz[k][f]<600) bad.push(k+'.'+f+'='+bz[k][f]);
      return bad.join(',')||'none'; })()`) === 'none');

  // --- portraits on a separate canvas (campaign scroll use)
  check('portrait sprites draw on a foreign ctx', ev(`(()=>{ const cv2=document.createElement('canvas'); cv2.width=80; cv2.height=80; const g=cv2.getContext('2d'); const old=CTX; setCtx(g);
      try{ for(const k of Bosses.keys) SPRITES['boss:'+k](40,70,{dir:1,pose:'idle',t:1234}); SPRITES['boss:peri'](40,70,{trueForm:true}); SPRITES['boss:whitediv'](40,70,{pose:'sleep'}); SPRITES['boss:divling'](40,70,{}); SPRITES['boss:rider'](40,70,{pose:'charge'}); } finally{ setCtx(old); } return true; })()`));

  // --- lion: buttons, calls, keyboard
  party(1, 9, 2, ['pahlevan']);
  check('Bosses.start(lion) begins a khan fight', ev(`Bosses.start('lion', S.roster.slice(), {purse:100})`) === true);
  check('fight cfg kind/type/purse', ev(`RT.fight.cfg.kind==='khan'&&RT.fight.cfg.khan==='lion'&&RT.fight.cfg.type==='honor'&&RT.fight.cfg.purse===100`));
  check('music scene boss:lion', ev(`RT.fight.music==='boss:lion'`));
  check('boss HP scaled (pahlevan)', ev(`RT.fight.bs.boss.maxhp===Math.round(B.bosses.lion.hp*((B.bosses.tune&&B.bosses.tune.lion&&B.bosses.tune.lion.hp)||1))`));
  check('action bar shows the Morshed calls', !!H.$('#bosscalls [data-a="bosscall"][data-v="hazar"]') && !!H.$('#bosscalls [data-v="hala"]'));
  check('2 charges at Morshed lvl 1', ev('RT.fight.bs.charges') === 2);
  H.pump(60, 33);  // past intro
  // wait for a heavy windup then press Hazar via a real click
  let gotHazar = false;
  for (let i = 0; i < 900 && !gotHazar; i++) {
    H.pump(1, 33);
    if (ev(`RT.fight&&!RT.fight.over&&RT.fight.bs.zones.some(z=>!z.light&&z.readable!==false)`)) {
      H.pump(1, 33);
      const btn = H.$('#bosscalls [data-v="hazar"]');
      if (btn && !btn.disabled) { H.click(btn); gotHazar = ev('RT.fight.bs.charges') === 1; }
    }
  }
  check('Hazar! clickable during a wind-up and spends a charge', gotHazar);
  check('Hazar! sets every in-zone hero to evade/brace', ev(`RT.fight.bs.zones.filter(z=>!z.light).every(z=>RT.fight.all.filter(h=>h.side==='L'&&!h.dead&&!h.yielded&&!(h.bfx&&h.bfx.kd>0)).every(h=>{ const b=h.bfx; return !b||!b.react||b.react.kind!=='fail'; }))`));
  let gotHala = false;
  for (let i = 0; i < 1500 && !gotHala; i++) {
    H.pump(1, 33);
    if (ev(`RT.fight&&!RT.fight.over&&['recover','stun'].includes(RT.fight.bs.boss.bst.mode)`)) {
      H.pump(4, 33);
      H.w.document.dispatchEvent(new H.w.KeyboardEvent('keydown', { key: 'w' }));
      gotHala = ev('RT.fight.bs.halaT>RT.fight.t');
    }
  }
  check('Hala! via key W during recovery (+50% window)', gotHala);
  check('no charges left disables buttons', ev('RT.fight.bs.charges') === 0 && (() => { H.pump(8, 33); const b = H.$('#bosscalls [data-v="hazar"]'); return !b || b.disabled; })());
  H.runFight(30000);
  const out = JSON.parse(ev('JSON.stringify(Bosses.lastOutcome)'));
  check('lion outcome recorded', out && out.key === 'lion' && typeof out.won === 'boolean' && out.fightMs > 5000, out);
  check('back in the hall after fightdone', ev('RT.mode') === 'ludus' && !ev('RT.fight'));
  check('call buttons gone after the fight', !H.$('#bosscalls'));
  check('S still JSON-serialisable after a boss fight', ev(`(()=>{ try{ JSON.stringify(S); return true; }catch(e){ return false; } })()`));
  check('save/load round trip', ev(`(()=>{ save(); const d=S.day; S=null; return load()&&S.day===d; })()`));

  // --- difficulty scaling & lethal
  party(2, 13, 3);
  ev(`Bosses.start('peri', S.roster.slice(), {difficulty:'story'})`);
  check('story HP x0.8', ev(`RT.fight.bs.boss.maxhp===Math.round(B.bosses.peri.hp*0.8*((B.bosses.tune&&B.bosses.tune.peri&&B.bosses.tune.peri.hp)||1))`));
  check('Yazdan call offered vs the peri', !!H.$('#bosscalls [data-v="yazdan"]'));
  H.pump(70, 33);
  const yz = H.$('#bosscalls [data-v="yazdan"]'); if (yz && !yz.disabled) H.click(yz);
  H.pump(3, 33);
  check('Be Nam-e Yazdan breaks the veil', ev('!RT.fight.bs.boss.bst.veiled'));
  endFight();
  party(3, 14, 3);
  ev(`Bosses.start('arzhang', S.roster.slice(), {difficulty:'legend'})`);
  check('legend HP x1.25 and lethal by default', ev(`RT.fight.bs.boss.maxhp===Math.round(B.bosses.arzhang.hp*1.25*((B.bosses.tune&&B.bosses.tune.arzhang&&B.bosses.tune.arzhang.hp)||1))&&RT.fight.cfg.type==='blood'`));
  check('Sistan call offered vs Arzhang', !!H.$('#bosscalls [data-v="sistan"]'));
  H.runFight(30000);
  check('legend fight resolves (aman modals handled)', ev('RT.mode') === 'ludus');
  // --- 3 charges with a master Morshed
  ev('S.staff.morshed.lvl=3'); party(2, 14, 3);
  ev(`Bosses.start('owlad', S.roster.slice(), {})`);
  check('3 charges with Morshed level 3', ev('RT.fight.bs.charges') === 3);
  check('Owlad arrives with 2 riders', ev(`RT.fight.all.filter(c=>c.add==='rider').length`) === 2);
  // force Owlad to the yield threshold
  H.pump(80, 33);
  ev(`(()=>{ const F=RT.fight, o=F.bs.boss; o.hp=o.maxhp*0.21; const h=F.all.find(c=>c.side==='L'&&!c.dead&&!c.yielded); runHooks('afterHit',{F,a:h,t:o,dmg:10,crit:false}); if(o.hp>o.maxhp*0.2){ o.hp=o.maxhp*0.19; runHooks('afterHit',{F,a:h,t:o,dmg:10,crit:false}); } })()`);
  H.pump(5, 33);
  check('Owlad yields at 20% (not dead) and the fight ends in a win', ev('RT.fight.over&&RT.fight.result===true&&RT.fight.bs.owladYielded&&!RT.fight.bs.boss.dead'));
  H.runFight(5000);
  check('Owlad yield recorded in lastOutcome', ev('Bosses.lastOutcome.owladYielded===true&&Bosses.lastOutcome.won===true'));
  ev('S.staff.morshed.lvl=1');
  // --- Owlad guide: White Div sleeps
  party(3, 15, 3);
  ev(`Bosses.start('whitediv', S.roster.slice(), {owladGuide:true})`);
  H.pump(70, 33);
  check('White Div sleeps when Owlad guides', ev(`RT.fight.bs.boss.bst.mode==='sleep'`));
  check('sleeping Div takes x1.5', ev(`(()=>{ const F=RT.fight; const hc={F,a:F.all.find(c=>c.side==='L'),t:F.bs.boss,dmg:10,crit:false,armor:0}; runHooks('modifyHit',hc); return Math.abs(hc.dmg-15)<0.01; })()`));
  endFight();
  // --- thirst: water skins delay the thirst
  party(2, 10, 2);
  ev(`Bosses.start('thirst', S.roster.slice(), {waterSkins:3})`);
  check('3 water skins push thirst to 65 s', ev(`RT.fight.bs.thirstAt-RT.fight.bs.t0`) === 65000);
  endFight();
  // --- azhdaha armour vs weapon tiers
  party(2, 12, 4);
  ev(`Bosses.start('azhdaha', S.roster.slice(), {})`);
  H.pump(70, 33);
  check('azhdaha armour: gilded 2 / iron 4 / bronze 6', ev(`(()=>{ const F=RT.fight, t=F.bs.boss, a=F.all.find(c=>c.side==='L'); const r=[]; for(const w of [4,3,2]){ a.wTier=w; const hc={F,a,t,dmg:20,crit:false,armor:t.armor}; t.bst.mode='gap'; runHooks('modifyHit',hc); r.push(hc.armor); } return r.join(); })()`) === '2,4,6');
  check('recovery window +25%', ev(`(()=>{ const F=RT.fight, t=F.bs.boss, a=F.all.find(c=>c.side==='L'); t.bst.mode='recover'; t.bst.belly=false; const hc={F,a,t,dmg:20,crit:false,armor:0}; runHooks('modifyHit',hc); t.bst.mode='gap'; return Math.abs(hc.dmg-25)<0.01; })()`));
  endFight();
  // --- drawing every boss & state through the real frame loop (quick)
  for (const k of ['lion', 'thirst', 'azhdaha', 'peri', 'owlad', 'arzhang', 'whitediv']) {
    party(k === 'lion' ? 1 : k === 'arzhang' || k === 'whitediv' ? 3 : 2, 12, 3);
    ev(`Bosses.start(${JSON.stringify(k)}, S.roster.slice(), {})`);
    H.runFight(30000);
  }
  check('every boss fought through the frame loop', ev('RT.mode') === 'ludus');
  check('no console errors', H.errors.length === 0, H.errors.slice(0, 3));
  console.log(fails.length ? 'FEATURES: FAIL (' + fails.length + ')' : 'FEATURES: PASS');
  H.w.close(); process.exit(fails.length ? 1 : 0);
})();
