import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const key='veilbound_save_v2';
const slot=n=>n?key+'_cycle_'+n:key;
const cursor='veilbound_cycle_v2';
const route=['city','forest','marsh','forge','archives','palace'];
const masks=['garde','phalene','crapaud','colosse','spectre','horloger'];
const faces=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];

function completed(storage,ending='libre'){
  const g=launch(storage);
  g.newGame();
  g.finishIntro();
  g.closeDialogue();
  g.player.unlocked=[...faces];
  g.player.upgrades={garde:true,corneille:true};
  g.player.shards=29;
  Object.assign(g.state.flags,{style_cendre:true,house13_private:true,finalDefeated:true});
  for(const id of route.slice(0,5))g.state.flags['boss_'+id]=true;
  g.state.ending=ending;
  g.saveGame(false);
  return g;
}

function begin(storage,n=1){
  const g=launch(storage);
  g.activateTitle('NOUVELLE PARTIE +');
  g.selectCycle(n);
  assert.equal(g.mode,'choice');
  g.selectChoice(1);
  assert.equal(g.state.cycle,n);
  assert.equal(g.mode,'dialogue');
  g.closeDialogue();
  return g;
}

test('Éclipses · une conclusion validée déverrouille le premier emplacement, le titre permet d’annuler',()=>{
  const storage=new Map(),g=launch(storage);
  g.newGame();
  g.finishIntro();
  g.closeDialogue();
  g.state.flags.finalDefeated=true;
  g.saveGame(false);
  assert.ok(!g.titleOptions().includes('NOUVELLE PARTIE +'));
  g.openCycles();
  g.selectCycle(1);
  assert.equal(g.mode,'cycles');
  assert.equal(storage.has(slot(1)),false);
  g.state.ending='libre';
  g.saveGame(false);
  const title=launch(storage);
  assert.equal(title.titleOptions()[1],'NOUVELLE PARTIE +');
  title.activateTitle('NOUVELLE PARTIE +');
  assert.equal(title.cycleIndex,1);
  title.update(.016);title.render();
  assert.equal(title.cycleRects.length,5);
  title.selectCycle(2);
  assert.equal(title.mode,'cycles');
  title.selectCycle(1);
  assert.equal(title.mode,'choice');
  title.selectChoice(0);
  assert.equal(title.mode,'cycles');
  title.selectCycle(4);
  assert.equal(title.mode,'title');
  assert.equal(storage.has(slot(1)),false);
});

test('Éclipses · l’héritage attend le masque, les décisions et les 37 étapes restent séparées',()=>{
  const storage=new Map();
  completed(storage,'gardien');
  const campaign=storage.get(key),backup=storage.get(key+'_backup');
  const g=begin(storage);
  assert.equal(g.state.flags.origin_gardien,true);
  assert.equal(g.state.flags.house13_private,undefined);
  assert.equal(g.state.flags.style_cendre,true);
  assert.equal(g.player.maxHp,10);
  assert.equal(g.player.shards,5);
  assert.equal(g.progress().done,0);
  assert.equal(g.progress().total,37);
  assert.equal(g.nodeUnlocked('forest'),false);
  assert.equal(g.player.upgraded('garde'),false);
  g.enterMap('city');g.closeDialogue();
  g.unlockMask('garde');g.acceptMaskUnlock();
  assert.equal(g.player.upgraded('garde'),true);
  g.player.invuln=0;
  g.player.takeDamage(999,null,true);
  assert.equal(g.mode,'gameover');
  g.restartArea();
  assert.equal(g.state.deaths,1);
  assert.equal(g.state.cycle,1);
  const resumed=launch(storage);
  resumed.continueGame();
  assert.equal(resumed.player.upgraded('garde'),true);
  assert.equal(resumed.map.id,'city');
  resumed.activatePauseOption('QUITTER AU TITRE');
  assert.equal(resumed.mode,'title');
  assert.equal(storage.get(key),campaign);
  assert.equal(storage.get(key+'_backup'),backup);
  const echo=storage.get(slot(1));
  resumed.openCycles();resumed.selectCycle(0);
  assert.equal(resumed.state.ending,'gardien');
  assert.equal(resumed.player.shards,29);
  assert.equal(resumed.state.flags.house13_private,true);
  assert.equal(resumed.state.cycle,0);
  assert.equal(storage.get(slot(1)),echo);
  assert.equal(storage.get(cursor),'0');
  resumed.newGame();
  assert.equal(storage.get(slot(1)),echo);
  const fresh=launch(storage);
  fresh.openCycles();fresh.selectCycle(1);
  assert.equal(fresh.state.deaths,1);
  assert.equal(fresh.map.id,'city');
});

