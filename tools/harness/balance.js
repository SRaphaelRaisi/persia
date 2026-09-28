// Balance autopilot: plays N full years with a reasonable policy and reports economy/progression stats.
// Usage: node balance.js <gameDir> [runs=8] [difficulty=pahlevan] [--verbose]
// The policy only uses public game functions/actions so it keeps working as the game evolves;
// every policy step is wrapped so a missing function degrades gracefully instead of crashing.
const { boot } = require('./harness');
const gameDir = process.argv[2] || '.';
const RUNS = +(process.argv[3] || 8);
const DIFF = process.argv[4] || 'pahlevan';
const VERBOSE = process.argv.includes('--verbose');

async function play(runIdx) {
  const H = await boot(gameDir);
  const { w, errors, pump, click, $, resolveUI, runFight } = H;
  const ev = (s) => { try { return w.eval(s); } catch (e) { errors.push('eval(' + s.slice(0, 60) + '): ' + e.message); return undefined; } };
  const safeResolve = (n) => (ev('RT.mode') === 'ending' ? true : resolveUI(n));
  w.localStorage.setItem('persia_tutdone', '1');
  pump(3);
  click($(`[data-a="new"][data-v="${DIFF}"]`) || $('[data-a="new"]'));
  pump(10); safeResolve(10);
  const snaps = [];
  const stat = { fights: 0, pits: 0, wins0: 0, deaths: 0, recruits: 0, upgrades: 0, hires: [], taxPaid: 0, taxDefault: 0 };
  let guard = 0;
  while (guard++ < 500 && ev('S && !S.ending')) {
    const day = ev('S.day');
    const deadBefore = ev('S.roster.filter(f=>f.dead).length') || 0;
    const pitDeadBefore = deadBefore;
    // --- policy ---
    ev(`S.roster.filter(f=>!f.dead).forEach((f,i)=>{ const hurt=f.wound>0||f.hp<maxHp(f)*0.6; f.training = hurt?'rest':['zur','tab','charkh','fan'][ (i+S.day)%4 ]; })`);
    const n = ev('S.roster.filter(f=>!f.dead).length') || 0;
    for (const [res, price] of [['food', 'B.foodPrice'], ['water', 'B.waterPrice']]) {
      if (ev(`S.${res} < ${Math.max(4, n * 4)} && S.darics > ${price}*10 + 20`)) ev(`S.darics-=${price}*10; S.${res}+=10;`);
    }
    for (const k of ['hakim', 'ashpaz', 'kaveh']) {
      const cost = ev(`B.hireCost.${k}`);
      if (cost != null && ev(`!S.staff.${k}.hired && S.darics > ${cost} + 90`)) { ev(`S.darics-=B.hireCost.${k}; S.staff.${k}.hired=true;`); stat.hires.push(k + '@d' + day); }
    }
    if (n < 4 && ev('S.candidates && S.candidates.length')) {
      const idx = ev('S.candidates.findIndex(c=>c.kind!=="captive" && S.darics > c.price + 70)');
      if (idx >= 0) { ev(`(()=>{const c=S.candidates[${idx}]; S.darics-=c.price; S.roster.push(c.f); S.candidates.splice(${idx},1); assignPosts();})()`); stat.recruits++; }
    }
    if (ev('S.darics > 160')) {
      const up = ev(`(()=>{ const f=S.roster.filter(x=>!x.dead).sort((a,b)=>fpow(b)-fpow(a))[0]; if(!f) return 0;
        const order=['weapon','chest','helmet','shield','shoulderR','shoulderL','shinR','shinL'].filter(p=>p!=='shield'||B.classes[f.cls].shield);
        const p=order.sort((a,b)=>f.gear[a]-f.gear[b])[0]; const before=f.gear[p]; upgradePiece(f,p); return f.gear[p]>before?1:0; })()`);
      if (up) stat.upgrades++;
    }
    // free pit fight daily if someone is fit
    if (ev('S.pitDay!==S.day && S.roster.some(fit)')) {
      ev("openGatePanel('pit')");
      const p = $('[data-a="pitpick"]');
      if (p) { click(p); const go = $('[data-a="pitgo"]'); if (go) { click(go); stat.pits++; stat.fights++; runFight(); } }
      ev('RT.panel && closePanel()');
    }
    if (ev('!S || S.ending')) break;
    stat.pitDeaths = (stat.pitDeaths||0) + Math.max(0,(ev('S.roster.filter(f=>f.dead).length')||0) - pitDeadBefore);
    ev('endOfDay()');
    pump(2);
    for (let k = 0; k < 8; k++) {
      if (ev('!S || !!S.ending')) break;
      if (ev('RT.mode') === 'arena') { stat.fights++; runFight(); continue; }
      if (H.modalOpen()) {
        const txt = $('#modal').textContent;
        if (/Satrap's tax/.test(txt)) { if ($('[data-a="paytax"]')) stat.taxPaid++; else stat.taxDefault++; }
        safeResolve(6); continue;
      }
      if ($('#coachbubble.on')) { safeResolve(3); continue; }
      break;
    }
    if (ev('S') ) stat.deaths += Math.max(0, (ev('S.roster.filter(f=>f.dead).length') || 0) - deadBefore);
    if (day % 8 === 0 && ev('S')) snaps.push(ev(`JSON.stringify([S.day, Math.round(S.darics), Math.round(S.food), Math.round(S.water), Math.round(S.farr), S.roster.filter(f=>!f.dead).length])`));
  }
  const out = {
    run: runIdx,
    ending: ev('S && S.ending ? S.ending.key : "none"'),
    reason: ev('S && S.ending ? (S.ending.note||"").slice(0,50) : ""'),
    finalDay: ev('S ? S.day : null'),
    farr: ev('S ? Math.round(S.farr) : null'),
    record: ev('S ? S.stats.wins+"W/"+S.stats.losses+"L" : null'),
    ...stat,
    snaps: snaps.map((s) => JSON.parse(s)),
    errors: errors.slice(0, 6), errorCount: errors.length,
  };
  w.close();
  return out;
}

(async () => {
  const all = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await play(i);
    all.push(r);
    if (VERBOSE) console.log(JSON.stringify(r));
  }
  const endings = {};
  all.forEach((r) => { endings[r.ending] = (endings[r.ending] || 0) + 1; });
  const avg = (k) => Math.round(all.reduce((a, r) => a + (+r[k] || 0), 0) / all.length * 10) / 10;
  console.log(JSON.stringify({
    difficulty: DIFF, runs: RUNS, endings,
    avgFarr: avg('farr'), avgFights: avg('fights'), avgPits: avg('pits'), avgDeaths: avg('deaths'), avgPitDeaths: avg('pitDeaths'), fallenReasons: all.map(r=>r.reason),
    avgRecruits: avg('recruits'), avgUpgrades: avg('upgrades'), avgTaxDefault: avg('taxDefault'),
    errorRuns: all.filter((r) => r.errorCount).length,
    sampleCurve: all[0].snaps, // [day, darics, food, water, farr, roster]
    sampleErrors: all.flatMap((r) => r.errors).slice(0, 5),
  }, null, 1));
})();
