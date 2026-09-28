'use strict';
/* ============================================================
   13-progression — fighter XP / levels / zurkhaneh ranks / perks,
   the Morshed's teachings, and the buildings of the house.
   Owned by the progression workstream. Spec: docs/SYSTEMS.md "Progression".
   Everything plugs in through HOOKS / ACTIONS / GATE_TABS and fills the Prog namespace
   (declared in 00-util.js). Wrapped in an IIFE so no helper name can collide with another module.
   Saved state added:  fighter: xp, level, rankIdx, perks[], perkPend[{lvl,opts}], drill{zur,tab,charkh,fan}, khanXPDay
                       S.build{gowd,hammam,abanbar,matbakh,sardam,khabgah}, S.buildQ{id,tier,left}|null,
                       S.teach{done[], cur{id,left}|null}
   ============================================================ */
(function(){

/* ---------------- tunables ---------------- */
Object.assign(B, { prog: {
  xpLevels: [0, 50, 120, 220, 350, 520, 730, 980, 1270, 1600],   // cumulative XP to REACH level 1..10
  maxLevel: 10,
  // fight XP by kind: [win, loss]; bonuses per kill / per mercy shown; training XP per drilled day
  xp: { pit:[30,15], games:[45,20], exhibition:[20,10], khan:[120,40], finale:[60,25], other:[25,10], kill:10, mercy:5, train:4,
        // pit/games/exhibition XP scales with the foe: x(1 + challenge*(foePow/hisPow - 1)), clamped to
        // [challengeMin, challengeMax] for a win and [challengeMin, 1] for a loss — beating a better man teaches most,
        // stomping weak ones teaches less (keeps a champion from reaching level 10 by midsummer)
        challenge:0.8, challengeMin:0.7, challengeMax:1.5 },
  morshedXP: [1, 1.3, 1.6],            // training-XP multiplier by Morshed level 1..3 (x1 while he teaches)
  capMax: 25,                          // a level-up can lift a hidden cap this high, no higher
  perkLevels: [2, 4, 6, 8, 10],
  perk: { sanggir:.10, nafas:.25, pustegav:.08, separBlock:.15, separKnock:.30, badesaba:.12,
          kamandHold:.25, kamandCd:.20, chashmebaz:.08, tufan:.30, gerehkur:1.5/1.3, javanmardFarr:2,
          ironstomach:.5, farrizadi:1 },
  teach: { forutaniAt:.15, forutaniUnhurt:.5 /* chance a man who knelt escapes his wound */, nafas:.20, gardetigh:.08, charkh:.06, zang:1, ostad:.10 },
  build: { cost:[80, 200, 450], days:[2, 4, 6], rank:[0, 2, 3],      // rank = Econ.houseRank().idx needed per tier
           gowd:.15, hammamHP:6, abanbar:2, matbakh:.15, sardam:1, khabgahCap:[0, 2, 3, 4] },
}});
const P = () => B.prog;

/* ---------------- content ---------------- */
const DRILLS = ['zur','tab','charkh','fan'];
const SNAME = { zur:'Zur', tab:'Tab', charkh:'Charkh', fan:'Fan' };
const ROMAN = ['', '(tier 1)', '(tier 2)', '(tier 3)'];   // building tiers in player text — digits, never Roman numerals
const HOUSE_RANKS = ['Unknown', 'Spoken of in the Bazaar', 'Respected', 'Renowned', 'Legendary'];
const RANKS = [
  { n:'Nowcheh',     g:'the novice',            sash:'white',   col:'#F4F1E6' },
  { n:'Nowkhasteh',  g:'newly risen',           sash:'green',   col:'#4D7C3A' },
  { n:'Pishkesvat',  g:'senior of the circle',  sash:'lapis',   col:'#2B4C8C' },
  { n:'Miandar',     g:'he who leads the gowd', sash:'crimson', col:'#9E1F1F' },
  { n:'Saheb-e Taj', g:'master of the crown',   sash:'gold',    col:'#E3B93C' },
];
const RANK_TEXT = [
  '',
  'The Morshed strikes the zang and the youngest boys cheer. He has risen from the first rank; a green sash is knotted at his waist.',
  'From today he leads the newer men through their drills, and they do not argue. The house ties a lapis sash on its new Pishkesvat.',
  'He takes the centre of the gowd and sets the pace for everyone around him. The crimson sash of the Miandar is his.',
  'The zang rings long and the whole house rises to its feet. Few men in Ray have ever worn this golden sash: Saheb-e Taj.',
];
const LVL_FLAVOR = [
  'The Morshed nods once from the sardam. From him, that is a whole speech.',
  'He lifts the meel a little higher than yesterday, and the whole gowd notices.',
  'Something in his footwork has settled, like a pot finding its place on the fire.',
  'The older men shift along the bench to make room for him, without being asked.',
  'He hums the drum-rhythm in his sleep now. The others have started to complain.',
];
// perks: row I (L2-4, any school), row II (L6-8), row III (L10 capstone). cls = only works for that school.
const PERKS = {
  sanggir:      { n:'Sang-gir',        g:'the stone-catcher', row:1, d:'Takes blows on his guard like a wall takes hail: +10% chance to turn aside a blow that would land.' },
  javanmard:    { n:'Javanmard',       g:'the chivalrous',    row:1, d:'Keeps the old code. Each mercy your house shows in his bouts brings +2 more Farr.' },
  ironstomach:  { n:'Iron Stomach',    g:'lentils and bread', row:1, d:'Grows strong on almost nothing: he eats only half a ration a day.' },
  nafas:        { n:'Nafas-e Amigh',   g:'the deep breath',   row:1, d:'Breathes from the belly like a ney player: +25% stamina recovery in the ring.' },
  pustegav:     { n:'Pust-e Gav',      g:'ox-hide',           row:1, d:'Hide like a plough-ox: +8% health in every bout.' },
  separ:        { n:'Separ-e Rostam',  g:"Rostam's shield",   row:2, cls:'pahlevan',  d:'The separ becomes a wall: +15% chance to guard a blow while he carries it, and he is knocked back 30% less.' },
  badesaba:     { n:'Bad-e Saba',      g:'the morning wind',  row:2, cls:'dotigh',    d:'Both blades move like a breeze through reeds: +12% attack speed.' },
  kamandrostam: { n:'Kamand-e Rostam', g:"Rostam's lasso",    row:2, cls:'kamandgir', d:'His noose holds 25% longer and comes back to his hand 20% sooner.' },
  chashmebaz:   { n:'Chashm-e Baz',    g:'the falcon eye',    row:2, d:'He sees the gap before it opens: +8% critical strikes.' },
  kuh:          { n:'Kuh',             g:'the mountain',      row:3, cls:'pahlevan',  d:'No blow, trick or scream can pry the shamshir from his hand. He cannot be disarmed.' },
  tufan:        { n:'Tufan',           g:'the storm',         row:3, cls:'dotigh',    d:'30% of his double strikes become a triple.' },
  gerehkur:     { n:'Gereh-e Kur',     g:'the blind knot',    row:3, cls:'kamandgir', d:'Foes caught in a rope take +50% from your men while he stands (instead of +30%).' },
  farrizadi:    { n:'Farr-e Izadi',    g:'the god-given glory', row:3, d:'Glory follows him like a shadow follows the sun: +1 Farr for every bout he wins.' },
};
const SCHOOL = { pahlevan:'Pahlevan', dotigh:'Do-Tigh', kamandgir:'Kamandgir' };
// the Morshed's teachings (Domina's Doctore tree). req = must be learned first.
const TEACH = [
  { id:'forutani',       n:'Forutani',        g:'humility',        cost:60,  days:3, req:null,
    d:'In honor bouts your men kneel and yield at 15% health instead of being beaten senseless. Half the wounds. The root of every other teaching.' },
  { id:'t_nafas',        n:'Nafas-e Amigh',   g:'the deep breath', cost:90,  days:4, req:'forutani',
    d:'The whole house learns to breathe with the drum: +20% stamina recovery for all your men.' },
  { id:'gardetigh',      n:'Gard-e Tigh',     g:'the blade guard', cost:120, days:4, req:'forutani',
    d:'Hours of slow parries: +8% chance for every man to guard a blow that would land.' },
  { id:'charkh',         n:'Charkh-e Tond',   g:'the swift turn',  cost:120, days:4, req:'gardetigh',
    d:'The whirling of the charkh, turned into footwork: +6% dodge for all your men.' },
  { id:'zang',           n:'Zang-e Piruzi',   g:'the victory bell', cost:150, days:5, req:'forutani',
    d:'A bell for every win, rung so the whole street hears: +1 Farr for each victory at the Games, a Khan or Nowruz.' },
  { id:'hozur',          n:'Hozur',           g:'presence',        cost:200, days:6, req:'zang',
    d:'The house carries itself like a temple: a fourth hook for tilism, so four blessings may hang at once.' },
  { id:'ostad_shamshir', n:'Ostad-e Shamshir', g:'master of the blade', cost:150, days:5, req:'forutani', school:'pahlevan',
    d:'The Morshed drills the Pahlevan school himself: +10% damage for every Pahlevan.' },
  { id:'ostad_dotigh',   n:'Ostad-e Do-Tigh', g:'master of two blades', cost:150, days:5, req:'forutani', school:'dotigh',
    d:'Two blades, one mind: +10% damage for every Do-Tigh.' },
  { id:'ostad_kamand',   n:'Ostad-e Kamand',  g:'master of the lasso', cost:150, days:5, req:'forutani', school:'kamandgir',
    d:'Rope and spear as one weapon: +10% damage for every Kamandgir.' },
];
const TEACH_BY = {}; TEACH.forEach(t => TEACH_BY[t.id] = t);
const SCHOOL_TEACH = { pahlevan:'ostad_shamshir', dotigh:'ostad_dotigh', kamandgir:'ostad_kamand' };
// buildings — permanent progress that survives any death
const BUILD = [
  { id:'gowd',    n:'Gowd',     g:'the sunken training pit', eff:t => `+${Math.round(P().build.gowd*100*t)}% training gains and training XP` },
  { id:'hammam',  n:'Hammam',   g:'the bathhouse',           eff:t => `+${P().build.hammamHP*t} health a day for every man${t>=2?', and wounds close a day sooner':''}` },
  { id:'abanbar', n:'Ab-anbar', g:'the cistern',             eff:t => `+${P().build.abanbar*t} water a day (twice that in the rains)` },
  { id:'matbakh', n:'Matbakh',  g:'the great kitchen',       eff:t => `${Math.round(P().build.matbakh*100*t)}% less food eaten` },
  { id:'sardam',  n:'Sardam',   g:"the Morshed's platform",  eff:t => `+${P().build.sardam*t} Farr for every win at the Games, a Khan or Nowruz` },
  { id:'khabgah', n:'Khabgah',  g:'the sleeping hall',       eff:t => `beds for ${baseCap()+P().build.khabgahCap[t]} fighters` },
];
const BUILD_BY = {}; BUILD.forEach(b => BUILD_BY[b.id] = b);
const BUILD_DONE_TEXT = {
  gowd:'Fresh clay, new tiles around the rim. The meels sound different in there now: rounder.',
  hammam:'Steam rolls out under the dome. Sore shoulders are forgiven here.',
  abanbar:'The windcatchers turn the dry air cool and the cistern keeps its water sweet.',
  matbakh:'Copper pots on every hook. Nothing is wasted, not even the onion skins.',
  sardam:'The platform is raised and banners hang from it. The drum sounds bigger from up there.',
  khabgah:'New beds, new blankets, and a window that opens onto the courtyard.',
};

/* ---------------- small helpers ---------------- */
const BASE_CAP = B.rosterCap;                                    // captured before any building changes it
const BASE_POSTS = (typeof POSTS !== 'undefined') ? POSTS.length : 8;
const EXTRA_POSTS = [ {x:50, y:252}, {x:370, y:252}, {x:450, y:252}, {x:28, y:214} ];   // used only when the Khabgah adds beds
const FIGHT_RX = /^(pit|games|exhibition|khan|boss|finale|fight|other)/i;
const KHAN_RX = /^(khan|boss)/i;
function baseCap(){ return BASE_CAP; }
function byId(id){ return S && S.roster.find(f => f.id === id) || null; }
function isOurs(f){ return !!(S && f && S.roster.some(x => x === f || x.id === f.id)); }
function levelForXP(xp){ let L = 1; const X = P().xpLevels; while(L < P().maxLevel && xp >= X[L]) L++; return L; }
function rankIdxFor(level){ return clamp(Math.floor(((level|0) - 1) / 2), 0, 4); }
function taught(id){ return !!(S && S.teach && Array.isArray(S.teach.done) && S.teach.done.includes(id)); }
function buildTier(id){ return (S && S.build) ? (S.build[id] | 0) : 0; }
function hasPerk(f, id){ return !!(f && Array.isArray(f.perks) && f.perks.includes(id)); }
function perkOn(f, id){ if(!hasPerk(f, id)) return false; const p = PERKS[id]; return !p || !p.cls || p.cls === f.cls; }
function journal(t){ try{ Alerts.journal(t, 'info'); }catch(e){ if(typeof log === 'function') log(t); } }
function houseRankIdx(){
  let r = null; try{ r = Econ.houseRank(); }catch(e){ r = null; }
  const idx = r && typeof r.idx === 'number' ? r.idx : 0;
  // while the economy module is absent the stub always answers 'Unknown' — fall back to the Farr ladder it will use
  if(S && (!r || (r.name === 'Unknown' && idx === 0))){ const th = [15, 35, 60, 100]; let i = 0; while(i < 4 && S.farr >= th[i]) i++; return i; }
  return idx;
}
function ensureF(f){
  if(!f) return f;
  if(typeof f.xp !== 'number' || !isFinite(f.xp)) f.xp = 0;
  if(!(f.level >= 1)) f.level = levelForXP(f.xp);
  if(!Array.isArray(f.perks)) f.perks = [];
  if(!Array.isArray(f.perkPend)) f.perkPend = [];
  if(!f.drill || typeof f.drill !== 'object') f.drill = { zur:0, tab:0, charkh:0, fan:0 };
  f.rankIdx = rankIdxFor(f.level);
  return f;
}
function xpInfo(f){
  const L = f.level, X = P().xpLevels;
  if(L >= P().maxLevel) return { pct:100, txt:`${Math.floor(f.xp)} xp · the summit`, next:0 };
  const a = X[L-1], b = X[L];
  return { pct:clamp((f.xp - a) / (b - a) * 100, 0, 100), txt:`${Math.floor(f.xp)} / ${b} xp`, next:b - f.xp };
}
// the two stats a level-up raises: his most-drilled (ties -> the higher stat)
function topDrills(f){
  return DRILLS.slice().sort((a, b) => ((f.drill[b]||0) - (f.drill[a]||0)) || (f.stats[b] - f.stats[a]) || (DRILLS.indexOf(a) - DRILLS.indexOf(b))).slice(0, 2);
}

/* ---------------- perks ---------------- */
function perkPool(f, row, excl){ return Object.keys(PERKS).filter(id => PERKS[id].row === row && (!PERKS[id].cls || PERKS[id].cls === f.cls) && !excl.has(id)); }
function perkRow(lvl){ return lvl >= 10 ? 3 : lvl >= 6 ? 2 : 1; }
function rollPerks(f, lvl, keep){
  const owned = new Set(f.perks);
  const out = (keep || []).filter(id => PERKS[id] && !owned.has(id)).slice(0, 2);
  // what another waiting level already offers is avoided while this row has other perks to give — but never
  // at the price of dropping to a lower row: row II holds only two perks per school, so an L6 and an L8 choice
  // waiting together may offer the same pair (whatever L6 leaves is still there for L8)
  const soft = new Set();
  (f.perkPend || []).forEach(p => { if(p.lvl !== lvl) (p.opts || []).forEach(o => soft.add(o)); });
  const taken = () => new Set([...owned, ...out]);
  const draw = pool => { while(out.length < 2 && pool.length){ const id = pool.splice(Math.floor(R() * pool.length), 1)[0]; out.push(id); } };
  for(let r = perkRow(lvl); out.length < 2 && r >= 1; r--){
    draw(perkPool(f, r, taken()).filter(id => !soft.has(id)));
    draw(perkPool(f, r, taken()));
  }
  if(out.length < 2) draw(Object.keys(PERKS).filter(id => !owned.has(id) && !out.includes(id) && (!PERKS[id].cls || PERKS[id].cls === f.cls)));
  return out;
}
function validOpts(f, pend){
  const row = perkRow(pend.lvl);
  let ok = (pend.opts || []).filter(id => PERKS[id] && !f.perks.includes(id));
  // an option from a lower row goes back in the bag while a perk of this level's own row is still unowned and
  // unoffered (e.g. the L8 choice, once the L6 choice beside it has been made)
  const spare = perkPool(f, row, new Set([...f.perks, ...ok]));
  if(spare.length && ok.some(id => PERKS[id].row < row)){ ok = ok.filter(id => PERKS[id].row >= row); pend.opts = rollPerks(f, pend.lvl, ok); }
  else if(ok.length < 2){ pend.opts = rollPerks(f, pend.lvl, ok); }
  return pend.opts.filter(id => PERKS[id] && !f.perks.includes(id));
}
function choosePerk(f, id, lvl){
  if(!f || !PERKS[id]) return false;
  const i = f.perkPend.findIndex(p => !lvl || p.lvl === lvl);
  if(i < 0) return false;
  const pend = f.perkPend[i];
  if(!validOpts(f, pend).includes(id)) return false;
  f.perkPend.splice(i, 1);
  f.perks.push(id);
  journal(`${f.name} takes the road of ${PERKS[id].n} (${PERKS[id].g}).`);
  AU.sfx('good');
  return true;
}

/* ---------------- XP & levels ---------------- */
function levelUp(f){
  f.level++;
  const gains = {};
  for(const k of topDrills(f)){
    f.caps[k] = Math.min(P().capMax, (f.caps[k] || 10) + 1);
    f.stats[k] = Math.min(f.caps[k], +(f.stats[k] + 1).toFixed(2));
    gains[k] = 1;
  }
  f.hp = maxHp(f);                                           // a level-up is a full rest
  if(P().perkLevels.includes(f.level)) f.perkPend.push({ lvl:f.level, opts:rollPerks(f, f.level) });
  const ri = rankIdxFor(f.level), up = ri > f.rankIdx;
  f.rankIdx = ri;
  return { lvl:f.level, gains, rankUp: up ? ri : -1 };
}
function noteLevelUps(f, from, ups){
  if(!RT.progQ) RT.progQ = [];
  const gains = {}; let rankTo = -1;
  for(const u of ups){ for(const k in u.gains) gains[k] = (gains[k] || 0) + u.gains[k]; if(u.rankUp >= 0) rankTo = u.rankUp; }
  const e = RT.progQ.find(q => q.fid === f.id && !q.shown);
  if(e){ e.to = f.level; for(const k in gains) e.gains[k] = (e.gains[k] || 0) + gains[k]; if(rankTo >= 0) e.rankTo = rankTo; }
  else RT.progQ.push({ fid:f.id, from, to:f.level, gains, rankTo });
  journal(`${f.name} reaches level ${f.level}${rankTo >= 0 ? ` and the ${RANKS[rankTo].sash} sash of the ${RANKS[rankTo].n}` : ''}.`);
  if(rankTo >= 0){
    try{ Alerts.farman({ tier:'info', title:`${f.name} is ${RANKS[rankTo].n} now`, body:RANK_TEXT[rankTo], jump:() => openFighterPanel(f.id), fid:f.id }); }catch(err){ console.error('prog farman:', err); }
  }
  if(RT.mode === 'ludus' && RT.sprites){
    const sp = RT.sprites.find(s => s.fid === f.id);
    if(sp) FX.float(sp.x, sp.y - 46, 'LEVEL ' + f.level + '!', 'xp');
  }
}
/* awardXP(f, amount, reason) -> XP actually granted.
   A fight reason (pit/games/exhibition/khan/boss/finale) is granted once per fighter per fight, and khan XP once
   per fighter per day, so two modules awarding the same bout never double-count. 'kill', 'mercy', 'train' stack. */
function awardXP(f, amount, reason){
  if(!S || !f || f.dead) return 0;
  amount = Math.round(+amount || 0);
  if(!(amount > 0)) return 0;
  ensureF(f);
  const r = String(reason || ''), F = RT.fight;
  if(F && FIGHT_RX.test(r)){ F._xpGot = F._xpGot || {}; if(F._xpGot[f.id]) return 0; F._xpGot[f.id] = r; }
  if(KHAN_RX.test(r)){ if(!F && f.khanXPDay === S.day) return 0; f.khanXPDay = S.day; }
  const from = f.level;
  f.xp += amount;
  const ups = [];
  while(f.level < P().maxLevel && f.xp >= P().xpLevels[f.level]) ups.push(levelUp(f));
  if(ups.length) noteLevelUps(f, from, ups);
  return amount;
}

/* ---------------- level-up / perk modal (pauses; chains every waiting fighter) ---------------- */
function myModalOpen(){ const w = $('modalwrap'), m = $('modal'); return !!(w && !w.hidden && m && m.querySelector('[data-prog-modal]')); }
function gainsText(g, f){
  const ks = Object.keys(g);
  if(!ks.length) return '';
  return ks.map(k => `+${g[k]} ${SNAME[k]} <span class="muted">(ceiling ${Math.floor(f.caps[k])})</span>`).join(' · ');
}
function perkBtn(f, id, lvl){
  const p = PERKS[id];
  const off = p.cls && p.cls !== f.cls;
  return `<button class="pixbtn prog-perkbtn" data-a="progperk" data-fid="${f.id}" data-v="${id}" data-l="${lvl}">
    <b>${p.n}</b> <span class="muted">— ${p.g}${p.cls ? ` · ${SCHOOL[p.cls]} school` : ''}</span><br><span class="prog-pd">${p.d}${off ? ' <i>(he must return to that school for it to work)</i>' : ''}</span></button>`;
}
function entryHTML(e, f){
  const lvlUp = e.to > e.from, rankUp = e.rankTo >= 0;
  let h = '<div data-prog-modal="1">';
  if(lvlUp){
    const g = gainsText(e.gains, f);
    h += `<h2>${rankUp ? 'A NEW SASH' : 'LEVEL UP'}</h2>
    <div class="prog-lvlup"><span class="prog-port" data-fid="${f.id}"></span><div>
      <div class="story"><b>${esc(f.name)}</b> rises to <b>level ${e.to}</b>${e.to - e.from > 1 ? ` <span class="muted">(${e.to - e.from} levels at once)</span>` : ''}.</div>
      <div class="prog-gains">${g ? g + ' · ' : ''}fully rested</div>
      ${rankUp ? `<div class="story prog-rankup"><span class="prog-sash r${e.rankTo}"></span><b>${RANKS[e.rankTo].n}</b> — ${RANK_TEXT[e.rankTo]}</div>`
               : `<div class="story muted">${LVL_FLAVOR[(f.level + f.name.length) % LVL_FLAVOR.length]}</div>`}
    </div></div>`;
  } else {
    h += `<h2>A ROAD TO CHOOSE</h2>
    <div class="prog-lvlup"><span class="prog-port" data-fid="${f.id}"></span>
      <div class="story"><b>${esc(f.name)}</b> — level ${f.level}, <span class="prog-sash r${f.rankIdx}"></span>${RANKS[f.rankIdx].n} — has earned a perk. He can walk only one of these roads.</div></div>`;
  }
  const pend = f.perkPend[0];
  if(pend){
    const opts = validOpts(f, pend);
    h += `<h3 class="prog-h3">Choose his perk <span class="muted">level ${pend.lvl}${f.perkPend.length > 1 ? ` · ${f.perkPend.length - 1} more waiting` : ''}</span></h3>
    <div class="choices">${opts.map(id => perkBtn(f, id, pend.lvl)).join('')}</div>
    <div class="rowflex" style="margin-top:8px"><button class="pixbtn small dark" data-a="proglater">Decide later — his sheet will remind you</button></div>`;
  } else {
    const more = RT.progQ.length > 1;
    h += `<div class="rowflex" style="margin-top:8px"><button class="pixbtn gold" data-a="proglvlok">${more ? 'Next man ▸' : 'Onward'}</button></div>`;
  }
  return h + '</div>';
}
function progPortrait(f, h){
  const c = document.createElement('canvas'); c.width = 30; c.height = 46;
  c.style.width = Math.round(30 * h / 46) + 'px'; c.style.height = h + 'px'; c.style.imageRendering = 'pixelated';
  const g = c.getContext('2d'); if(!g) return c;
  g.imageSmoothingEnabled = false;
  const old = CTX; setCtx(g);
  try{
    px(0, 0, 30, 46, '#39425F'); px(0, 38, 30, 8, '#5C4226');
    drawBig(15, 44, { skin:f.skin, tunic:f.tunic, hair:f.hair, beard:f.beard, cls:f.cls, gear:f.gear, pose:'trainZur', frame:0, dir:1, rank:f.rankIdx });
  } finally { setCtx(old); }
  return c;
}
function fillPortraits(){
  document.querySelectorAll('#modal .prog-port:empty').forEach(el => { const f = byId(el.dataset.fid); if(f) el.appendChild(progPortrait(f, 84)); });
}
function entryValid(e){ const f = byId(e.fid); return !!(f && !f.dead && (e.to > e.from || f.perkPend.length)); }
// show the head of the queue: into my own modal if it is up, else as a new modal when none is open
function progRender(){
  const q = RT.progQ || (RT.progQ = []);
  while(q.length && !entryValid(q[0])) q.shift();
  if(!q.length) return false;
  if(!myModalOpen() && RT.modal) return false;
  const e = q[0], f = byId(e.fid);
  const html = entryHTML(e, f);
  if(myModalOpen()) $('modal').innerHTML = html; else openModal(html);
  if(!e.shown){ e.shown = true; AU.sfx(e.rankTo >= 0 ? 'rank' : e.to > e.from ? 'levelup' : 'parchment'); if(e.rankTo >= 0) AU.sfx('zang'); }
  fillPortraits();
  return true;
}
function progAdvance(){
  const e = (RT.progQ || []).shift();
  const refresh = e && e.fromPanel ? e.fid : null;
  if(!progRender() && myModalOpen()) closeModal();
  if(refresh && !RT.modal && RT.panel && RT.panelFid === refresh) openFighterPanel(refresh);
  if(typeof syncBars === 'function' && S && !S.ending) syncBars();
}
function progAfterChoice(f){
  const e = (RT.progQ || [])[0];
  if(e && e.fid === f.id && f.perkPend.length && myModalOpen()){ $('modal').innerHTML = entryHTML({ fid:f.id, from:f.level, to:f.level, gains:{}, rankTo:-1 }, f); fillPortraits(); return; }
  progAdvance();
}

/* ---------------- the Morshed's teachings ---------------- */
function startResearch(id){
  const t = TEACH_BY[id];
  if(!S || !t || !S.teach || S.teach.cur || taught(id) || (t.req && !taught(t.req))) return false;
  if(S.darics < t.cost){ if(typeof toast === 'function') toast(`Not enough darics (${t.cost} needed).`); return false; }
  Econ.spend('staff', t.cost, `The Morshed teaches ${t.n}`);
  S.teach.cur = { id, left:t.days };
  AU.sfx('zang');
  journal(`The Morshed begins to teach ${t.n} (${t.g}): ${t.days} days. His drum will not quicken the drills meanwhile.`);
  return true;
}
function researchDay(){
  const cur = S.teach && S.teach.cur; if(!cur) return;
  cur.left--;
  if(cur.left > 0) return;
  const t = TEACH_BY[cur.id];
  S.teach.cur = null;
  if(t && !S.teach.done.includes(t.id)) S.teach.done.push(t.id);
  if(!t) return;
  AU.sfx('zang');
  try{ Alerts.farman({ tier:'info', title:`A teaching is learned: ${t.n}`, body:`The Morshed closes his little book of drum-marks. The house has learned ${t.n} — ${t.g}. ${t.d}`, jump:() => openStaffPanel('morshed') }); }catch(err){ console.error('prog farman:', err); }
  journal(`The house has learned ${t.n}.`);
}
function blessSlots(){ return taught('hozur') ? 4 : 3; }
function hangFourth(k){
  if(!S || !taught('hozur') || !S.owned || !S.owned.includes(k) || S.blessings.includes(k) || S.blessings.length >= blessSlots()) return false;
  S.blessings.push(k); AU.sfx('bell');
  journal(`${C.blessings[k] ? C.blessings[k].n : k} hangs on the fourth hook.`);
  return true;
}

/* ---------------- buildings ---------------- */
function startBuild(id){
  const b = BUILD_BY[id]; if(!S || !b || S.buildQ) return false;
  const t = buildTier(id) + 1; if(t > 3) return false;
  if(houseRankIdx() < P().build.rank[t-1]) return false;
  const cost = P().build.cost[t-1];
  if(S.darics < cost){ if(typeof toast === 'function') toast(`Not enough darics (${cost} needed).`); return false; }
  Econ.spend('buildings', cost, `${b.n} ${ROMAN[t]}`);
  S.buildQ = { id, tier:t, left:P().build.days[t-1] };
  AU.sfx('hammer');
  journal(`The builders begin on the ${b.n} ${ROMAN[t]} (${P().build.days[t-1]} days).`);
  return true;
}
function buildDay(){
  const q = S.buildQ; if(!q) return;
  q.left--;
  if(q.left > 0) return;
  S.buildQ = null;
  S.build[q.id] = Math.max(buildTier(q.id), q.tier);
  const b = BUILD_BY[q.id];
  if(q.id === 'khabgah') applyCap();
  AU.sfx('fanfare');
  try{ Alerts.farman({ tier:'info', title:`${b.n} ${ROMAN[q.tier]} is finished`, body:`${BUILD_DONE_TEXT[q.id] || ''} (${b.eff(q.tier)}.)`, jump:() => openGatePanel('builders') }); }catch(err){ console.error('prog farman:', err); }
  journal(`The ${b.n} ${ROMAN[q.tier]} is finished: ${b.eff(q.tier)}.`);
}
function applyCap(){
  B.rosterCap = BASE_CAP + (P().build.khabgahCap[buildTier('khabgah')] || 0);
  syncPosts();
}
function syncPosts(){
  if(typeof POSTS === 'undefined' || !Array.isArray(POSTS)) return;
  const want = Math.max(BASE_POSTS, B.rosterCap);
  let changed = false;
  while(POSTS.length < want && EXTRA_POSTS[POSTS.length - BASE_POSTS]){ POSTS.push(Object.assign({}, EXTRA_POSTS[POSTS.length - BASE_POSTS])); changed = true; }
  if(POSTS.length > want){ POSTS.length = want; changed = true; }
  if(changed && S && typeof assignPosts === 'function') assignPosts();
}

/* ---------------- state: new game, new fighter, migration ---------------- */
HOOKS.newFighter.push((f) => {
  f.xp = 0; f.level = 1; f.rankIdx = 0; f.perks = []; f.perkPend = [];
  f.drill = { zur:0, tab:0, charkh:0, fan:0 };
});
function initState(s){
  if(!s.build || typeof s.build !== 'object') s.build = {};
  for(const b of BUILD) s.build[b.id] = clamp(s.build[b.id] | 0, 0, 3);
  if(s.buildQ && !(s.buildQ.id in BUILD_BY)) s.buildQ = null;
  if(s.buildQ === undefined) s.buildQ = null;
  if(!s.teach || typeof s.teach !== 'object') s.teach = { done:[], cur:null };
  if(!Array.isArray(s.teach.done)) s.teach.done = [];
  if(s.teach.cur && !TEACH_BY[s.teach.cur.id]) s.teach.cur = null;
  if(s.teach.cur === undefined) s.teach.cur = null;
}
HOOKS.newGame.push((s) => {
  initState(s);
  s.roster.forEach(ensureF);
  RT.progQ = [];
  applyCap();
});
HOOKS.load.push((s) => {
  initState(s);
  for(const f of s.roster || []){
    if(typeof f.xp !== 'number'){          // a save from before progression: credit his record, owe him his perks
      f.xp = (f.wins || 0) * P().xp.pit[0] + (f.losses || 0) * P().xp.pit[1];
      f.level = levelForXP(f.xp); f.perks = []; f.perkPend = [];
      f.drill = { zur:0, tab:0, charkh:0, fan:0 };
      for(const L of P().perkLevels) if(L <= f.level && !f.dead) f.perkPend.push({ lvl:L, opts:rollPerks(f, L) });
    }
    ensureF(f);
  }
  (s.candidates || []).forEach(c => c && c.f && ensureF(c.f));
  RT.progQ = [];
  applyCap();
});

/* ---------------- the day: training XP, the Gowd pass, buildings, research ---------------- */
HOOKS.dayStart.push((ctx) => {
  const alive = (ctx && ctx.alive) || S.roster.filter(f => !f.dead);
  RT.progSnap = { day:S.day, food:S.food, water:S.water,
    fs:alive.map(f => ({ f, tr:f.training, w:f.wound, st:{ zur:f.stats.zur, tab:f.stats.tab, charkh:f.stats.charkh, fan:f.stats.fan } })) };
});
HOOKS.dayEnd.push((ctx) => {
  if(!S || S.ending) return;
  ctx = ctx || {};
  const alive = (ctx.alive || S.roster.filter(f => !f.dead)).filter(f => !f.dead);
  const snap = RT.progSnap && RT.progSnap.day === S.day ? RT.progSnap : null;
  RT.progSnap = null;
  const mor = S.staff && S.staff.morshed || { hired:false, lvl:1 };
  const teaching = !!(S.teach && S.teach.cur);
  const mMul = mor.hired ? 1 + (mor.lvl - 1) * .3 : 0.6;            // the core's drum multiplier on stat gains
  const gowd = buildTier('gowd');
  const xpMul = (teaching ? 1 : (P().morshedXP[clamp(mor.lvl, 1, 3) - 1] || 1)) * (1 + P().build.gowd * gowd);
  if(snap){
    for(const e of snap.fs){
      const f = e.f; if(!f || f.dead) continue;
      ensureF(f);
      if(!(e.w <= 0 && !ctx.starved && DRILLS.includes(e.tr))) continue;   // the core trained him today
      const k = e.tr;
      f.drill[k] = (f.drill[k] || 0) + 1;
      // re-shape today's stat gain: no drum boost while the Morshed teaches, +15%/tier from the Gowd (an extra pass)
      const before = e.st[k], after = f.stats[k], delta = after - before;
      if(delta > 0){
        const nd = delta * (teaching && mMul > 1 ? 1 / mMul : 1) * (1 + P().build.gowd * gowd);
        const nv = Math.max(before, Math.min(f.caps[k], +(before + nd).toFixed(2)));
        if(Math.floor(nv) > Math.floor(after) && typeof ludusGain === 'function') ludusGain(f, '+1 ' + SNAME[k]);
        f.stats[k] = nv;
      }
      awardXP(f, P().xp.train * xpMul, 'train');
    }
  }
  // Hammam: steam and rest
  const ht = buildTier('hammam');
  if(ht){ for(const f of alive){
    f.hp = Math.min(maxHp(f), f.hp + P().build.hammamHP * ht);
    const w2 = Math.floor(ht / 2);
    if(w2 && f.wound > 0){ f.wound = Math.max(0, f.wound - w2); if(f.wound === 0) journal(`${f.name} leaves the hammam healed.`); }
  } }
  // Ab-anbar: the cistern
  const at = buildTier('abanbar');
  if(at) S.water += P().build.abanbar * at * ((typeof isRainy === 'function' && isRainy()) ? 2 : 1);
  // Matbakh & Iron Stomach: part of what was eaten today goes back in the jar
  if(snap && S.food < snap.food){
    const eaten = snap.food - S.food;
    const iron = alive.filter(f => perkOn(f, 'ironstomach')).length;
    const refund = Math.min(eaten, eaten * P().build.matbakh * buildTier('matbakh') + iron * P().perk.ironstomach);
    if(refund > 0) S.food = +(S.food + refund).toFixed(2);
  }
  researchDay();
  buildDay();
});

/* ---------------- the ring: perks, teachings, XP ---------------- */
function oppLevel(f){ const s = f.stats; const avg = (s.zur + s.tab + s.charkh + s.fan) / 4; return clamp(Math.round((avg - 5) / 1.2) + 1, 1, 10); }
HOOKS.fightStart.push((F) => { F._m0 = S ? S.mercies : 0; F._progFix = []; });
HOOKS.combatantInit.push((c, f) => {
  if(!f) return;
  c._pm = isOurs(f);
  if(!c._pm){                                  // rivals wear a sash that matches their quality (cosmetic)
    if(!f.boss && !(f.xp > 0) && !f._oppLv){ f.level = oppLevel(f); f.rankIdx = rankIdxFor(f.level); f._oppLv = 1; }
    return;
  }
  ensureF(f);
  if(perkOn(f, 'pustegav')){ const b = c.maxhp; c.maxhp = Math.round(b * (1 + P().perk.pustegav)); c.hp += c.maxhp - b; }
});
function sideHasPerk(F, side, id){ return F.all.some(o => o.side === side && !o.dead && o._pm && perkOn(o.f, id)); }
HOOKS.modifyHit.push((hc) => {
  const F = hc.F, a = hc.a, t = hc.t; if(!F || !a || !t) return;
  if(a._pm){
    if(!hc.crit && perkOn(a.f, 'chashmebaz') && rnd() < P().perk.chashmebaz){ hc.crit = true; hc.dmg *= 1.8; }
    const sch = SCHOOL_TEACH[a.cls]; if(sch && taught(sch)) hc.dmg *= 1 + P().teach.ostad;
    if(t.entangled > 0 && sideHasPerk(F, a.side, 'gerehkur')) hc.dmg *= P().perk.gerehkur;
  }
  if(t._pm && !(t.entangled > 0) && !t.kneel && !t.yielded && !t.dead && hc.dmg > 0){
    let pb = 0, pd = 0;
    if(t.armed || t.shield){
      if(perkOn(t.f, 'sanggir')) pb += P().perk.sanggir;
      if(taught('gardetigh')) pb += P().teach.gardetigh;
      if(t.shield && perkOn(t.f, 'separ')) pb += P().perk.separBlock;
    }
    if(taught('charkh')) pd += P().teach.charkh;
    if(pb + pd > 0){
      const r = rnd();
      if(r < pb + pd){ hc._progDeflect = r < pb ? 'guard' : 'dodge'; hc.dmg = 0; hc.crit = false; }
    }
  }
});
HOOKS.afterHit.push((hc) => {
  const F = hc.F, a = hc.a, t = hc.t; if(!F || !a || !t) return;
  if(a.side !== t.side) t._lastBy = a;
  if(hc._progDeflect && hc.dmg === 0){
    t.x -= a.dir * 3;                                       // the core knocks him back 3px next — this blow never landed
    (F._progFix || (F._progFix = [])).push({ fl:F.floats.length, pt:F.parts.length, kind:hc._progDeflect, x:t.x, y:t.y });
    AU.sfx(hc._progDeflect === 'guard' ? 'clang' : 'whoosh');
    return;
  }
  if(t._pm && hc.dmg > 0){
    if(t.shield && perkOn(t.f, 'separ')) t.x -= a.dir * 3 * P().perk.separKnock;
    // Forutani: in honor bouts he kneels at 15% instead of being beaten senseless
    if(F.cfg && F.cfg.type !== 'blood' && taught('forutani') && !t.yielded && t.hp <= t.maxhp * P().teach.forutaniAt
       && (F._pk || (F._pk = fightKind(F))) !== 'khan'){
      if(t.hp <= 0) t.hp = 1;
      t.yielded = true; t.kneel = true; t._knelt = true;
      if(typeof fFloat === 'function') fFloat(t.x, t.y - 54, 'kneels, yields', '#9FE2A0');
    }
  }
});
// cosmetic: a turned-aside blow should not print "-0" or spill blood (runs before anything is drawn this frame)
HOOKS.drawArenaGround.push((F) => {
  if(!F || !F._progFix || !F._progFix.length) return;
  const fixes = F._progFix.sort((x, y) => y.pt - x.pt); F._progFix = [];
  for(const fx of fixes){
    const fl = F.floats[fx.fl];
    if(fl && fl.txt === '-0'){ fl.txt = fx.kind === 'guard' ? 'guarded!' : 'dodge!'; fl.col = fx.kind === 'guard' ? '#E3B93C' : '#F6ECC9'; }
    // the core spills 3 blood particles right after the hook (indices pt..pt+2); fixes run from the highest pt down
    for(let i = Math.min(F.parts.length, fx.pt + 3) - 1; i >= fx.pt; i--){ const p = F.parts[i]; if(p && /^#(9E1F1F|C0392B|7E1414)$/i.test(p.col)) F.parts.splice(i, 1); }
    if(fx.kind === 'guard' && typeof fSpawnSpark === 'function') fSpawnSpark(fx.x, fx.y);
  }
});
HOOKS.combatantAI.push((c, F, sim) => {
  if(!c._pm || !c.f) return false;
  const f = c.f;
  let st = 0;
  if(perkOn(f, 'nafas')) st += P().perk.nafas;
  if(taught('t_nafas')) st += P().teach.nafas;
  if(st) c.sta = clamp(c.sta + sim * 0.006 * st, 0, 100);
  if(c.cls === 'dotigh' && c.armed && perkOn(f, 'badesaba')) c.cool -= sim * P().perk.badesaba;
  if(c.cls === 'kamandgir' && perkOn(f, 'kamandrostam')){
    if(c._pl != null && c.lassoT > c._pl + 200 && c.target && c.target.entangled > 0) c.target.entangled *= 1 + P().perk.kamandHold;   // he just threw
    c.lassoT -= sim * (1 / (1 - P().perk.kamandCd) - 1);
    c._pl = c.lassoT;
  }
  if(c.cls === 'pahlevan' && !c.armed && !c.temp && perkOn(f, 'kuh')){
    const it = F.items.find(i => i.owner === c);
    if(it){
      F.items.splice(F.items.indexOf(it), 1); c.armed = true; c.wTier = it.tier; c.state = 'approach';
      const fl = F.floats.slice().reverse().find(x => x.txt === 'DISARMED!');
      if(fl) fl.txt = 'UNSHAKEN!'; else if(typeof fFloat === 'function') fFloat(c.x, c.y - 48, 'UNSHAKEN!', '#FFD23E');
    }
  }
  if(c.cls === 'dotigh' && c.armed && perkOn(f, 'tufan')){
    const mine = F.pending.filter(h => h.a === c);
    if(mine.length === 2 && !mine[0]._tf && !mine[1]._tf){          // a fresh double strike: roll once for a third
      mine[0]._tf = mine[1]._tf = 1;
      if(rnd() < P().perk.tufan){ const last = mine[1]; F.pending.push({ at:last.at + 150, a:c, t:last.t, strikes:2, _tf:1 }); if(typeof fFloat === 'function') fFloat(c.x, c.y - 52, 'TUFAN!', '#F6A24A'); }
    }
  }
  return false;
});
HOOKS.fightEnd.push((F) => {
  F._w0 = {};
  for(const c of F.all) if(c._pm && c.f) F._w0[c.f.id] = c.f.wound || 0;
});
function fightKind(F){
  const cfg = F.cfg || {};
  if(cfg.kind === 'khan' || cfg.kind === 'boss' || cfg.khan || cfg.boss || F.boss || F.all.some(c => c.boss || (c.f && c.f.boss))) return 'khan';
  if(cfg.kind === 'exhibition' || cfg.kind === 'spar' || cfg.kind === 'exhib') return 'exhibition';
  if(cfg.kind === 'pit' || cfg.kind === 'games' || cfg.kind === 'finale') return cfg.kind;
  return 'other';
}
HOOKS.fightResult.push((F, lines, won) => {
  if(!S) return;
  const X = P().xp, kind = fightKind(F), tab = X[kind] || X.other;
  const mine = F.all.filter(c => c._pm && c.f && !c.dead && !c.f.dead);
  const nm = Math.max(0, (S.mercies || 0) - (F._m0 || 0));
  // Forutani: a man who knelt in time keeps half his wounds away
  for(const c of mine){
    const f = c.f, w0 = F._w0 ? (F._w0[f.id] || 0) : f.wound;
    f.hp = Math.min(f.hp, maxHp(f));                        // Pust-e Gav's extra hide stays in the ring
    if(c._knelt && f.wound > w0 && RC(P().teach.forutaniUnhurt)){
      f.wound = w0;
      const i = lines.findIndex(l => l.includes(esc(f.name)) && /limps|hurt|wound/i.test(l));
      const txt = `<b>${esc(f.name)}</b> knelt in time, as the Morshed taught him, and walks home unhurt.`;
      if(i >= 0) lines[i] = txt; else lines.push(txt);
    }
  }
  const parts = [], ups = [];
  let hard = 0, easy = 0;
  for(const c of mine){
    const f = c.f; ensureF(f);
    const lv0 = f.level;
    const sideWon = c.side === 'L' ? won : !won;
    const winner = sideWon && !c.yielded;
    let base = winner ? tab[0] : tab[1];
    if(kind !== 'khan' && kind !== 'finale'){
      const foes = F.all.filter(o => o.side !== c.side && o.f && o.f.stats && !o.f.boss);
      if(foes.length){
        const fp = foes.reduce((a, o) => a + fpow(o.f), 0) / foes.length, mp = Math.max(1, fpow(f));
        // beating a better man is the lesson; losing to one earns only the usual
        const k = clamp(1 + X.challenge * (fp / mp - 1), X.challengeMin, winner ? X.challengeMax : 1);
        if(k > 1.15) hard++; else if(k < 0.85) easy++;
        base *= k;
      }
    }
    let got = awardXP(f, base, kind);
    const extra = [];
    const kills = F.all.filter(o => o.dead && o.side !== c.side && o._lastBy === c).length;
    if(kills){ const k = awardXP(f, kills * X.kill, 'kill'); got += k; if(k) extra.push(`${k} for ${kills > 1 ? kills + ' kills' : 'the kill'}`); }
    if(nm){ const m = awardXP(f, nm * X.mercy, 'mercy'); got += m; if(m) extra.push(`${m} for mercy`); }
    if(got) parts.push(`${esc(f.name)} +${got}${extra.length ? ` <span class="muted">(${extra.join(', ')})</span>` : ''}`);
    if(f.level > lv0) ups.push(`<b>${esc(f.name)}</b> rises to <b>level ${f.level}</b>${rankIdxFor(f.level) > rankIdxFor(lv0) ? ` — the <span class="prog-sash r${f.rankIdx}"></span>${RANKS[f.rankIdx].n} sash!` : '!'}`);
  }
  if(parts.length) lines.push(`<span class="prog-xpl">Growth: ${parts.join(' · ')} xp${hard > easy ? ' — a stronger foe teaches more' : easy > hard ? ' — an easy foe teaches less' : ''}</span>`);
  ups.forEach(u => lines.push(u));
  // glory from teachings, buildings and perks
  let farr = 0; const why = [];
  const bigBout = kind === 'games' || kind === 'finale' || kind === 'khan';   // the bell and the platform honour the great bouts, not the daily pit
  if(won && kind !== 'exhibition'){
    if(bigBout && taught('zang')){ farr += P().teach.zang; why.push('the victory bell'); }
    const sd = bigBout ? buildTier('sardam') : 0; if(sd){ farr += P().build.sardam * sd; why.push('the Sardam'); }
    const fi = mine.filter(c => c.side === 'L' && !c.yielded && perkOn(c.f, 'farrizadi')).length;
    if(fi){ farr += fi * P().perk.farrizadi; why.push('Farr-e Izadi'); }
  }
  if(nm && mine.some(c => perkOn(c.f, 'javanmard'))){ farr += nm * P().perk.javanmardFarr; why.push('a javanmard spared the fallen'); }
  if(farr > 0){ S.farr += farr; F.farrGain = (F.farrGain || 0) + farr; lines.push(`The house's Farr swells: +${farr} (${why.join(', ')}).`); }
});

/* ---------------- the hall: a visible trace of every building ---------------- */
function occluded(x, y){ return (RT.sprites || []).some(sp => Math.abs(sp.x - x) < 12 && y > sp.y - 40 && y < sp.y + 3); }
function drawGowdTiles(t){
  const cols = t >= 3 ? ['#A4502E', '#2FA7A0', '#E3B93C', '#2FA7A0'] : t >= 2 ? ['#A4502E', '#2FA7A0'] : ['#A4502E', '#7A5230'];
  const N = 30;
  for(let i = 0; i < N; i++){
    const a = i / N * Math.PI * 2, x = 240 + Math.cos(a) * 69, y = 182 + Math.sin(a) * 16.5;
    if(occluded(x, y)) continue;
    px(x - 1, y - 1, 3, 2, cols[i % cols.length]);
  }
}
function drawHammam(t){
  const x = 300, y = 84;
  px(x - 16, y - 12, 32, 12, '#A87C44'); px(x - 16, y - 12, 32, 1, '#8F6A38');
  if(t >= 2) px(x - 16, y - 7, 32, 2, '#2FA7A0');
  CTX.fillStyle = t >= 3 ? '#2FA7A0' : '#C9A055'; CTX.beginPath(); CTX.arc(x, y - 12, 11, Math.PI, 0); CTX.fill();
  px(x - 3, y - 9, 6, 9, '#3A2415'); px(x - 2, y - 10, 4, 1, '#3A2415');
  if(t >= 3){ px(x - 1, y - 27, 2, 5, '#E3B93C'); px(x - 2, y - 28, 4, 1, '#E3B93C'); }
  for(let i = 0; i <= t; i++){
    const ph = ((S.t / 700) + i * 0.37) % 1;
    CTX.fillStyle = `rgba(240,240,230,${(0.42 * (1 - ph)).toFixed(3)})`;
    CTX.fillRect(Math.round(x - 7 + i * 5 + Math.sin(ph * 6 + i) * 1.5), Math.round(y - 25 - ph * 14), 3, 3);
  }
}
function drawAbanbar(t){
  const x = 456, y = 196;
  if(t >= 2){ px(434, 164, 7, 32, '#B7894C'); px(434, 164, 7, 1, '#8F6A38'); px(436, 167, 1, 6, '#3A2415'); px(438, 167, 1, 6, '#3A2415'); }
  if(t >= 3){ px(471, 164, 7, 32, '#B7894C'); px(471, 164, 7, 1, '#8F6A38'); px(473, 167, 1, 6, '#3A2415'); px(475, 167, 1, 6, '#3A2415'); }
  px(x - 15, y - 10, 30, 10, '#A87C44'); px(x - 15, y - 10, 30, 1, '#8F6A38');
  CTX.fillStyle = t >= 3 ? '#2FA7A0' : '#C9A055'; CTX.beginPath(); CTX.arc(x, y - 10, 10, Math.PI, 0); CTX.fill();
  px(x - 4, y - 6, 8, 4, '#2B4C8C'); px(x - 3 + ((S.t / 320 | 0) % 3) * 2, y - 5, 2, 1, '#8CC0E0');
}
function drawMatbakh(t){
  px(216, 106, 44, 1, '#3A2415');
  for(let i = 0; i < t + 1 && i < 4; i++){
    const x = 220 + i * 12;
    px(x, 107, 1, 3, '#3A2415'); px(x - 3, 110, 7, 5, '#B87333'); px(x - 4, 110, 9, 1, '#8a5e34'); px(x - 2, 111, 2, 2, '#E0A060');
  }
}
function drawSardam(t){
  const cols = ['#A93A3A', '#2B4C8C', '#E3B93C'];
  const xs = [134, 196, 186];
  for(let i = 0; i < t; i++){
    const x = xs[i], wv = ((S.t / 500 | 0) + i) % 2;
    px(x, 94, 1, 14, '#3A2415');
    for(let j = 0; j < 5; j++) px(x + 1, 95 + j, 6 - j + (j < 2 ? wv : 0), 1, cols[i]);
  }
}
function drawKhabgah(t){
  const xs = t >= 3 ? [10, 40, 74, 108] : t >= 2 ? [10, 40, 74] : [40, 74];
  for(const x of xs){ px(x, 143, 9, 4, '#8A3060'); px(x, 145, 9, 1, '#E8D9B0'); px(x, 143, 2, 4, '#6a2448'); }
  if(t >= 3){ const fl = (S.t / 260 | 0) % 2; px(49, 128, 3, 4, '#5A4632'); px(50, 129, 1, 2, fl ? '#F6C24A' : '#E3742C'); }
}
function drawFourthTilism(k){
  const col = (typeof BLESSCOL !== 'undefined' && BLESSCOL[k]) || '#E3B93C', x = 60, sway = Math.round(Math.sin(Date.now() * 0.002 + 3));
  px(x - 7, 44, 14, 2, '#3A2415');
  px(x - 5 + sway, 46, 10, 17, col); px(x - 5 + sway, 46, 10, 2, '#1E1410'); px(x - 5 + sway, 61, 10, 2, '#1E1410');
  px(x - 2 + sway, 51, 4, 4, '#F6ECC9'); px(x - 1 + sway, 52, 2, 2, col);
}
const SCAFFOLD_AT = { hammam:[300, 84], abanbar:[456, 196], matbakh:[238, 118], sardam:[167, 108], khabgah:[64, 148] };
function drawConstruction(q){
  const tot = P().build.days[q.tier-1] || 1;
  const prog = clamp((tot - q.left + S.t / B.DAY_MS) / tot, 0, 1);
  const spark = (S.t / 260 | 0) % 2;
  if(q.id === 'gowd'){
    // surveyor's stakes and string around the pit (skipping any man standing in front of it)
    for(let i = 0; i < 48; i++){
      const a = i / 48 * Math.PI * 2, x = 240 + Math.cos(a) * 74, y = 181 + Math.sin(a) * 19;
      if(occluded(x, y)) continue;
      if(i % 6) px(x, y, 1, 1, '#E8D9B0'); else px(x, y - 4, 1, 5, '#7A5230');
    }
    px(228, 205, 24, 3, '#1E1410'); px(229, 206, Math.round(22 * prog), 1, '#E3B93C');
    return;
  }
  const at = SCAFFOLD_AT[q.id]; if(!at) return;
  const [ax, ay] = at;
  px(ax - 11, ay - 24, 2, 24, '#7A5230'); px(ax + 9, ay - 24, 2, 24, '#7A5230');
  px(ax - 12, ay - 19, 24, 2, '#8a5e34'); px(ax - 12, ay - 9, 24, 2, '#8a5e34');
  for(let i = 0; i < 8; i++) px(ax - 9 + i * 2, ay - 17 + i, 2, 1, '#7A5230');
  if(spark) px(ax + 3, ay - 22, 2, 2, '#F6C24A');
  px(ax - 12, ay + 2, 24, 3, '#1E1410'); px(ax - 11, ay + 3, Math.round(22 * prog), 1, '#E3B93C');
}
HOOKS.drawLudusOverlay.push(() => {
  if(!S || !S.build) return;
  const b = S.build;
  if(b.gowd) drawGowdTiles(b.gowd);
  if(b.hammam) drawHammam(b.hammam);
  if(b.abanbar) drawAbanbar(b.abanbar);
  if(b.matbakh) drawMatbakh(b.matbakh);
  if(b.sardam) drawSardam(b.sardam);
  if(b.khabgah) drawKhabgah(b.khabgah);
  if(S.buildQ) drawConstruction(S.buildQ);
  if(S.blessings && S.blessings.length > 3) drawFourthTilism(S.blessings[3]);
});

/* ---------------- UI: fighter sheet, Morshed panel, Builders tab, bars ---------------- */
HOOKS.fighterPanel.push((f) => {
  if(!f || f.dead) return '';
  ensureF(f);
  const r = RANKS[f.rankIdx], xi = xpInfo(f), td = topDrills(f);
  const pend = f.perkPend[0];
  const nextTip = f.level < P().maxLevel
    ? `Next level: +1 ${SNAME[td[0]]} and +1 ${SNAME[td[1]]} (his most-drilled) with their ceilings, and a full rest.${P().perkLevels.includes(f.level + 1) ? ' A perk to choose.' : ''}`
    : 'The highest level a pahlevan can reach.';
  return `<div class="prog-box">
  <div class="prog-lvlrow"><span class="prog-sash r${f.rankIdx}" title="the ${r.sash} sash of the ${r.n}"></span><b>Level ${f.level}</b>
    <span class="prog-rname" title="${r.g}">${r.n}</span>
    <span class="prog-xpbar" title="${esc(nextTip)}"><i style="width:${xi.pct.toFixed(1)}%"></i></span>
    <span class="muted" title="${esc(nextTip)}">${xi.txt}</span>
    <span class="prog-ladder" title="The zurkhaneh ladder: ${RANKS.map(rk => rk.n).join(' → ')}">${RANKS.map((rk, i) => `<span class="prog-sash mini r${i} ${i === f.rankIdx ? 'on' : i > f.rankIdx ? 'ahead' : ''}" title="${rk.n} (levels ${i*2+1}–${i*2+2}): ${rk.g}"></span>`).join('')}</span></div>
  <div class="prog-perks"><span class="muted">Perks:</span> ${f.perks.length ? f.perks.map(id => { const p = PERKS[id]; if(!p) return ''; const off = p.cls && p.cls !== f.cls;
      return `<span class="tag prog-perktag ${off ? 'off' : ''}" title="${esc(p.d)}${off ? ' (inactive outside the ' + SCHOOL[p.cls] + ' school)' : ''}">${p.n}</span>`; }).join('')
    : `<span class="muted">none yet — the first road opens at level ${P().perkLevels[0]}.</span>`}
  ${pend ? `<button class="pixbtn small gold prog-choose" data-a="progperkopen" data-fid="${f.id}">Choose his perk (level ${pend.lvl}) ▸</button>` : ''}</div>
  </div>`;
});
function teachingsHTML(){
  const cur = S.teach.cur;
  let h = `<h3>Teachings <span class="muted" style="font-size:16px">one at a time · no drum boost while he teaches</span></h3>`;
  if(cur){ const t = TEACH_BY[cur.id]; const pct = clamp((t.days - cur.left) / t.days * 100, 0, 100);
    h += `<div class="prog-busybox">Teaching <b>${t.n}</b> — ${cur.left} day${cur.left === 1 ? '' : 's'} left <span class="prog-xpbar"><i style="width:${pct.toFixed(1)}%"></i></span></div>`; }
  h += '<div class="prog-tree">';
  for(const t of TEACH){
    const depth = t.req ? (TEACH_BY[t.req].req ? 2 : 1) : 0;
    const done = taught(t.id), now = cur && cur.id === t.id, locked = t.req && !taught(t.req);
    h += `<div class="prog-node d${depth} ${done ? 'done' : ''} ${now ? 'now' : ''} ${locked ? 'locked' : ''}">
      <div class="between"><span><b>${t.n}</b> <span class="muted">${t.g}</span></span>
      ${done ? '<span class="tag good">LEARNED</span>' : now ? '<span class="tag">teaching…</span>'
        : locked ? `<span class="tag">after ${TEACH_BY[t.req].n}</span>`
        : `<button class="pixbtn small gold" data-a="progresearch" data-v="${t.id}" ${cur || S.darics < t.cost ? 'disabled' : ''}>Teach — ${t.cost}d · ${t.days} days</button>`}</div>
      <div class="muted">${t.d}</div></div>`;
  }
  h += '</div>';
  if(taught('hozur')){
    const hung = S.blessings || [], free = (S.owned || []).filter(k => !hung.includes(k));
    h += `<h3>The fourth hook <span class="muted" style="font-size:16px">Hozur</span></h3>`;
    if(hung.length > 3){ const k = hung[3]; h += `<div class="rowflex"><span class="tag good">${C.blessings[k] ? C.blessings[k].n : k}</span><button class="pixbtn small dark" data-a="unhang" data-v="${k}">Take down</button></div>`; }
    else if(hung.length < 3) h += `<p class="muted">Hang your first three at the Fire temple (Gate); the fourth goes here.</p>`;
    else if(free.length) h += `<div class="rowflex">${free.map(k => `<button class="pixbtn small gold" data-a="proghang4" data-v="${k}">Hang ${C.blessings[k] ? C.blessings[k].n : k}</button>`).join('')}</div>`;
    else h += `<p class="muted">Buy another tilism at the Fire temple to fill the fourth hook.</p>`;
  }
  return h;
}
HOOKS.staffPanel.push((k) => (k === 'morshed' && S && S.teach) ? teachingsHTML() : '');

const ICONS = {
  gowd:    { p:{ '#':'#5C4226', o:'#A4502E', t:'#2FA7A0', s:'#C9A055' }, m:['..####..', '.#otto#.', '#osssso#', '#tsssst#', '#tsssst#', '#osssso#', '.#otto#.', '..####..'] },
  hammam:  { p:{ '#':'#5C4226', t:'#2FA7A0', b:'#C9A055', w:'#E8E8E0', d:'#3A2415' }, m:['.w..w...', '..w..w..', '...##...', '..#tt#..', '.#tttt#.', '########', '#bbddbb#', '########'] },
  abanbar: { p:{ '#':'#5C4226', b:'#B7894C', w:'#2B4C8C', l:'#8CC0E0', d:'#3A2415' }, m:['b......b', 'bd....db', 'b..##..b', 'b.#bb#.b', '########', '#wwllww#', '#wwwwww#', '########'] },
  matbakh: { p:{ '#':'#5C4226', c:'#B87333', f:'#E3742C', F:'#F6C24A' }, m:['........', '.######.', '#cccccc#', '#cccccc#', '.#cccc#.', '..f..f..', '.fFffFf.', '.ffffff.'] },
  sardam:  { p:{ '#':'#3A2415', g:'#E3B93C', r:'#A93A3A', d:'#B7894C', D:'#8a5e34' }, m:['#r....#r', '#rr...#r', '#.......', '.######.', '#dddddd#', '#DDDDDD#', '#dddddd#', '.######.'] },
  khabgah: { p:{ '#':'#5C4226', b:'#8A3060', w:'#E8D9B0', p:'#F4F1E6' }, m:['........', '#.......', '#.pp....', '#bbbbbbb', '#wwwwwww', '#bbbbbbb', '#......#', '#......#'] },
};
function iconSVG(id){
  const ic = ICONS[id]; if(!ic) return '';
  let r = '';
  ic.m.forEach((row, y) => { for(let x = 0; x < row.length; x++){ const c = ic.p[row[x]]; if(c) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`; } });
  return `<svg class="prog-ico" viewBox="0 0 8 8" width="24" height="24" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
function buildersHTML(){
  if(!S || !S.build) return '';
  const q = S.buildQ, hr = houseRankIdx();
  let h = `<p class="muted">Master builders from Isfahan raise one thing at a time. What they build stays built — a building outlives any fighter. House rank: <b>${HOUSE_RANKS[hr]}</b>.</p>`;
  if(q){ const b = BUILD_BY[q.id], tot = P().build.days[q.tier-1]; const pct = clamp((tot - q.left) / tot * 100, 0, 100);
    h += `<div class="prog-busybox">${iconSVG(q.id)} At work: <b>${b.n} ${ROMAN[q.tier]}</b> — ${q.left} day${q.left === 1 ? '' : 's'} left <span class="prog-xpbar"><i style="width:${pct.toFixed(1)}%"></i></span></div>`; }
  h += '<div class="prog-bgrid">';
  for(const b of BUILD){
    const t = buildTier(b.id), nt = t + 1, maxed = t >= 3;
    const cost = maxed ? 0 : P().build.cost[t], days = maxed ? 0 : P().build.days[t], need = maxed ? 0 : P().build.rank[t];
    const locked = !maxed && hr < need, poor = !maxed && S.darics < cost, building = q && q.id === b.id;
    h += `<div class="prog-bcard ${t ? 'built' : ''}">
      <div class="between"><span class="rowflex">${iconSVG(b.id)}<b>${b.n}</b> <span class="muted">${b.g}</span></span>
        <span class="prog-tiers" title="tier ${t} of 3">${[1, 2, 3].map(i => `<span class="prog-pip ${t >= i ? 'on' : ''}"></span>`).join('')}</span></div>
      <div class="muted">${t ? 'Now: ' + b.eff(t) + '.' : 'Not yet built.'}</div>
      ${maxed ? '<span class="tag good">COMPLETE</span>' : `<div class="muted">Tier ${nt}: ${b.eff(nt)}.</div>
      <div class="rowflex" style="margin-top:3px">${locked ? `<span class="tag" title="Grow the house's Farr">needs a ${HOUSE_RANKS[need]} house</span>` : ''}
      ${building ? '<span class="tag">the builders are here</span>' : `<button class="pixbtn small gold" data-a="progbuild" data-v="${b.id}" ${locked || q || poor ? 'disabled' : ''}>Build ${ROMAN[nt]} — ${cost}d · ${days} days</button>`}</div>`}
    </div>`;
  }
  return h + '</div>';
}
GATE_TABS.push({ key:'builders', label:'Builders', render:buildersHTML });

HOOKS.topbar.push(() => {
  if(!S) return '';
  let h = '';
  if(S.buildQ && BUILD_BY[S.buildQ.id]) h += `<span class="res prog-busy" data-a="gate" data-v="builders" title="The builders are raising the ${BUILD_BY[S.buildQ.id].n} ${ROMAN[S.buildQ.tier]}: ${S.buildQ.left} day(s) left. Click for the Builders.">⚒${S.buildQ.left}d</span>`;
  if(S.teach && S.teach.cur && TEACH_BY[S.teach.cur.id]) h += `<span class="res prog-busy" data-a="progmorshed" title="The Morshed is teaching ${TEACH_BY[S.teach.cur.id].n}: ${S.teach.cur.left} day(s) left. Click for his teachings.">✎${S.teach.cur.left}d</span>`;
  return h;
});
// level badges on the roster chips (the chips are rebuilt just before the action bar)
function decorateChips(){
  if(!S) return;
  document.querySelectorAll('#chips .chip').forEach(ch => {
    const f = byId(ch.dataset.fid); if(!f || f.dead || ch.querySelector('.plv')) return;
    ensureF(f);
    const b = document.createElement('span'); b.className = 'plv r' + f.rankIdx; b.textContent = f.level;
    ch.appendChild(b);
    if(f.perkPend.length){ const p = document.createElement('span'); p.className = 'plvp'; p.textContent = '!'; p.title = 'A perk to choose'; ch.appendChild(p); }
    ch.title += ` · level ${f.level} ${RANKS[f.rankIdx].n}${f.perkPend.length ? ' · a perk to choose' : ''}`;
  });
}
HOOKS.actionBar.push(() => {
  try{ decorateChips(); }catch(e){ console.error('prog chips:', e); }
  if(typeof Guide !== 'undefined' && Guide.unlocked && !Guide.unlocked('builders')) return '';   // progressive disclosure: js/16-guide.js
  return `<div class="row"><button class="pixbtn small" data-a="gate" data-v="builders" title="Raise lasting buildings">Builders</button>
    <button class="pixbtn small" data-a="progmorshed" title="The Morshed's teachings">Teachings</button></div>`;
});

/* ---------------- actions ---------------- */
ACTIONS.progperk = (el, d) => { const f = byId(d.fid); if(!f) return; if(choosePerk(f, d.v, +d.l || 0)) progAfterChoice(f); };
ACTIONS.proglater = () => progAdvance();
ACTIONS.proglvlok = () => progAdvance();
ACTIONS.progperkopen = (el, d) => {
  const f = byId(d.fid); if(!f || !f.perkPend.length) return;
  if(!RT.progQ) RT.progQ = [];
  RT.progQ = RT.progQ.filter(q => !(q.fid === f.id && q.to === q.from));
  RT.progQ.unshift({ fid:f.id, from:f.level, to:f.level, gains:{}, rankTo:-1, fromPanel:true, shown:true });
  progRender();
};
ACTIONS.progresearch = (el, d) => { if(startResearch(d.v)){ openStaffPanel('morshed'); syncBars(); } };
ACTIONS.progbuild = (el, d) => { if(startBuild(d.v)){ openGatePanel('builders'); syncBars(); } };
ACTIONS.proghang4 = (el, d) => { if(hangFourth(d.v)) openStaffPanel('morshed'); };
ACTIONS.progmorshed = () => { closePanel(); openStaffPanel('morshed'); };

/* ---------------- level-ups wait for a quiet moment in the hall, then pause the day ---------------- */
HOOKS.frame.push(() => {
  if(!S || S.ending || RT.mode !== 'ludus') return;
  if(RT.modal){ if(myModalOpen()) fillPortraits(); return; }
  if(!RT.progQ || !RT.progQ.length || RT.drag) return;
  if(typeof Coach !== 'undefined' && Coach.active && Coach.mode === 'guide') return;
  progRender();
});

/* ---------------- alerts ---------------- */
try{
  Alerts.define({ id:'perk', test:() => null });   // the generic perk alert is replaced by prog-perk below
  Alerts.define({ id:'prog-perk', tier:'info', test:(s) => {
    const fs = (s && s.roster || []).filter(f => !f.dead && Array.isArray(f.perkPend) && f.perkPend.length);
    if(!fs.length) return null;
    return { label: fs.length === 1 ? `${fs[0].name} may choose a perk` : `${fs.length} men may choose a perk`,
      detail: fs.map(f => `${f.name} (level ${f.level})`).join(', '),
      fix: 'Open his sheet and choose his road.',
      fid: fs[0].id, jump: () => openFighterPanel(fs[0].id) };
  }});
}catch(e){ console.error('prog alerts:', e); }

/* ---------------- public API (the Prog namespace from 00-util.js) ---------------- */
RT.progQ = RT.progQ || [];
Object.assign(Prog, {
  awardXP, level:(f) => (f && f.level) || 1,
  rankOf:(f) => { const i = f ? (typeof f.rankIdx === 'number' ? f.rankIdx : rankIdxFor(f.level || 1)) : 0; return Object.assign({ idx:i, name:RANKS[i].n }, RANKS[i]); },
  hasPerk, perkActive:perkOn, taught, buildTier, blessSlots, houseRankIdx,
  xpFor:(level) => P().xpLevels[clamp((level|0) - 1, 0, P().maxLevel - 1)], xpInfo,
  startBuild, startResearch, choosePerk, ensure:ensureF, topDrills,
  RANKS, PERKS, TEACH, BUILD,
});

})();
