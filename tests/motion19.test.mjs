import assert from 'node:assert/strict';
import test from 'node:test';
import { launch } from './runtime-helper.mjs';

function hub(browser={}){
  const g=launch(new Map(),browser);
  g.newGame();g.finishIntro();g.closeDialogue();
  g.player.invuln=0;
  return g;
}

test('Impacts · réaction selon la masse, amortissement et disparition à la reprise',()=>{
  const g=hub(),p=g.player;
  const hit=mask=>{
    p.mask=mask;p.invuln=0;
    p.takeDamage(1,{x:p.x-30,y:p.y});
    assert.equal(p.impact.x,1);
    return p.impact.amplitude;
  };
  assert.ok(hit('anonyme')>hit('colosse'));
  g.mode='pause';g.update(.3);assert.equal(p.impact.age,0);
  g.mode='playing';p.update(.2);assert.equal(p.impact.age,.2);
  p.update(.15);assert.equal(p.impact,null);
  hit('garde');g.enterMap('hub');assert.equal(p.impact,null);
  g.reducedMotion=true;p.invuln=0;p.takeDamage(1,{x:p.x,y:p.y+20});
  assert.equal(p.impact,null);
});

test('Chocs et métamorphoses · le mouvement réduit laisse les dégâts et le geste intacts',()=>{
  const g=hub(),p=g.player;
  g.spawnEnemy('automaton',p.x+50,p.y);
  const a=g.enemies[0],hp=a.hp;
  a.takeDamage(1,-120,0);assert.equal(a.hp,hp-1);assert.equal(a.impact.x,-1);
  a.update(.4);assert.equal(a.impact,null);
  g.reducedMotion=true;a.takeDamage(1,-120,0);assert.equal(a.impact,null);
  g.reducedMotion=false;
  p.unlocked.push('garde','corneille','phalene','crapaud','colosse','horloger','spectre');
  for(const mask of p.unlocked){
    const was=p.mask;
    if(mask!=='anonyme')g.switchMask(mask);
    assert.equal(p.previousMask,was);
    for(const front of [true,false])for(const q of [0,.25,.5,.75,1])g.drawFacets(front,q);
  }
  g.forceMaskBreak();assert.equal(p.mask,'anonyme');assert.equal(p.previousMask,'spectre');
  g.drawFacets(true,.5);
});

test('Tissu · la course verticale remonte le bas de la cape puis la gravité le rappelle',()=>{
  const g=hub();
  g.updateCloth(.016);g.player.y-=8;g.updateCloth(.03);
  assert.ok(g.fabric.rise>0);
  for(let i=0;i<120;i++)g.updateCloth(.016);
  assert.ok(Math.abs(g.fabric.rise)<.001);
  g.reducedMotion=true;g.updateCloth(.016);assert.equal(g.fabric,null);
});

test('Diagnostic · fenêtre de 180 images, pause et changements de qualité',()=>{
  const g=hub();g.sampleFrame(1);g.sampleFrame(-1);
  assert.match(g.deviceSummary(),/Jouez/);
  for(let i=0;i<200;i++)g.sampleFrame(i<20?.27:.02);
  assert.equal(g.frameSample.times.length,180);assert.match(g.deviceSummary(),/50 i\/s.*20,0 ms/);
  g.mode='pause';g.sampleFrame(.08);assert.equal(g.frameSample.count,200);
  g.mode='playing';g.lit=true;g.lighting={level:'eco',budget(){}};
  g.sampleFrame(.04);assert.match(g.deviceSummary(),/léger · 1 images? · 25 i\/s/);
  g.enterMap('forest');assert.equal(g.frameSample,null);
});

test('Manette · retrait après utilisation, pause unique et API navigateur interdite',()=>{
  let pad=null,deny=false;
  const g=hub({navigator:{getGamepads(){
    if(deny)throw new Error('Permission indisponible');
    return [pad];
  }}});
  g.loop(10);assert.equal(g.mode,'playing');
  const controller={axes:[0,0],buttons:[]};pad=controller;g.loop(30);
  pad=null;g.loop(50);assert.equal(g.mode,'playing');
  controller.axes=[.9,0];pad=controller;g.loop(70);
  pad=null;g.loop(90);assert.equal(g.mode,'pause');
  g.mode='playing';deny=true;g.loop(110);assert.equal(g.mode,'playing');
});

test('Carillons · aucun bonus ni autosauvegarde après une défaite ou pendant la pause',()=>{
  const g=hub(),p=g.player;
  const b=g.bells[0];p.setPosition(b);
  g.strikeBell(b.x,b.y,10);
  let saves=0;g.saveGame=()=>saves++;
  for(const mode of ['pause','gameover','playing']){
    g.mode=mode;if(mode==='playing')p.hp=0;
    g.listenBell();assert.equal(g.bellLedger().notes,0);
  }
  assert.equal(saves,0);
});

test('Carnet du ciel · écoute libre sans récompense, sans attente et sans fuite entre cycles',()=>{
  const g=hub(),p=g.player;
  const b=g.bells[0];p.setPosition(b);
  g.strikeBell(b.x,b.y,10);g.listenBell();
  const start=[p.shards,g.state.worldTime,g.bellSummary()];
  g.mode='pause';g.openHours();g.openChimes();
  assert.equal(g.songButtons().length,7);assert.equal(g.songPage,0);
  g.playBell(1);assert.match(g.songNote,/Approchez/);
  g.playBell(0);assert.match(g.songNote,/indisponible/);
  for(let i=0;i<7;i++){g.playBell(5);g.render();g.syncAccessibility();}
  assert.equal(g.songPage,0);
  g.playBell(4);assert.equal(g.songPage,6);
  g.playBell(6);assert.equal(g.songPage,null);
  assert.deepEqual([p.shards,g.state.worldTime,g.bellSummary()],start);
  g.newGame();g.finishIntro();g.closeDialogue();assert.equal(g.heard('hub',0),false);
});
