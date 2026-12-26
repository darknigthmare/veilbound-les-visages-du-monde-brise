import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const faces=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
function start(storage=new Map()){
  const g=launch(storage);
  g.newGame();g.finishIntro();g.closeDialogue();
  g.player.unlocked=[...faces];
  return g;
}

function wear(g,row,value){
  g.openLoom();
  g.browseLoom(row,0);
  assert.ok(g.loomChoices(row).includes(value));
  for(let n=0;n<10&&g.loomInfo().value!==value;n++)g.browseLoom(row,1);
  assert.equal(g.loomInfo().value,value);
  g.equipLoom();g.leaveLoom();g.activatePauseOption('REPRENDRE');
}

test('28 duos, 56 ordres de frappe, un seul supplément de stabilité et aucun doublon',()=>{
  const g=start(),p=g.player;
  const discoveries=()=>Object.keys(g.state.flags).filter(key=>key.startsWith('style_duo_'));
  const names=new Set();
  for(let face=0;face<8;face++)for(let other=0;other<8;other++){
    if(face===other)continue;
    p.mask=faces[face];p.setPosition(g.map.spawn);p.stability=100;
    p.attackCD=p.dashTimer=p.powerCD=p.duoCD=0;
    wear(g,1,other+1);
    assert.equal(p.partner(),faces[other]);
    names.add(g.loomItem(1,other+1)[1].split(' · ')[0]);
    p.power();
    const before=p.stability;
    assert.equal(p.duoTime,2.4);
    if(p.dashTimer>0){p.attack();assert.equal(p.duoTime,2.4);p.dashTimer=0;}
    p.attack();
    assert.equal(p.stability,before-12);
    assert.equal(p.duoCD,5);
    assert.equal(p.duoTime,0);
    p.attackCD=0;p.attack();
    assert.equal(p.stability,before-12);
    p.powerCD=0;p.power();
    assert.equal(p.duoTime,0);
    g.clearWorldFX();
  }
  assert.equal(discoveries().length,28);
  assert.equal(names.size,28);
});

test('la parade réfléchit les tirs, les aiguilles franchissent les ennemis et le poison atteint sa cible',()=>{
  const g=start(),p=g.player;
  p.mask='garde';wear(g,1,1);
  g.projectile(null,p.x+70,p.y,-100,0,9,3,1);
  g.projectile(null,p.x+220,p.y,-100,0,9,3,1);
  p.power();p.attack();
  assert.equal(g.projectiles[0].owner,'player');
  assert.equal(g.projectiles[0].vx,100);
  assert.equal(g.projectiles[0].damage,1.5);
  assert.equal(g.projectiles[1].owner,'enemy');
  g.clearWorldFX();
  p.mask='garde';wear(g,1,4);
  // Quitter la ligne des murs de l’Atelier pour le tir horizontal.
  p.y-=100;
  p.attackCD=p.powerCD=p.duoCD=0;
  const a=g.spawnEnemy('guard',p.x+95,p.y),b=g.spawnEnemy('guard',p.x+155,p.y);
  p.power();p.attack();g.updateProjectiles(.4);
  assert.ok(a.stun>0&&b.stun>0);
  p.mask='corneille';wear(g,1,5);
  p.attackCD=p.powerCD=p.duoCD=0;
  p.power();p.dashTimer=0;p.attack();
  assert.ok(a.poison>0);
  assert.equal(p.dashCD,0);
});

test('un duo n’agit pas hors arène et ne déverrouille aucun seuil par procuration',()=>{
  const g=start(),p=g.player;
  g.enterMap('city');g.closeDialogue();
  const boss=g.enemies.find(e=>e.bossKind);
  p.mask='garde';wear(g,1,7);
  const a=g.map.bossArena;
  p.setPosition({x:a.x-38,y:boss.y});boss.x=a.x+boss.r;
  assert.equal(g.playerInsideBossArena(),false);
  p.power();p.attack();
  assert.equal(boss.hp,boss.maxHp);
  assert.equal(boss.frozen,0);
  assert.equal(g.tileSolid('~',p),true);
  assert.equal(g.tileSolid('S',p),true);
  assert.equal(g.tileSolid('C',p,true),true);
});

