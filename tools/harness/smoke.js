// Full-year smoke test for PERSIA. Usage: node smoke.js <gameDir> [runs=1] [difficulty=pahlevan]
// Exercises: boot, title, new game, tutorial skip, fighter panel, gear upgrade, every gate tab,
// settings, a full 96-day year with games/pit fights/events/tax/finale, save/load, rendering frames.
// Exits 1 on any JS error or broken invariant. Prints a compact report.
const { boot } = require('./harness');
const gameDir = process.argv[2] || '.';
const RUNS = +(process.argv[3] || 1);
const DIFF = process.argv[4] || 'pahlevan';

function finiteDeep(obj, pathStr, bad, depth = 0) {
  if (depth > 6 || obj == null) return;
  if (typeof obj === 'number') { if (!Number.isFinite(obj)) bad.push(pathStr + '=' + obj); return; }
  if (typeof obj !== 'object') return;
  for (const k of Object.keys(obj)) finiteDeep(obj[k], pathStr + '.' + k, bad, depth + 1);
}

async function oneRun(runIdx) {
  const H = await boot(gameDir);
  const { w, errors, pump, click, $, resolveUI, runFight } = H;
  const ev = (s) => w.eval(s);
  // mode 'ending' must not be clicked through by resolveUI
  const origResolve = resolveUI;
  const safeResolve = (n) => (ev('RT.mode') === 'ending' ? true : origResolve(n));
  const report = { run: runIdx, days: 0, fights: 0, pits: 0, events: 0, ending: null, invariantFails: [], notes: [] };
  const note = (s) => report.notes.push(s);

  pump(5);
  if (!$('#titlemenu') || !$('#titlemenu').children.length) note('title menu empty');
  w.localStorage.removeItem('persia_tutdone');
  const newBtn = $(`[data-a="new"][data-v="${DIFF}"]`) || $('[data-a="new"]');
  if (!click(newBtn)) { note('no New button'); }
  pump(40, 16);                // tutorial auto-starts after 500ms
  safeResolve(20);             // skip coach tour
  if (ev('RT.mode') !== 'ludus') note('not in ludus after start: ' + ev('RT.mode'));
  pump(120, 16);               // render ludus frames

  // fighter panel + training + gear
  try {
    const fid = ev('S.roster[0] && S.roster[0].id');
    ev(`openFighterPanel(${JSON.stringify(fid)})`);
    const tb = $('[data-a="train"]'); if (tb) click(tb); else note('no train button');
    ev(`upgradePiece(S.roster.find(f=>f.id===${JSON.stringify(fid)}),'helmet')`);
    ev('closePanel()');
  } catch (e) { errors.push('panel: ' + e.message); }
  // every gate tab
  for (const t of ['serai', 'market', 'bless', 'pit', 'ledger']) {
    try { ev(`openGatePanel(${JSON.stringify(t)})`); } catch (e) { errors.push('gate ' + t + ': ' + e.message); }
  }
  try { ev('closePanel()'); ev('typeof openSettingsPanel==="function" && openSettingsPanel()'); ev('closePanel()'); } catch (e) { errors.push('settings: ' + e.message); }

  // simulate the year
  let guard = 0;
  while (guard++ < 400) {
    if (ev('!S || !!S.ending')) break;
    const day = ev('S.day');
    // occasionally take a pit fight
    if (day % 3 === 1 && ev('S.pitDay!==S.day && S.roster.some(fit)')) {
      try {
        ev("openGatePanel('pit')");
        const p = $('[data-a="pitpick"]');
        if (p) { click(p); const go = $('[data-a="pitgo"]'); if (go) { click(go); report.pits++; report.fights++; runFight(); } }
        ev('RT.panel && closePanel()');
      } catch (e) { errors.push('pit: ' + e.message); }
    }
    if (ev('!S || !!S.ending')) break;
    // advance one day
    const hadModal = H.modalOpen();
    try { ev('endOfDay()'); } catch (e) { errors.push('endOfDay d' + day + ': ' + (e.stack || e.message)); break; }
    report.days++; if (process.env.VERBOSE) console.error("day", ev("S.day"), "mode", ev("RT.mode"), "modal", H.modalOpen(), "darics", Math.round(ev("S.darics")));
    pump(3, 16);
    // resolve whatever the day produced (events, tax, games, finale)
    for (let k = 0; k < 6; k++) {
      if (ev('!S || !!S.ending')) break;
      if (ev("RT.mode") === 'arena') { report.fights++; runFight(); continue; }
      if (H.modalOpen()) { if (/matter at the gate/i.test($('#modal').textContent)) report.events++; safeResolve(6); continue; }
      if ($('#coachbubble.on')) { safeResolve(3); continue; }
      break;
    }
    // invariants
    if (ev('S') && !ev('S.ending')) {
      const bad = [];
      finiteDeep(JSON.parse(ev('JSON.stringify({darics:S.darics,food:S.food,water:S.water,farr:S.farr,day:S.day})')), 'S', bad);
      const roster = JSON.parse(ev('JSON.stringify(S.roster.map(f=>({hp:f.hp,stats:f.stats,gear:f.gear})))'));
      finiteDeep(roster, 'roster', bad);
      if (bad.length) report.invariantFails.push('d' + ev('S.day') + ': ' + bad.slice(0, 4).join(', '));
      if (ev('S.day') < day) report.invariantFails.push('day went backwards');
    }
  }
  report.ending = ev('S && S.ending ? S.ending.key : null');
  report.finalDay = ev('S ? S.day : null');
  // save / load round trip (fresh game so it is not an ended save)
  try {
    if (ev('RT.mode') === 'ending') { ev('closeModal()'); }
    ev("newGame('House of Test','pahlevan')");
    ev('save()');
    const d0 = ev('S.day');
    ev('S=null');
    const ok = ev('load()');
    if (!ok || ev('S.day') !== d0) report.invariantFails.push('save/load round trip failed');
  } catch (e) { errors.push('saveload: ' + e.message); }
  report.errors = errors.slice(0, 12);
  report.errorCount = errors.length;
  w.close();
  return report;
}

(async () => {
  let failed = false;
  for (let i = 0; i < RUNS; i++) {
    const r = await oneRun(i);
    console.log(JSON.stringify(r, null, 1));
    if (r.errorCount || r.invariantFails.length || !r.ending) failed = true;
  }
  console.log(failed ? 'SMOKE: FAIL' : 'SMOKE: PASS');
  process.exit(failed ? 1 : 0);
})();
