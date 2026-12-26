import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const names=['Ysée','Baran','Lin','Quatre'];
const masks=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
const routes=[['city','forest'],['marsh','forge'],['city','archives'],['forge','palace']];
function start(storage=new Map()){
  const g=launch(storage);g.newGame();g.finishIntro();g.closeDialogue();
  return g;
}
function meet(g,i){
  const sign=g.map.entities.find(e=>e.id==='company');
  g.player.setPosition(sign);g.updateInteraction();
  assert.equal(g.lastInteract,sign);
  g.interact(sign);assert.equal(g.mode,'companions');
  g.browseCompany(i);g.render();g.companyAction(2);
  assert.equal(g.mode,'dialogue');assert.equal(g.dialogue.speaker,names[i]);
  g.closeDialogue();assert.equal(g.mode,'companions');
  g.companyAction(0);assert.equal(g.mode,'playing');
  assert.equal(g.activeCompanion(),i);
}
function visit(g,id){
  g.enterMap(id);
  if(g.dialogue)g.closeDialogue();
  const marker=g.map.entities.find(e=>e.pledge);
  assert.ok(marker,id);
  const p=g.player;
  assert.equal(g.collides(p,marker.x,marker.y),false,id);
  assert.equal(g.map.entities.filter(e=>e.tx===marker.tx&&e.ty===marker.ty).length,1,id);
  p.setPosition(marker);g.updateInteraction();
  assert.equal(g.lastInteract,marker);
  return marker;
}
function resume(storage){
  const g=launch(storage);g.continueGame();assert.equal(g.mode,'playing');return g;
}

for(const [i,name] of names.entries()){
  test('Compagnons · '+name+' · indices, décision différée, deux serments persistants et récompense unique',()=>{
    for(const choice of [1,2]){
      const storage=new Map();
      let g=start(storage);meet(g,i);
      g.player.unlocked=[...masks];
      assert.equal(g.companionBond(i).rank,1);
      const initial=g.progress().done;
      for(const [j,id] of routes[i].entries()){
        const marker=visit(g,id),step=g.companionBond(i).step;
        g.player.mask=step.mask==='anonyme'?'garde':'anonyme';
        g.interact(marker);assert.equal(g.mode,'dialogue');g.closeDialogue();
        assert.equal(g.companionBond(i).rank,j+1);
        g.player.mask=step.mask;
        g.interact(marker);assert.equal(g.mode,'dialogue');g.closeDialogue();
        assert.equal(g.map.entities.includes(marker),false);
        g.interact(marker);assert.equal(g.mode,'playing');
        g=resume(storage);
        assert.equal(g.activeCompanion(),i);assert.equal(g.companionBond(i).rank,j+2);
      }
      const oath=visit(g,'hub');
      g.interact(oath);assert.equal(g.mode,'choice');g.selectChoice(0);
      assert.equal(g.mode,'playing');assert.equal(g.companionBond(i).rank,3);
      g.interact(oath);g.saveGame(false);
      g=resume(storage);assert.equal(g.companionBond(i).rank,3);
      const again=visit(g,'hub'),before=g.player.shards;
      g.interact(again);g.saveGame(false);g.selectChoice(choice);
      assert.equal(g.mode,'dialogue');g.closeDialogue();
      assert.equal(g.player.shards,before+2);
      g.interact(again);assert.equal(g.player.shards,before+2);
      g=resume(storage);
      const bond=g.companionBond(i);
      assert.equal(bond.rank,4);assert.equal(bond.path,choice-1);
      assert.equal(g.progress().done,initial);assert.equal(g.progress().total,37);
      assert.equal(g.map.entities.some(e=>e.pledge),false);
      g.mode='pause';g.openCompanions();g.companyAction(1);
      assert.ok(g.dialogue.lines.includes(bond.next));
      g.closeDialogue();g.companyAction(0);assert.equal(g.mode,'pause');
    }
  });
}

test('Compagnons · équipe unique, rappel en route, pause, décès et mode solitaire',()=>{
  const storage=new Map(),g=start(storage);
  meet(g,0);meet(g,1);
  g.enterMap('city');g.closeDialogue();g.mode='pause';g.openCompanions();
  g.browseCompany(2);g.companyAction(2);assert.equal(g.activeCompanion(),1);
  assert.equal(g.companionBond(2).rank,0);
  g.browseCompany(0);g.companyAction(2);g.companyAction(0);
  assert.equal(g.mode,'pause');assert.equal(g.activeCompanion(),0);
  assert.equal(g.map.entities.filter(e=>e.pledge).length,1);
  g.activatePauseOption('REPRENDRE');
  for(let n=0;n<16;n++){g.player.x+=9;g.updateCompany(.04);}
  assert.ok(g.follower.x<g.player.x&&g.follower.x>g.map.spawn.x);
  g.player.invuln=0;g.player.takeDamage(999,null,true);
  g.restartArea();assert.equal(g.activeCompanion(),0);
  g.openCompanions();g.companyAction(2);g.companyAction(0);
  assert.equal(g.follower,null);assert.equal(g.map.entities.some(e=>e.pledge),false);
  const reloaded=resume(storage);
  assert.equal(reloaded.activeCompanion(),-1);assert.equal(reloaded.companionBond(0).rank,1);
});

