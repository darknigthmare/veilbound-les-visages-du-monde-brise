import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

function hub(opts){
  const g=launch(new Map(),opts);
  g.newGame();g.finishIntro();g.closeDialogue();
  return g;
}

test('Portraits · quatre voix, lecture PCM, ponctuation, clignement et résolution sans mouvement',()=>{
  const g=hub();
  for(let i=0;i<4;i++){
    g.companyIndex=i;const c=g.companionInfo().c;
    g.voice.speaking=()=>true;
    g.voice.elapsed=.1;
    assert.equal(g.expressionRow(i,c.intro),1);
    g.voice.speaking=()=>false;
    assert.equal(g.expressionRow(i,c.intro),0);
    g.voice.speaking=()=>null;
    g.voice.elapsed=3.72-i*.31;
    assert.equal(g.expressionRow(i,c.intro),2);
    g.voice.elapsed=.19;
    assert.equal(g.expressionRow(i,'…'),0);
    g.reducedMotion=true;
    assert.equal(g.expressionRow(i,c.intro),0);
    assert.equal(g.expressionRow(i,'Affinité 4/4'),3);
    for(const path of c.paths)assert.equal(g.expressionRow(i,path.line),3);
    g.reducedMotion=false;
  }
});

test('Conversation · décor calculé une fois, invalidé au chargement, libéré à la fermeture',()=>{
  const ready=[];
  const g=hub({Image:class {addEventListener(event,fn){if(event==='load')ready.push(fn);}}});
  let frames=0;g.renderWorld=()=>frames++;
  g.startDialogue('Lin',['Voyez.','Lisez.']);g.render();g.render();
  g.advanceDialogue();g.advanceDialogue();g.render();
  assert.equal(frames,1);
  ready[0]();g.render();g.render();assert.equal(frames,2);
  g.dialogue.backdrop.width=300;g.render();assert.equal(frames,3);
  g.closeDialogue();assert.equal(g.dialogue,null);
  g.startDialogue('Ysée',['Revenez.']);g.render();assert.equal(frames,4);
  g.closeDialogue();g.render();assert.equal(frames,5);
});

test('Essai de manette · 16 entrées, aucune action de jeu, sortie Start et retrait',()=>{
  const buttons=Array.from({length:16},()=>({pressed:false}));
  let pad={buttons,axes:[0,0]};
  const g=hub({navigator:{getGamepads:()=>[pad]}});
  g.mode='controls';g.returnMode='playing';g.settings.showModal=()=>{g.settings.open=true;};
  g.openSettings();g.togglePadTest(true);
  for(const i of [0,1,2,3,4,5,8,9,12,13,14,15])buttons[i].pressed=true;
  const before=JSON.stringify(g.state);
  pad.axes=[.8,-1];g.loop(50);pad.axes=[-1,.8];g.loop(100);
  assert.equal(g.padTest.seen.size,16);
  assert.equal(g.mode,'controls');
  assert.equal(JSON.stringify(g.state),before);
  for(let ms=150;ms<=1150;ms+=50)g.loop(ms);
  assert.equal(g.padTest,null);assert.equal(g.mode,'controls');
  g.togglePadTest(true);g.loop(1200);assert.equal(g.padTest.seen.size,0);
  pad=null;g.loop(1250);assert.equal(g.padTest.seen.size,0);
  g.closeSettings();assert.equal(g.padTest,null);
});