test('aucune amorce sans budget, après expiration, rupture, autre masque ou changement de région',()=>{
  const g=start(),p=g.player;
  p.mask='garde';wear(g,1,3);
  p.stability=22;p.power();
  assert.equal(p.stability,6);assert.ok(p.block>0);assert.equal(p.duoTime,0);
  function prime(){
    p.mask='garde';p.powerCD=p.maskLock=p.attackCD=0;p.stability=100;p.power();
    assert.ok(p.duoTime>0);
  }
  prime();p.update(2.5);assert.equal(p.duoTime,0);
  prime();p.stability=7;p.attack();assert.equal(p.stability,7);assert.equal(p.duoTime,0);
  prime();g.forceMaskBreak();assert.equal(p.duoTime,0);
  prime();g.switchMask('anonyme');assert.equal(p.duoTime,0);
  prime();g.enterMap('forest');assert.equal(p.duoTime,0);
});

test('l’aperçu ne modifie aucun visage et les cinq choix persistent indépendamment',()=>{
  const storage=new Map(),g=start(storage),p=g.player;
  p.mask='garde';p.upgrades.garde=true;g.state.flags.vault_city=true;
  g.mode='pause';g.activatePauseOption('ÉQUIPEMENT');
  assert.equal(g.mode,'loom');g.browseLoom(1,1);g.render();g.syncAccessibility();
  assert.equal(g.loomInfo().value,1);assert.equal(p.partner(),null);
  g.leaveLoom();assert.equal(g.mode,'pause');assert.equal(p.partner(),null);
  g.activatePauseOption('REPRENDRE');
  for(const [row,value] of [[1,1],[2,4],[3,3],[4,1],[5,1]])wear(g,row,value);
  assert.deepEqual([...g.worn('garde')],[1,1,4,3,1,1]);
  assert.deepEqual([...g.worn('corneille')],[2,0,0,0,0,0]);
  p.power();g.saveGame(false);
  const h=launch(storage);h.continueGame();
  assert.deepEqual([...h.worn('garde')],[1,1,4,3,1,1]);
  assert.equal(h.player.duoTime,0);assert.equal(h.player.duoCD,0);
  wear(h,3,0);assert.equal(h.worn('garde')[3],0);
  assert.equal(h.worn('garde')[2],4);
});

test('verrous cosmétiques, habillement de départ et données altérées',()=>{
  const g=start(),p=g.player;
  p.unlocked=['anonyme'];
  g.openLoom();assert.deepEqual([...g.loomChoices(1)],[0]);
  g.state.flags.style_0_2_8=true;g.state.flags.style_0_1_1=true;g.state.flags.style_0_4_77=true;
  assert.equal(p.brooch,0);assert.equal(p.partner(),null);assert.equal(g.worn('anonyme')[4],0);
  for(const [row,value] of [[3,2],[3,3],[3,4],[4,2],[4,3],[5,1]]){
    wear(g,row,value);
    assert.equal(g.worn('anonyme')[row],0);
  }
  wear(g,3,1);assert.equal(g.worn('anonyme')[3],1);
  g.state.flags.vault_marsh=true;wear(g,3,3);assert.equal(g.worn('anonyme')[3],3);
  Object.assign(g.state.flags,{style_duo_01:true,style_duo_12:true,style_duo_34:true});
  wear(g,4,2);assert.equal(g.worn('anonyme')[4],2);
  g.state.flags.house13_private=true;wear(g,4,3);assert.equal(g.worn('anonyme')[4],3);
});

test('les huit broches ont des effets distincts et ne s’additionnent pas',()=>{
  const g=start(),p=g.player;
  p.mask='garde';wear(g,1,1);const normal=p.speed();
  wear(g,2,1);assert.equal(p.speed(),normal*1.08);
  wear(g,2,2);assert.equal(p.speed(),normal);p.invuln=0;p.takeDamage(1);
  assert.equal(p.stability,96);
  wear(g,2,3);p.startDash();assert.equal(p.dashCD,.85*.8);p.dashTimer=0;
  wear(g,2,4);p.power();assert.equal(p.duoTime,4);
  wear(g,2,5);assert.equal(p.duoTime,0);p.poison=3;p.poisonTick=9;p.update(.25);assert.equal(p.poison,2.5);
  wear(g,2,6);assert.equal(p.damageMultiplier(),1.1);
  wear(g,2,7);p.powerCD=0;p.power();p.attack();assert.equal(p.duoCD,4);
  wear(g,2,8);p.attackCD=p.powerCD=p.duoCD=0;p.power();const before=p.stability;p.attack();
  assert.equal(p.stability,before-8);assert.equal(p.duoCD,5);
});
