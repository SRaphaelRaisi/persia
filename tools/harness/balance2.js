// Balance autopilot v2: plays full years using every revamp system (economy, progression, campaign, bosses)
// with a sensible, human-like policy, and reports what a competent player's year looks like.
// Usage: node balance2.js <gameDir> [runs=4] [difficulty=pahlevan] [--verbose] [--seed=N]
const { boot } = require('./harness');
const gameDir = process.argv[2] || '.';
const RUNS = +(process.argv[3] || 4);
const DIFF = process.argv[4] || 'pahlevan';
const VERBOSE = process.argv.includes('--verbose');
const SNAPDIR = (process.argv.find((a) => a.startsWith('--snapdir=')) || '').split('=')[1];   // save S when each khan window opens
const TAG = (process.argv.find((a) => a.startsWith('--tag=')) || '--tag=r').split('=')[1];

async function play(runIdx) {
  const H = await boot(gameDir);
  const { w, errors, pump, click, $ } = H;
  const ev = (s) => { try { return w.eval(s); } catch (e) { errors.push('eval(' + s.slice(0, 70) + '): ' + e.message); return undefined; } };
  const ending = () => ev('!S || !!S.ending || RT.mode==="ending"');
  w.localStorage.setItem('persia_tutdone', '1');
  pump(3);
  click($(`[data-a="new"][data-v="${DIFF}"]`) || $('[data-a="new"]'));
  pump(10);
  // record every fight
  ev(`window.__fl=[]; HOOKS.fightEnd.push((F,won)=>{ window.__fl.push({k:F.cfg.kind, khan:F.cfg.khan||'', won:!!won, t:Math.round(F.t/1000), d:S.day,
      blood:F.cfg.type==='blood', dead:F.all.filter(c=>c.side==='L'&&c.dead).length}); });`);

  // resolve UI with policy-aware choices
  function settle(max = 14) {
    for (let i = 0; i < max; i++) {
      if (ending()) return;
      if (ev('RT.mode') === 'arena') { H.runFight(); continue; }
      const sum = ev('(Alerts.summons&&Alerts.summons().length)?Alerts.summons()[0].id:null');
      if (sum != null && !H.modalOpen()) { ev(`Alerts.answer(${JSON.stringify(sum)})`); pump(2); continue; }
      const coach = $('#coachbubble.on [data-a="coachskip"], #coachbubble.on [data-a="coachgot"]');
      if (coach) { click(coach); continue; }
      if (!H.modalOpen()) { pump(2); if (!H.modalOpen() && !ev('(Alerts.summons&&Alerts.summons().length)||0')) return; continue; }
      const later = $('#modal [data-a="camplater"]'); if (later) { click(later); pump(1); continue; }   // khans are attempted by the policy
      const perk = $('#modal [data-a="progperk"]'); if (perk) { click(perk); pump(1); continue; }
      const ok = $('#modal [data-a="proglvlok"]'); if (ok) { click(ok); pump(1); continue; }
      const pay = $('#modal [data-a="paytax"]:not([disabled])'); if (pay) { click(pay); pump(1); continue; }
      H.resolveUI(3); pump(1);
    }
  }
  settle();

  const st = { pits: 0, exh: 0, khanTries: {}, khanWins: {}, builds: 0, teach: 0, hires: 0, recruits: 0, upgrades: 0, loans: 0, gifts: 0 };
  const snaps = [];
  let guard = 0;
  while (guard++ < 400 && !ending()) {
    const day = ev('S.day');
    // ---- the khan party is kept fresh from 3 days before a window until the attempt ----
    ev(`window.__keep=(()=>{ const s=Campaign.state&&Campaign.state(); if(!s||!s.khans) return []; const k=s.khans.find(x=>!x.won&&x.status!=='missed'&&S.day>=x.start-3&&S.day<=x.end); if(!k) return [];
        return S.roster.filter(f=>!f.dead&&f.wound<=0).sort((a,b)=>fpow(b)-fpow(a)).slice(0,k.party.max).map(f=>f.id); })()`);
    // ---- the house ----
    ev(`S.roster.filter(f=>!f.dead).forEach((f,i)=>{ const hurt=f.wound>0||f.hp<maxHp(f)*0.6||window.__keep.includes(f.id); f.training=hurt?'rest':['zur','tab','charkh','fan'].sort((a,b)=>(f.caps[b]-f.stats[b])-(f.caps[a]-f.stats[a]))[0]; })`);
    const reserve = ev(`(()=>{ try{ const t=Econ.taxProjection(); const bill=t.bill||B.taxBase; return (t.last?0:(t.daysLeft<=8?bill:bill*0.5)) + ((S.econ&&S.econ.arrears)||0); }catch(e){ return 80; } })()`) || 80;
    ev(`(()=>{ const n=S.roster.filter(f=>!f.dead).length; for(const r of ['food','water']){ if(S[r]<Math.max(6,n*5) && S.darics>Econ.cost(r,10)+10) Econ.buy(r,10); } })()`);
    for (const k of ['hakim', 'ashpaz', 'kaveh']) {
      if (ev(`!S.staff.${k}.hired && S.darics > B.hireCost.${k} + ${reserve} + 60`)) { if (ev(`(Econ.hire('${k}'), S.staff.${k}.hired)`)) st.hires++; }
    }
    if (ev(`S.staff.morshed.lvl<3 && S.darics > (B.upCost[S.staff.morshed.lvl+1]||999) + ${reserve} + 60`)) ev(`Econ.raiseStaff('morshed')`);
    if (ev(`S.day>30 && S.staff.hakim.hired && S.staff.hakim.lvl<3 && S.darics > (B.upCost[S.staff.hakim.lvl+1]||999) + ${reserve} + 120`)) ev(`Econ.raiseStaff('hakim')`);
    // recruit up to 5 (or the cap) men
    const want = ev('Math.min(5, B.rosterCap)');
    if (ev('S.roster.filter(f=>!f.dead).length') < want) {
      const idx = ev(`S.candidates.findIndex(c=>c.kind!=="captive" && (c.volunteer || S.darics > c.price + ${reserve} + 40))`);
      if (idx >= 0) { ev(`(()=>{ const c=S.candidates[${idx}]; if(c.price) Econ.spend('recruits', c.price, c.f.name); S.roster.push(c.f); S.candidates.splice(${idx},1); assignPosts(); })()`); st.recruits++; }
    }
    // buildings and teachings
    if (ev('!S.buildQ')) {
      const b = ev(`(()=>{ for(const id of ['gowd','hammam','abanbar','khabgah','sardam','matbakh']){ const t=Prog.buildTier(id)+1; if(t>3) continue;
          const c=B.prog.build.cost[t-1]; if(S.darics > c + ${reserve} + 60 && Prog.startBuild(id)) return id; } return null; })()`);
      if (b) st.builds++;
    }
    if (ev('S.teach && !S.teach.cur')) {
      const t = ev(`(()=>{ for(const t of Prog.TEACH){ if(Prog.taught(t.id) || (t.req && !Prog.taught(t.req))) continue; if(S.darics > t.cost + ${reserve} + 40 && Prog.startResearch(t.id)) return t.id; } return null; })()`);
      if (t) st.teach++;
    }
    // gear for the best men
    if (ev(`S.darics > ${reserve} + 60`)) {
      const up = ev(`(()=>{ const f=S.roster.filter(x=>!x.dead).sort((a,b)=>fpow(b)-fpow(a))[${day % 2}]; if(!f) return 0;
        const order=['weapon','chest','helmet','shield','shoulderR','shoulderL','shinR','shinL'].filter(p=>p!=='shield'||B.classes[f.cls].shield);
        const p=order.sort((a,b)=>f.gear[a]-f.gear[b])[0]; const before=f.gear[p]; upgradePiece(f,p); return f.gear[p]>before?1:0; })()`);
      if (up) st.upgrades++;
    }
    // ---- a khan, if one is open and the party is ready (or the window is closing) ----
    if (SNAPDIR) { const open = ev(`(()=>{ const s=Campaign.state&&Campaign.state(); if(!s||!s.khans) return null; const k=s.khans.find(x=>x.start===S.day); return k?k.key:null; })()`);
      if (open) require('fs').writeFileSync(require('path').join(SNAPDIR, TAG + runIdx + '-' + open + '.json'), ev('JSON.stringify(S)')); }
    const kh = ev(`(()=>{ const s=Campaign.state&&Campaign.state(); if(!s||!s.khans) return null; const k=s.khans.find(x=>x.canAttempt); if(!k) return null;
        const fitters=S.roster.filter(fit).sort((a,b)=>fpow(b)-fpow(a)); const party=fitters.slice(0,k.party.max);
        if(party.length<k.party.min) return null; const pow=party.reduce((a,f)=>a+fpow(f),0);
        const rested=party.every(f=>f.hp>=maxHp(f)*0.9); if((pow < k.rec*0.9 || !rested) && k.daysLeft>1) return null; return {key:k.key, ids:party.map(f=>f.id)}; })()`);
    if (kh) {
      settle();
      const ok = ev(`Campaign.attempt(${JSON.stringify(kh.key)}, ${JSON.stringify(kh.ids)}.map(id=>S.roster.find(f=>f.id===id)), 3, false)`);
      if (ok) { st.khanTries[kh.key] = (st.khanTries[kh.key] || 0) + 1; H.runFight(); settle();
        if (ev(`!!(S.campaign && S.campaign.khans[${JSON.stringify(kh.key)}].won)`)) st.khanWins[kh.key] = day; }
    }
    if (ending()) break;
    // ---- a pit bout with the fittest man, an exhibition for two others ----
    if (ev('S.pitDay!==S.day && S.roster.some(f=>fit(f)&&!window.__keep.includes(f.id))')) {
      ev("openGatePanel('pit')");
      const p = [...w.document.querySelectorAll('[data-a="pitpick"]')].find(b=>!ev('window.__keep').includes(b.dataset.fid) && ev(`(()=>{ const f=S.roster.find(x=>x.id===${JSON.stringify(b.dataset.fid)}); return !!f && f.hp>=maxHp(f)*0.8; })()`));
      if (p) { click(p); settle(2); const go = $('[data-a="pitgo"]'); if (go) { click(go); st.pits++; H.runFight(); settle(); } }
      ev('RT.panel && closePanel()');
    }
    if (day % 2 === 0 && ev('S.roster.filter(f=>fit(f)&&f.hp>=maxHp(f)*0.85).length>=2 && (!S.econ || S.econ.exhDay!==S.day)')) {
      ev("openGatePanel('pit')");
      const keep = ev('window.__keep') || []; const picks = [...w.document.querySelectorAll('[data-a="exhpick"]')].filter(b=>!keep.includes(b.dataset.fid) && ev(`(()=>{ const f=S.roster.find(x=>x.id===${JSON.stringify(b.dataset.fid)}); return !!f && f.hp>=maxHp(f)*0.85; })()`)).slice(-2);
      if (picks.length) { for (const b of picks) { click(b); pump(1); const again = [...w.document.querySelectorAll('[data-a="exhpick"]')]; void again; }
        const go = $('[data-a="exhgo"]:not([disabled])'); if (go) { click(go); st.exh++; H.runFight(); settle(); } }
      ev('RT.panel && closePanel()');
    }
    if (ending()) break;
    ev('endOfDay()');
    pump(2);
    settle();
    if (day % 8 === 0 && !ending()) snaps.push(ev(`[S.day, Math.round(S.darics), Math.round(S.farr), S.roster.filter(f=>!f.dead).length,
        Math.max(0,...S.roster.filter(f=>!f.dead).map(f=>f.level||1)), (Campaign.cleared&&Campaign.cleared())||0]`));
  }
  const fl = ev('window.__fl') || [];
  const byKind = {};
  for (const f of fl) { const k = f.k + (f.k === 'khan' ? ':' + f.khan : ''); byKind[k] = byKind[k] || { n: 0, won: 0, secs: [] }; byKind[k].n++; if (f.won) byKind[k].won++; byKind[k].secs.push(f.t); }
  for (const k in byKind) { const s = byKind[k].secs.sort((a, b) => a - b); byKind[k].medSec = s[Math.floor(s.length / 2)]; delete byKind[k].secs; }
  const out = {
    run: runIdx,
    ending: ev('S && S.ending ? S.ending.key : "none"'), lamps: ev('S && S.ending && S.ending.lamps'),
    finalDay: ev('S ? S.day : null'), farr: ev('S ? Math.round(S.farr) : null'), darics: ev('S ? Math.round(S.darics) : null'),
    khansCleared: Object.keys(st.khanWins).length, khanWins: st.khanWins, khanTries: st.khanTries,
    deaths: ev('S ? S.roster.filter(f=>f.dead).length : null'),
    topLevel: ev('S ? Math.max(0,...S.roster.filter(f=>!f.dead).map(f=>f.level||1)) : null'),
    benchLevels: ev('S ? S.roster.filter(f=>!f.dead).map(f=>f.level||1).sort((a,b)=>b-a).slice(1) : null'),
    topStats: ev('(()=>{ const f=S&&S.roster.filter(x=>!x.dead).sort((a,b)=>fpow(b)-fpow(a))[0]; return f?[f.name, Math.round(f.stats.zur),Math.round(f.stats.tab),Math.round(f.stats.charkh),Math.round(f.stats.fan), Object.values(f.gear).join("")]:null; })()'),
    builds: ev('S && S.build ? JSON.stringify(S.build) : null'), teachings: ev('S && S.teach ? S.teach.done.length : null'),
    houseRank: ev('Econ.houseRank().name'),
    fights: byKind, ...st,
    curve: snaps, // [day, darics, farr, roster, topLevel, khans]
    errors: errors.slice(0, 5), errorCount: errors.length,
  };
  w.close();
  return out;
}