test('Éclipses · quota saturé, annulation et refus de remplacer une sauvegarde concurrente',()=>{
  const storage=new Map();
  completed(storage);
  const original=storage.get(key);
  const g=launch(storage);
  g.openCycles();g.selectCycle(1);
  storage.set=()=>{throw new Error('quota');};
  g.selectChoice(1);
  assert.equal(g.mode,'cycles');
  assert.match(g.cycleNote,/stockage/);
  assert.equal(g.map,null);
  assert.equal(g.activeCycle,0);
  assert.equal(storage.get(key),original);
  delete storage.set;
  g.selectCycle(1);
  const other=begin(storage);
  other.player.shards=155;other.saveGame(false);
  const before=storage.get(slot(1));
  g.selectChoice(1);
  assert.equal(g.mode,'cycles');
  assert.equal(storage.get(slot(1)),before);
  assert.equal(storage.get(key),original);
});

test('Éclipses · une copie corrompue ne contamine aucun autre emplacement',()=>{
  const storage=new Map();
  completed(storage);
  const g=begin(storage);
  g.player.shards=32;g.saveGame(false);
  g.player.shards=41;g.saveGame(false);
  const original=storage.get(key);
  storage.set(slot(1),original);
  const recovered=launch(storage);
  recovered.continueGame();
  assert.equal(recovered.state.cycle,1);
  assert.equal(recovered.player.shards,32);
  assert.equal(storage.get(key),original);
  storage.set(slot(1),'?');
  storage.set(slot(1)+'_backup','?');
  const safe=launch(storage);
  safe.continueGame();
  assert.equal(safe.state.cycle,0);
  assert.equal(safe.state.ending,'libre');
  safe.openCycles();safe.selectCycle(1);safe.selectChoice(1);
  assert.equal(safe.mode,'cycles');
  assert.equal(storage.get(slot(1)),'?');
  assert.equal(storage.get(key),original);
});

test('Éclipses · six fils accessibles après victoire, indice et récompense uniques, dernière couture au miroir',()=>{
  const storage=new Map();
  completed(storage);
  const g=begin(storage);
  const initial=g.player.maxStability;
  for(const [i,id] of route.entries()){
    g.enterMap(id);g.closeDialogue();
    assert.equal(g.map.entities.some(e=>e.eclipse),false);
    for(const shrine of g.map.entities.filter(e=>e.type==='shrine')){
      g.interact(shrine);g.acceptMaskUnlock();
    }
    const boss=g.enemies.find(e=>e.bossKind);
    g.player.setPosition(boss);
    boss.takeDamage(boss.hp);
    g.render();
    g.updateVictory(2);g.continueVictory();
    if(g.mode==='maskUnlock')g.acceptMaskUnlock();
    if(id==='palace'){
      assert.equal(g.mode,'choice');
      g.selectChoice(2);g.returnFromEnding();
    }
    g.enterMap(id);g.closeDialogue();
    const e=g.map.entities.find(e=>e.eclipse);
    assert.ok(e,id);
    g.player.setPosition(e);g.switchMask('anonyme');
    assert.equal(g.collides(g.player,e.x,e.y),false,id);
    g.updateInteraction();
    assert.equal(g.lastInteract,e,id);
    g.interact(e);g.closeDialogue();
    assert.equal(g.eclipseProgress().done,i);
    g.switchMask(masks[i]);
    assert.equal(g.player.mask,masks[i]);
    g.interact(e);g.closeDialogue();
    g.interact(e);g.closeDialogue();
    assert.equal(g.eclipseProgress().done,i+1);
    assert.equal(g.player.maxStability,initial+3*(i+1));
  }
  const continued=launch(storage);
  continued.continueGame();
  assert.equal(continued.eclipseProgress().done,6);
  continued.enterMap('hub');
  const mirror=continued.map.entities.find(e=>e.type==='savepoint');
  continued.player.setPosition(mirror);
  const before=continued.player.maxHp;
  continued.interact(mirror);
  assert.equal(continued.mode,'dialogue');
  assert.equal(continued.state.flags.eclipse_bound,true);
  continued.closeDialogue();continued.interact(mirror);
  assert.equal(continued.player.maxHp,before+2);
  const reload=launch(storage);reload.continueGame();
  assert.equal(reload.player.maxHp,before+2);
  assert.equal(reload.state.flags.eclipse_bound,true);
  assert.equal(reload.state.ending,'gardien');
  assert.equal(reload.progress().total,37);
});

