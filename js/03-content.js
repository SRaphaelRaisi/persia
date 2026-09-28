'use strict';
/* ============================================================
   CONTENT — names, traits, rivals, events (all original copy)
   ============================================================ */
const C = {};
C.names=['Rostam','Sohrab','Bahram','Bizhan','Giv','Arash','Farhad','Babak','Shapur','Borzu','Garshasp','Sina','Dara','Hormoz','Faramarz','Tus','Zal','Sam','Qobad','Piruz','Khosrow','Manuchehr','Goudarz','Kaveh','Ardavan','Mehrab'];
C.epithets=['the Lion of Ray','Hammer of Susa','the Charkh-Dancer','Mountain of Mazandaran','Oak of Hagmatana','the Quiet Storm','the Unbent Bow','Wolf of the Passes'];
// every line below is what the fight core and the day actually do (js/09-arena.js, js/05-day.js, js/04-state.js)
C.traits={
  proud:{n:'Proud',d:'Strikes 15% harder while the crowd roars (above 60). Kept from the sand he sulks: −1 Del for every 3 days without a bout.'},
  gentle:{n:'Gentle Giant',d:'+2 Zur ceiling. Will not kill: a blow that would slay a man only knocks him senseless, and he will not strike one who kneels.'},
  hotblood:{n:'Hot-Blooded',d:'Strikes 18% harder in the first 10 seconds of a bout; after that his wind goes 40% faster.'},
  cunning:{n:'Cunning',d:'Better at disarming a foe who blocks him; rarely disarmed himself.'},
  ironjaw:{n:'Iron Jaw',d:'Never loses his blade to a heavy blow; a rope or a stunning blow holds him half as long, and blows knock him back half as far.'},
  glassbones:{n:'Glass Bones',d:'Wounds come easier (a third more often) and take two days longer to heal.'},
  darling:{n:"Crowd's Darling",d:'The crowd warms to him half again as fast — and a roaring crowd pays a richer purse.'},
  lionheart:{n:'Lion-Heart',d:'Never kneels, never flees: disarmed, he walks through the foe to his blade or fights on with his fists.'},
  coward:{n:'Faint-Heart',d:'Kneels to yield once he is below a third of his health, long before other men.'},
  oldwound:{n:'Old Wound',d:'On about one day in three the old pain aches: he moves and gets his wind back 15% slower in that bout.'},
  poet:{n:'Poet-Soul',d:'Keeps the house’s heart up: +1 Del for every man every 5 days.'},
  greedy:{n:'Greedy',d:'Claims a bigger share: he pockets a tenth of every purse he fights for.'}
};
C.blessings={
  bahram:{n:'Blessing of Bahram',d:'Yazata of Victory: all your fighters strike +15% harder.'},
  anahita:{n:"Anahita's Waters",d:'All healing in the house works twice as well.'},
  mithra:{n:"Mithra's Eye",d:'The crowd trusts your house: crowd love builds faster, purses +20%.'},
  rakhsh:{n:"Rakhsh's Heart",d:'Your fighters tire half as fast in the ring.'},
  zal:{n:"Zal's Counsel",d:'Training gains +35%.'},
  atar:{n:'Flame of Atar',d:'First blood each fight burns: bonus damage on the opening hit.'}
};
C.shouts={
  hit:['BEZAN!','KHOON!','HA!','AAAH!','BISHTAR!'],
  throwin:['Take this!','A blade for the brave!','Fight on!','Catch!'],
  mercy:['AMAN!','Mercy! Mercy!','Spare the brave!'],
  kill:['TAMOOM KON!','Finish it!','No mercy!']
};
C.rivalHouses=[
  {id:'blacklion', n:'Black Lion Zurkhaneh', boss:'Garsivaz', col:'#3A2B22', fighters:['Puladvand','Shervin','Kohzad','Tahmtan']},
  {id:'susa', n:'House of the River Gate (Susa)', boss:'Kadkhoda Mehrdad', col:'#2B4C8C', fighters:['Arvand','Shapur of Susa','Mehrab']},
  {id:'hagmatana', n:'Oak Hall of Hagmatana', boss:'Kadkhoda Arman', col:'#3F7044', fighters:['Vandad','Bahman of the Oak','Roshan']},
  {id:'parsa', n:'The Lion Stairs (Parsa)', boss:'Lord Artapan', col:'#7A3060', fighters:['Ardeshir','Farrokh','Vahuman']}
];
C.recruitKinds=[
  {k:'village', n:'Village strongman', cls:'pahlevan', price:[40,70], base:4, capB:3, story:['Carried a millstone uphill on a bet, then back down out of politeness.','Broke the plow, the yoke, and the village record in one afternoon.','The blacksmith of a town too small for such shoulders.']},
  {k:'hero', n:'Wandering fighter', cls:'pahlevan', price:[90,150], base:7, capB:1, story:['Walks like a story looking for its next chapter.','Left a champion face-down in Hagmatana and left before the prize.','Has a song already, in two provinces. One is even flattering.']},
  {k:'captive', n:'War captive (ransom)', cls:'pahlevan', price:[60,95], base:6, capB:2, story:['Taken at the border war. Eyes that count the days.','A soldier of the losing side, still standing straight.','Sold twice already. A third sale should be a homecoming.']},
  {k:'duelist', n:'Do-Tigh duelist', cls:'dotigh', price:[100,160], base:7, capB:2, story:['Dances with two shamshirs like they argue and he settles it.','They say he shaves with both hands at once.']},
  {k:'herdsman', n:'Kamandgir herdsman', cls:'kamandgir', price:[85,140], base:6, capB:2, story:['Ropes festival bulls for sport. Bulls have stopped attending.','His lasso has caught everything but a wife, he says.']},
  {k:'gada', n:'Wrestler of the spice road', cls:'pahlevan', price:[120,170], base:7, capB:2, story:['Came up the spice road swinging a mace like a temple bell.']}
];
C.events=[
 {id:'beggar', w:3, t:'An old man in a soldier’s ruined coat waits at the gate at dawn. He asks nothing; he only watches the training with wet eyes.',
  ch:[{l:'Feed him, let him watch from the sardam (-1 food)', eff:{food:-1, farr:2}, r:'He grips your wrist at the door: "This house still remembers." Word of it travels.'},
      {l:'The gate is for athletes', eff:{farr:-1}, r:'He leaves without a word. The meels feel heavier that day.'}]},
 {id:'salt', w:2, when:s=>!s.flags.saltFriend, t:'A dusty traveler asks to share bread and salt. To share salt, the old law says, binds loyalty between strangers.',
  ch:[{l:'Break bread, share salt (-1 food)', eff:{food:-1}, run:()=>{S.flags.saltFriend=true;}, r:'"Salt remembers," he says at the door. "So do I." You feel you will see him again.'},
      {l:'The table is full tonight', eff:{}, r:'He nods and walks into the dusk. The bread tastes ordinary.'}]},
 {id:'steel', w:2, t:'A merchant with a fast smile offers fine steel at a third the bazaar price. The Satrap’s brand has been filed off. Mostly.',
  ch:[{l:'Buy it cheap (-15 darics)', eff:{darics:-15, satrap:-6}, run:()=>{S.flags.cheapSteel=true;}, r:'Kaveh works it without comment, angrily. Stolen steel rings wrong, he says. (Gear upgrades are half price for 10 days.)'},
      {l:'Warn him off', eff:{satrap:3}, r:'A week later the Satrap’s men take him at the gate — with someone else’s name in his mouth, thank the fires.'}]},
 {id:'plague', w:1, t:'A fever is walking the caravan roads, and now two of your men wake with burning brows. The quarter watches your door.',
  ch:[{l:'Quarantine and pay full rate (-25 darics)', eff:{darics:-25, farr:2}, r:'A hard week of broth and boiled linen, and the fever passes without taking anyone.'},
      {l:'Work through it', run:()=>{S.roster.forEach(f=>{ if(!f.dead) f.hp=Math.max(8,f.hp-18); });}, r:'The house grinds through grey days. Everyone is weaker for it.'}]},
 {id:'quarrel', w:2, need:2, t:c=>`${c.a.name} and ${c.b.name} have stopped speaking and started circling. Something about a borrowed belt, or an unborrowed insult.`,
  ch:[{l:'Let them wrestle it out, with rules', run:c=>{c.a.stats.fan=Math.min(c.a.caps.fan,c.a.stats.fan+0.5); c.b.stats.fan=Math.min(c.b.caps.fan,c.b.stats.fan+0.5);}, r:'An hour of honest koshti and the grudge sweats out of them. They leave the pit arm in arm, filthy and friends.'},
      {l:'Kitchen duty for both', run:c=>{c.a.stats.del=Math.max(1,c.a.stats.del-1); c.b.stats.del=Math.max(1,c.b.stats.del-1);}, r:'They scrub pots in furious silence. The quarrel goes underground, where quarrels grow.'}]},
 {id:'love', w:2, need:1, t:c=>`${c.a.name} has been seen buying pomegranates, combing his beard, and losing count of shena. The signs are unmistakable.`,
  ch:[{l:'Bless it. Strong hearts train harder', run:c=>{c.a.stats.del=Math.min(20,c.a.stats.del+3);}, r:'He floats through training like a feather with shoulders.'},
      {l:'Forbid distractions', run:c=>{c.a.stats.del=Math.max(1,c.a.stats.del-2);}, r:'Discipline holds. Something else doesn’t.'}]},
 {id:'vizier', w:2, when:s=>s.day>10, t:'A letter arrives by a servant who was never here. The Grand Vizier observes that your next pit opponent could be persuaded to fall early. The house would merely owe a small future kindness.',
  ch:[{l:'Accept the arrangement (+40 darics)', eff:{darics:40, farr:-4}, run:()=>{S.flags.vizierDebt=(S.flags.vizierDebt||0)+1; S.flags.fixedPit=true;}, r:'The coin is heavy and the paper burns blue. Somewhere, a ledger gains a line with your name on it.'},
      {l:'Burn the letter', eff:{farr:2}, r:'The brazier takes it. You sleep well, and poorer.'}]},
 {id:'vizcollect', w:2, when:s=>(s.flags.vizierDebt||0)>0, t:'The Vizier’s servant returns, all silk and patience. The kindness is due: your best fighter sits out the next games, "resting."',
  ch:[{l:'Comply. A debt is a debt', run:()=>{S.flags.vizierDebt--; const f=S.roster.filter(x=>!x.dead).sort((a,b)=>fpow(b)-fpow(a))[0]; if(f){f.benched=S.day+6;} }, r:'Your champion "rests." The Vizier’s ledger closes one line. The Morshed drums a little flatter.'},
      {l:'Refuse him', eff:{farr:-6, satrap:-8}, run:()=>{S.flags.vizierDebt--;}, r:'The promised scandal duly arrives, wearing borrowed facts. It costs — and it ends.'}]},
 {id:'blpoach', w:2, need:1, t:c=>`Garsivaz of the Black Lion has made ${c.a.name} a quiet offer: double share, a private room, a new belt of red leather.`,
  ch:[{l:'Swear public brotherhood before the house', eff:{farr:2}, run:c=>{c.a.stats.del=Math.min(20,c.a.stats.del+3);}, r:'Salt, bread, drum. Garsivaz’s gold suddenly looks very small and very yellow.'},
      {l:'Raise his share (-20 darics)', eff:{darics:-20}, run:c=>{c.a.stats.del=Math.min(20,c.a.stats.del+1);}, r:'Coin answers coin. It works — until it doesn’t.'},
      {l:'Let him choose', run:c=>{ if(c.a.stats.del<8){ c.a.poached=true; } }, r:c=>c.a.poached?`${c.a.name} looks at the floor, and is gone by morning.`:`${c.a.name} laughs and throws the red belt in the fire.`}]},
 {id:'blpoison', w:1, when:s=>s.day>20, t:'The Ashpaz catches a kitchen boy — not yours — over the stew pot with a paper twist of grey powder. He bolts. The smell of Black Lion coin hangs in the air.',
  ch:[{l:'Throw out the stew (-4 food)', eff:{food:-4}, r:'Hungry but unpoisoned. The kitchen is now guarded like a fortress with one tower.'},
      {l:'Serve it to the pigeons of their message-loft', eff:{farr:-2}, r:'Petty? Yes. Satisfying? The Ashpaz whistles for a week.'}]},
 {id:'satrapdem', w:2, when:s=>s.day>6, t:'A palace runner, out of breath: the Satrap entertains cousins tonight and requires an exhibition of koshti at the palace. Tonight. For his glory.',
  ch:[{l:'Send your fittest (+25 darics, fighter tired)', eff:{darics:25, satrap:8}, run:()=>{const f=S.roster.filter(x=>!x.dead&&x.hp>30).sort((a,b)=>fpow(b)-fpow(a))[0]; if(f) f.hp=Math.max(20,f.hp-15);}, r:'Your fighter sweats for an hour while fat men point with skewers. The Satrap remembers obedience.'},
      {l:'Decline with apologies', eff:{satrap:-8}, r:'The apology is accepted the way a cat accepts a bath.'}]},
 {id:'huma', w:1, need:1, t:c=>`A great bird crosses the sun, and for one breath its shadow rests on ${c.a.name}. Everyone has heard what the Huma’s shadow means.`,
  ch:[{l:'A blessing! Let the house feast on it', eff:{farr:4}, run:c=>{c.a.stats.del=Math.min(20,c.a.stats.del+2); c.a.fame+=3;}, r:'Fortune, the old wives say, has chosen its perch.'}]},
 {id:'wedding', w:1, t:'The baker’s daughter marries the coppersmith’s son, and the whole quarter is invited — including, pointedly, the famous house of strength.',
  ch:[{l:'Attend and let the fighters dance', eff:{farr:2, food:1}, run:()=>{S.roster.forEach(f=>{if(!f.dead)f.stats.del=Math.min(20,f.stats.del+2);});}, r:'Your fighters dance like falling boulders and are adored for it. You come home with cake.'},
      {l:'Send a gift (-5 darics)', eff:{darics:-5}, r:'The gift is admired. The dancing, you hear, suffered for your absence.'}]},
 {id:'dice', w:2, need:1, t:c=>`${c.a.name} owes the dice-house eleven darics, and the dice-house employs men whose knuckles have knuckles.`,
  ch:[{l:'Pay it (-11 darics)', eff:{darics:-11}, r:'Settled quietly. The lecture from the Morshed costs extra, in dignity.'},
      {l:'Let him face it', run:c=>{ if(RC(.5)){ wound(c.a, 10+RI(0,10)); } else { c.a.stats.del=Math.min(20,c.a.stats.del+1);} }, r:c=>c.a.wound>0?'The knuckle-men collect in bruises.':'He talks his way out and comes home grinning, having won back the debt at dice. You decide not to ask.'}]},
 {id:'oldchamp', w:1, t:'A grey-bearded mountain of a man stops at the gate: a champion of the founder’s generation, passing through with caravan guards half his age and half his size.',
  ch:[{l:'A feast for the old lion (-10 darics, -2 food)', eff:{darics:-10, food:-2, farr:2}, run:()=>{S.roster.forEach(f=>{if(!f.dead)f.stats.fan=Math.min(f.caps.fan,f.stats.fan+0.6);});}, r:'He weeps once at the founder’s name and teaches your fighters three throws that are in no book.'},
      {l:'A respectful salute', eff:{farr:1}, r:'He bangs a fist to his chest and walks on toward Susa, or legend.'}]},
 {id:'roman', w:1, when:s=>!s.flags.romanWink, t:'A traveling trainer of fighters from the far western empire tours your yard with a critical eye and an unimpressed mustache.',
  ch:[{l:'Show him the gowd', eff:{farr:1}, run:()=>{S.flags.romanWink=true;}, r:'He watches the meels and the koshti and grudgingly nods. "Not bad. Though back home, the finest school of fighters is run by a woman, you know." He says it like a challenge. You take it as one.'},
      {l:'Let him wander', run:()=>{S.flags.romanWink=true;}, r:'He leaves muttering comparative observations about sand quality.'}]},
 {id:'taxman', w:1, when:s=>s.day>12, t:'A tax assessor arrives unannounced with an abacus and the expression of a man who enjoys it.',
  ch:[{l:'Open the books honestly (-10 darics)', eff:{darics:-10, satrap:5}, r:'He finds a small arrear, collects it, and leaves almost disappointed. The Satrap hears of clean books.'},
      {l:'A gift might shorten the visit (-20 darics)', eff:{darics:-20}, r:'The abacus clicks twice and closes. Some sums are rounder than others.'}]},
 {id:'ringdove', w:1, when:s=>!s.flags.ringdove, t:'The bazaar pet-seller stands at your gate with a basket. "Utterly useless," he admits. "Sings nicely. Calms... things." Five darics.',
  ch:[{l:'Buy the ringdove (-5 darics)', eff:{darics:-5}, run:()=>{S.flags.ringdove=true;}, r:'It settles into a basket by the gowd and sings at odd hours. The fighters pretend not to like it. (+1 Del to everyone, somehow.)'},
      {l:'Wave him off', eff:{}, r:'He shrugs and carries his useless wonder elsewhere.'}]},
 {id:'sandstorm', w:1, t:'A sandstorm sits down on Ray like a tired god. Three days of grit in the teeth and lamps at noon.',
  ch:[{l:'Seal the house and mend gear', run:()=>{S.flags.gearMended=true; S.roster.forEach(f=>f.wcond=100);}, r:'Needles, oil, and whetstones by lamplight. Every blade sharp, every strap tight.'},
      {l:'Train in the storm', run:()=>{S.roster.forEach(f=>{if(!f.dead){f.stats.tab=Math.min(f.caps.tab,f.stats.tab+0.5); if(RC(.2)) wound(f,8);}});}, r:'Madness, says the Hakim. Endurance, says the Morshed. They are both right.'}]}
];
