// Fight a khan N times from saved game states (from balance2 --snapdir): rested vs as-is, best party.
// Usage: node khanlab2.js <gameDir> <stateDir> [N=10] [key filter]
const fs = require('fs'), path = require('path');
const { boot } = require('../harness/harness');
const dir = process.argv[2], sdir = process.argv[3], N = +(process.argv[4] || 10), only = process.argv[5] && !process.argv[5].startsWith('--') ? process.argv[5] : '';
const TUNE = process.env.KHAN_TUNE || '';            // JSON merged into B.bosses.tune
const MODES = process.argv.includes('--rested') ? ['rested'] : ['asis', 'rested'];
(async () => {
  const H = await boot(dir);
  const { w, pump, click, $ } = H;
  const ev = (s) => w.eval(s);
  w.localStorage.setItem('persia_tutdone', '1'); pump(3);
  click($('[data-a="new"][data-v="pahlevan"]')); pump(10); H.resolveUI(10);
  if (TUNE) ev('Object.assign(B.bosses.tune, ' + TUNE + ')');
  const files = fs.readdirSync(sdir).filter((f) => f.endsWith('.json') && (!only || f.includes('-' + only + '.')));
  const agg = {};
  for (const file of files) {
    const key = file.replace(/\.json$/, '').split('-').pop();
    const snap = fs.readFileSync(path.join(sdir, file), 'utf8');
    const pmax = ev(`Campaign.defs[${JSON.stringify(key)}].party[1]`);
    ev(`S=JSON.parse(${JSON.stringify(snap)}); if(typeof Prog.ensure==='function') S.roster.forEach(f=>Prog.ensure(f));`);
    const party = ev(`JSON.stringify(S.roster.filter(f=>!f.dead&&f.wound<=0).sort((a,b)=>fpow(b)-fpow(a)).slice(0,${pmax}).map(f=>({lv:f.level,cls:f.cls[0],hp:Math.round(f.hp/maxHp(f)*100),st:Math.round((f.stats.zur+f.stats.tab+f.stats.charkh+f.stats.fan)/4*10)/10,w:f.gear.weapon,arm:f.gear.chest,pow:Math.round(fpow(f))})))`);
    for (const mode of MODES) {
      let wins = 0; const left = [], secs = [];
      for (let i = 0; i < N; i++) {
        ev(`S=JSON.parse(${JSON.stringify(snap)}); S.rng=(S.rng+${i * 7919 + 13})>>>0; RT.fight=null; RT.mode='ludus'; if(RT.modal) closeModal(); if(typeof ModalQueue!=='undefined') ModalQueue.clear();`);
        if (mode === 'rested') ev('S.roster.forEach(f=>{ if(!f.dead){ f.hp=maxHp(f); f.wound=0; } })');
        const ok = ev(`Bosses.start(${JSON.stringify(key)}, S.roster.filter(f=>!f.dead&&f.wound<=0).sort((a,b)=>fpow(b)-fpow(a)).slice(0,${pmax}), {waterSkins:2, owladGuide:false})`);
        if (!ok) { left.push('X'); continue; }
        let f = 0; while (ev('RT.fight && !RT.fight.over') && f < 40000) { pump(1, 33); f++; if (H.modalOpen()) { const am = $('[data-a="aman"]'); if (am) click(am); else H.resolveUI(1); } }
        const o = JSON.parse(ev('JSON.stringify({won:!!RT.fight.result, t:Math.round(RT.fight.t/1000), boss:Math.round(RT.fight.bs.boss.hp/RT.fight.bs.boss.maxhp*100)})'));
        if (o.won) wins++; left.push(o.boss); secs.push(o.t);
      }
      const a = agg[key + ':' + mode] = agg[key + ':' + mode] || { w: 0, n: 0 }; a.w += wins; a.n += N;
      console.log(file, mode, `${wins}/${N}`, 'left', left.join(','), 'secs~', secs.sort((x, y) => x - y)[secs.length >> 1], 'party', party);
    }
  }
  console.log('SUMMARY', JSON.stringify(Object.fromEntries(Object.entries(agg).map(([k, v]) => [k, Math.round(v.w / v.n * 100) + '%']))));
  console.log('errors', H.errors.slice(0, 4));
  process.exit(0);
})();
