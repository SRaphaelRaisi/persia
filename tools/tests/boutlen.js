// Measure fight-clock length of 1v1 bouts between equal-ish fighters at several tiers.
const { boot } = require('../harness/harness');
(async () => {
  const H = await boot(process.argv[2]);
  const { w, pump, click, $ } = H;
  w.localStorage.setItem('persia_tutdone', '1'); pump(3);
  click($('[data-a="new"][data-v="pahlevan"]')); pump(10); H.resolveUI(10);
  const out = [];
  for (const tier of [1, 3, 5, 7]) {
    const lens = [], wins = [];
    for (let k = 0; k < 12; k++) {
      w.eval(`RT.modal&&closeModal(); if(typeof ModalQueue!=='undefined') ModalQueue.clear();`);
      w.eval(`(()=>{ const a=genOppFighter(${tier},'A','#2A6A8A'); a.hp=maxHp(a); const b=genOppFighter(${tier},'B','#8A2A2A');
        beginFight({kind:'test', type:'honor', purse:0, bet:0, mine:[a], opps:[b], houseName:'TEST'}); })()`);
      let f = 0;
      while (w.eval('RT.fight && !RT.fight.over') && f < 20000) { pump(1, 33); f++; if (H.modalOpen()) { const am = $('[data-a="aman"]'); if (am) click(am); else H.resolveUI(2); } }
      lens.push(Math.round(w.eval('RT.fight ? RT.fight.t : 0') / 1000)); wins.push(w.eval('RT.fight && RT.fight.result') ? 1 : 0);
      w.eval('RT.fight=null; RT.mode="ludus";'); if (H.modalOpen()) H.resolveUI(3);
    }
    lens.sort((a, b) => a - b);
    out.push({ tier, medianSec: lens[6], min: lens[0], max: lens[11], leftWins: wins.reduce((a, b) => a + b, 0) });
  }
  console.log(JSON.stringify(out), 'errors', H.errors.slice(0, 3));
  process.exit(0);
})();