test('Éclipses · le dernier rituel de chaque gardien laisse une issue à pied à l’Anonyme',()=>{
  const storage=new Map();
  completed(storage);
  for(let n=1;n<=3;n++){
    const g=begin(storage,n);
    for(const id of route){
      g.enterMap(id);g.closeDialogue();
      const p=g.player,b=g.enemies.find(e=>e.bossKind),a=g.map.bossArena;
      b.x=a.x+a.w/2;b.y=a.y+a.h/2;
      p.setPosition({x:b.x,y:b.y+140});
      b.update(.01);g.updateBossIntro(3);p.invuln=0;
      b.takeDamage(.7*b.maxHp);b.update(1.3);
      let extra=0;
      for(let f=0;f<450&&b.rite;f++){
        const d=p.speed()/60;
        const {step,eclipse}=b.rite;
        if(eclipse){
          // Sortir de la cible supplémentaire en moins d’une seconde.
          if(extra++<30){
            if(id==='city')g.moveActor(p,-d,0);
            else if(id==='palace')g.moveActor(p,d,0);
            else g.moveActor(p,0,d);
          }
        }else if(id==='city'){
          if(f<24)g.moveActor(p,d,0);
          else if(step===2&&f<70)g.moveActor(p,0,d);
        }else{
          const east=id==='forest'?step===1:step===2&&(id==='archives'||id==='marsh');
          g.moveActor(p,east?d:0,east?0:-d);
        }
        b.update(1/60);
        g.updateProjectiles(1/60);
        g.updateWarnings(1/60);
      }
      assert.equal(b.rite,null);
      assert.ok(extra>0);
      assert.equal(p.hp,p.maxHp,id+' '+n);
      assert.equal(g.mode,'playing');
    }
    g.state.flags.finalDefeated=true;
    g.state.ending='gardien';g.saveGame(false);
  }
});

test('Éclipses · trois niveaux bornés, chaque dernière phase déclenche puis libère son rituel propre',()=>{
  const storage=new Map();
  completed(storage);
  const first=[];
  for(let n=1;n<=3;n++){
    const g=begin(storage,n);
    for(const [index,id] of route.entries()){
      g.enterMap(id);g.closeDialogue();
      const boss=g.enemies.find(e=>e.bossKind);
      const base=[38,44,50,58,66,92][index];
      assert.ok(Math.abs(boss.maxHp-base*(1+n*.12))<.001);
      assert.ok(boss.maxHp<base*1.37);
      g.player.setPosition({x:boss.x,y:boss.y+140});
      boss.update(.01);g.updateBossIntro(3);
      g.player.invuln=40;
      boss.takeDamage(.7*boss.maxHp);
      boss.update(1.3);
      assert.equal(boss.form,3);
      assert.equal(boss.patternsLeft,4-n);
      for(let f=0;f<360&&!boss.rite?.eclipse;f++){
        boss.update(1/60);
        g.updateWarnings(1/60);
      }
      assert.equal(boss.rite?.eclipse,true,id);
      assert.ok(g.warnings.length>0,id);
      assert.ok(g.warnings.every(w=>w.max>=.8&&w.source===boss));
      if(n===1)first.push(boss.guardian.forms[2]);
      g.render();
      boss.cancelAttack();
      assert.equal(g.warnings.length,0);
      assert.equal(boss.rite,null);
    }
    g.state.flags.finalDefeated=true;
    g.state.ending='sans_masque';g.saveGame(false);
  }
  assert.equal(new Set(first).size,6);
  const g=launch(storage);
  g.openCycles();
  assert.equal(g.cycleIndex,3);
  assert.equal(g.cycleSlots.length,4);
  assert.equal(g.cycleSlots.filter(Boolean).length,4);
  g.beginCycle(4);
  assert.equal(storage.has(slot(4)),false);
  assert.equal(g.mode,'cycles');
});