(async () => {
  const all = [];
  for (let i = 0; i < RUNS; i++) { const r = await play(i); all.push(r); if (VERBOSE) console.log(JSON.stringify(r)); }
  const endings = {}; all.forEach((r) => { const k = r.ending + (r.lamps ? ':' + r.lamps : ''); endings[k] = (endings[k] || 0) + 1; });
  const avg = (f) => Math.round(all.reduce((a, r) => a + (+f(r) || 0), 0) / all.length * 10) / 10;
  const kinds = {};
  for (const r of all) for (const k in r.fights) { kinds[k] = kinds[k] || { n: 0, won: 0 }; kinds[k].n += r.fights[k].n; kinds[k].won += r.fights[k].won; }
  for (const k in kinds) kinds[k].winPct = Math.round(kinds[k].won / kinds[k].n * 100);
  console.log(JSON.stringify({
    difficulty: DIFF, runs: RUNS, endings,
    avgKhans: avg((r) => r.khansCleared), avgFarr: avg((r) => r.farr), avgDarics: avg((r) => r.darics), avgDeaths: avg((r) => r.deaths),
    avgTopLevel: avg((r) => r.topLevel), avgBenchLevel: avg((r) => r.benchLevels && r.benchLevels.length ? r.benchLevels.reduce((a, b) => a + b, 0) / r.benchLevels.length : 0),
    avgBuilds: avg((r) => r.builds && Object.values(JSON.parse(r.builds)).reduce((a, b) => a + (+(b && b.tier != null ? b.tier : b) || 0), 0)), avgTeach: avg((r) => r.teachings),
    fightKinds: kinds, errorRuns: all.filter((r) => r.errorCount).length,
    perRun: all.map((r) => ({ e: r.ending, l: r.lamps, farr: r.farr, d: r.darics, khans: r.khanWins, tries: r.khanTries, top: r.topLevel, stats: r.topStats, rank: r.houseRank })),
    sampleCurve: all[0].curve, sampleErrors: all.flatMap((r) => r.errors).slice(0, 5),
  }, null, 1));
})();