function bonded(i,path){
  const g=start();meet(g,i);
  const key=g.companionBond(i).key;
  for(const s of ['1','2','path'+path])g.state.flags[key+s]=true;
  return g;
}

test('Compagnons · la flèche exige une cible éveillée, respecte l’arène et change avec le serment',()=>{
  for(const path of [0,1]){
    const g=bonded(0,path);g.enterMap('city');g.closeDialogue();
    const boss=g.enemies.find(e=>e.bossKind);
    g.enemies=[boss];g.player.x=g.map.bossArena.x-40;g.player.y=boss.y;
    g.bossActive=boss;g.updateCompany(.05);assert.equal(g.projectiles.length,0);
    const target=g.spawnEnemy('guard',g.player.x-120,g.player.y);
    g.updateCompany(.05);assert.equal(g.projectiles.length,0);
    target.alert=true;g.updateCompany(.05);
    const shot=g.projectiles.at(-1);
    assert.equal(shot.owner,'player');assert.equal(shot.pierce,path?0:1);assert.equal(shot.stun,path?.7:0);
    g.updateCompany(.05);assert.equal(g.projectiles.length,1);
    g.updateProjectiles(.25);assert.ok(target.hp<target.maxHp);
  }
});

test('Compagnons · le forgeron respecte les parades, les pièges, la recharge et le changement de partenaire',()=>{
  for(const path of [0,1]){
    const g=bonded(1,path),p=g.player;
    p.invuln=0;p.block=1;p.stability=30;p.dashCD=1;
    p.takeDamage(1,{x:p.x,y:p.y});assert.equal(g.state.allyWait,0);
    p.takeDamage(1,null,true);assert.equal(p.hp,7);assert.equal(g.state.allyWait,0);
    p.block=0;p.invuln=0;p.takeDamage(2,{x:p.x,y:p.y});
    assert.equal(p.hp,6);assert.equal(p.stability,path?30:45);assert.equal(p.dashCD,path?0:1);
    const delay=g.state.allyWait;assert.equal(delay,11);
    meet(g,0);assert.equal(g.state.allyWait,delay);
    g.mode='pause';g.update(.05);assert.equal(g.state.allyWait,delay);
  }
});

test('Compagnons · la relieuse rembourse un vrai don, sans récompenser une tentative à vide',()=>{
  for(const path of [0,1]){
    const g=bonded(2,path),p=g.player;
    p.hp=5;p.unlocked.push('garde');p.mask='garde';p.stability=0;
    p.power();assert.equal(p.stability,0);assert.equal(g.state.allyWait,0);
    p.stability=40;p.power();assert.equal(p.stability,path?48:36);assert.equal(p.hp,path?5:5.5);
    p.powerCD=0;p.power();assert.equal(p.stability,path?32:20);
  }
});

test('Compagnons · le corbeau laisse passer les tirs sortants et traite un seul projectile hostile',()=>{
  for(const path of [0,1]){
    const g=bonded(3,path),p=g.player;
    p.powerCD=1;
    for(const speed of [100,-100,-100])g.projectile({},p.x+50,p.y,speed,0,6,1,1);
    g.updateCompany(.05);
    const [out,shot,last]=g.projectiles;
    assert.equal(out.owner,'enemy');assert.equal(out.remove,false);
    assert.equal(last.owner,'enemy');assert.equal(last.remove,false);
    assert.equal(shot.remove,!!path);assert.equal(shot.owner,path?'enemy':'player');
    assert.equal(p.powerCD,path?0:1);assert.ok(g.state.allyWait>0);
  }
});

test('Compagnons · stockage saturé, reprise après réessai, délai conservé et ancienne sauvegarde',()=>{
  const storage=new Map(),g=start(storage);
  storage.set=()=>{throw Error('quota');};meet(g,1);
  assert.match(g.companyNote,/impossible/);
  assert.equal(resume(storage).activeCompanion(),-1);
  delete storage.set;
  g.player.invuln=0;g.player.takeDamage(2,{x:300,y:400});
  assert.ok(g.saveGame(false));assert.equal(resume(storage).state.allyWait,12);
  const key='veilbound_save_v2',data=JSON.parse(storage.get(key));
  delete data.allyWait;data.flags={};storage.set(key,JSON.stringify(data));
  const old=resume(storage);assert.equal(old.activeCompanion(),-1);assert.equal(old.state.allyWait,0);
  old.state.flags.finalDefeated=true;old.state.ending='libre';old.saveGame(false);
  meet(old,3);old.beginCycle(1);assert.equal(old.state.cycle,1);
  assert.equal(old.activeCompanion(),-1);assert.equal(old.companionBond(3).rank,0);
});
