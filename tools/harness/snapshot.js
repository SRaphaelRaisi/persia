// Render PNG snapshots of PERSIA's canvases so you can LOOK at the art.
// Usage: node snapshot.js <gameDir> <outDir> [--boss=<key>]
// Writes: title.png, ludus.png, ludus-winter.png, ludus-night.png, doll.png, portrait.png,
//         arena-start.png, arena-mid.png, (arena-boss.png if a boss key is given and the game supports it)
// Each canvas is saved at its backing-store resolution, plus a *-x2.png nearest-neighbour upscale
// when the canvas is small, so you can inspect pixels. Then open them with the Read tool.
const fs = require('fs');
const path = require('path');
const { boot } = require('./harness');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const gameDir = process.argv[2] || '.';
const outDir = process.argv[3] || './snaps';
const bossArg = (process.argv.find((a) => a.startsWith('--boss=')) || '').split('=')[1];
fs.mkdirSync(outDir, { recursive: true });

async function savePng(canvasEl, name) {
  if (!canvasEl || !canvasEl.__png) return null;
  const buf = canvasEl.__png();
  if (!buf) return null;
  const p = path.join(outDir, name + '.png');
  fs.writeFileSync(p, buf);
  const w = canvasEl.width, h = canvasEl.height;
  if (w <= 640) { // also a 2x nearest-neighbour upscale for inspection
    const img = await loadImage(buf);
    const c = createCanvas(w * 2, h * 2); const g = c.getContext('2d');
    g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, w * 2, h * 2);
    fs.writeFileSync(path.join(outDir, name + '-x2.png'), c.toBuffer('image/png'));
  }
  return `${name}.png (${w}x${h})`;
}

(async () => {
  const H = await boot(gameDir, { realCanvas: true });
  const { w, errors, pump, $ } = H;
  const ev = (s) => w.eval(s);
  const out = [];
  pump(30, 16);
  out.push(await savePng($('#cv'), 'title'));
  w.localStorage.setItem('persia_tutdone', '1');
  H.click($('[data-a="new"][data-v="pahlevan"]') || $('[data-a="new"]'));
  pump(10, 16); H.resolveUI(10);
  // give the house some variety so gear tiers are visible
  ev(`(()=>{ const r=S.roster; if(r[0]) r[0].gear={helmet:3,shoulderR:2,shoulderL:2,chest:3,shinR:2,shinL:2,weapon:3,shield:2};
      if(r[1]) { r[1].gear={helmet:1,shoulderR:1,shoulderL:0,chest:1,shinR:1,shinL:0,weapon:1,shield:1}; r[1].training='zur'; }
      for(let i=0;i<3;i++){ const f=newFighter({base:6, cls:['dotigh','kamandgir','pahlevan'][i]}); f.training=['charkh','tab','rest'][i]; if(i===2){ f.gear.helmet=4; f.gear.chest=4; f.gear.weapon=4; } S.roster.push(f); }
      assignPosts(); RT.sprites=[]; S.speed=0; S.t=B.DAY_MS*0.45; })()`);
  pump(90, 16);
  out.push(await savePng($('#cv'), 'ludus'));
  ev('S.day=80; S.t=B.DAY_MS*0.5;'); pump(40, 16);
  out.push(await savePng($('#cv'), 'ludus-winter'));
  ev('S.day=20; S.t=B.DAY_MS*0.96;'); pump(20, 16);
  out.push(await savePng($('#cv'), 'ludus-night'));
  ev('S.t=B.DAY_MS*0.45;');
  // fighter sheet: paper doll + portrait
  ev('openFighterPanel(S.roster[0].id)'); pump(3);
  out.push(await savePng($('#doll'), 'doll'));
  const port = w.document.querySelector('.chip canvas');
  out.push(await savePng(port, 'portrait'));
  ev('closePanel()');
  // arena
  ev(`(()=>{ const o=genOppFighter(3,'Kohzad of the Black Lion','#3A2B22'); beginFight({kind:'games',type:'honor',purse:60,bet:0,mine:[S.roster[0]],opps:[o],houseName:'Black Lion Zurkhaneh'}); })()`);
  pump(25, 33);
  out.push(await savePng($('#cv'), 'arena-start'));
  pump(160, 33);
  out.push(await savePng($('#cv'), 'arena-mid'));
  if (bossArg) {
    try {
      ev('RT.fight=null; RT.mode="ludus"; closeModal && closeModal();');
      const ok = ev(`(Campaign && Campaign.startBossFight) ? !!Campaign.startBossFight(${JSON.stringify(bossArg)}) : false`);
      if (ok) { pump(60, 33); out.push(await savePng($('#cv'), 'arena-boss')); }
      else out.push('boss: startBossFight() not defined');
    } catch (e) { out.push('boss snapshot failed: ' + e.message); }
  }
  console.log(JSON.stringify({ files: out.filter(Boolean), outDir, errors: errors.slice(0, 8), errorCount: errors.length }, null, 1));
  w.close();
  process.exit(0);
})();
