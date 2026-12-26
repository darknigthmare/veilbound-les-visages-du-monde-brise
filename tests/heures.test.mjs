import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { launch } from './runtime-helper.mjs';
import { read } from './helpers.mjs';

const regions=['hub','city','forest','marsh','forge','archives','palace'];
function start(storage=new Map()){
  const g=launch(storage);g.newGame();g.finishIntro();g.closeDialogue();return g;
}
function meet(g,role){
  const e=g.locals[role];g.player.setPosition(e);g.updateInteraction();
  assert.equal(g.lastInteract,e,e.name);g.interact(e);
  assert.equal(g.mode,'dialogue');g.closeDialogue();
}

test('Heures · horloge distincte, prévisions, sauvegarde et reprise d’un ancien voyage',()=>{
  const storage=new Map(),g=start(storage);
  g.state.worldTime=149.99;g.update(.03);
  assert.equal(g.hourInfo().phase,1);
  const old=g.state.playtime,weather=g.hourInfo('hub',3).weather;
  g.mode='pause';g.openHours();g.update(1);g.render();
  assert.equal(g.hourInfo().phase,1);
  g.hourAction(3);
  assert.equal(g.state.playtime,old);assert.equal(g.state.worldTime,600);
  assert.equal(g.hourInfo().weather,weather);assert.equal(g.hourInfo().day,2);
  const next=launch(storage);next.continueGame();assert.equal(next.state.worldTime,600);
  const slot='veilbound_save_v2',data=JSON.parse(storage.get(slot));
  for(const time of [undefined,-1,'abc']){
    data.worldTime=time;storage.set(slot,JSON.stringify(data));
    const r=launch(storage);r.continueGame();assert.equal(r.state.worldTime,0);
  }
});

test('Heures · projectiles, affrontement, zone brûlante ou état transitoire empêchent l’attente',()=>{
  const g=start();g.mode='pause';g.openHours();
  const blocked=()=>{assert.equal(g.canWait(),false);g.hourAction(1);assert.equal(g.state.worldTime,0);};
  g.projectiles.push({});blocked();g.projectiles=[];
  g.bossActive={};blocked();g.bossActive=null;
  g.puddles.push({x:g.player.x,y:g.player.y,r:50,life:2});blocked();g.puddles=[];
  const old=g.tileAtWorld;
  g.tileAtWorld=()=>'!';blocked();g.tileAtWorld=old;
  g.player.poison=2;blocked();g.player.poison=0;
  g.hourAction(-1);g.hourAction(5);g.hourAction(1.5);assert.equal(g.state.worldTime,0);
  g.hourAction(4);assert.equal(g.state.worldTime,600);g.hourAction(0);assert.equal(g.mode,'pause');
});

test('Heures · 14 artisans accessibles pendant les quatre gardes sans chevaucher un repère',()=>{
  const g=start(),names=new Set();
  for(const id of regions){
    g.enterMap(id);if(g.dialogue)g.closeDialogue();
    assert.equal(g.locals.length,2);
    const skies=new Set();
    for(let i=0;i<600;i+=3){
      g.state.worldTime=i;g.walkTown(true);skies.add(g.hourInfo().weather);
      for(const e of g.locals){
        names.add(e.name);
        assert.equal(g.collides(g.player,e.x,e.y),false,e.name+' à '+i);
        assert.notEqual(g.tileAtWorld(e.x,e.y),'!');
      }
    }
    assert.equal(skies.size,4);
    for(const e of g.locals)assert.equal(g.map.entities.filter(o=>o.tx===e.tx&&o.ty===e.ty).length,1,e.name);
  }
  assert.equal(names.size,14);
});

test('Heures · sept tournées, plis persistants, livraisons différées, récompenses uniques',()=>{
  const storage=new Map();let g=start(storage);
  const shards=g.player.shards,max=g.player.maxStability;
  for(const [i,id] of regions.entries()){
    g.enterMap(id);if(g.dialogue)g.closeDialogue();
    g.state.worldTime=((i+1)%4)*150;meet(g,0);assert.equal(g.hourInfo().carrying,false);
    g.state.worldTime=(i%4)*150;g.walkTown(true);meet(g,0);
    assert.ok(g.hourInfo().carrying,id);
    g=launch(storage);g.continueGame();assert.equal(g.map.id,id);
    assert.ok(g.hourInfo().carrying);
    g.state.worldTime+=480;g.walkTown(true);meet(g,1);meet(g,1);meet(g,0);
    assert.equal(g.mailCount(),i+1);assert.equal(g.player.shards,shards+2*(i+1));
  }
  const r=launch(storage);r.continueGame();r.render();
  assert.equal(r.mailCount(),7);assert.equal(r.player.maxStability,max+10);
  assert.equal(r.cityLedger()[0][1],7);
});

test('Marais · le serment de Baran laisse le fil d’Éclipse accessible',()=>{
  const g=start();g.state.cycle=1;
  Object.assign(g.state.flags,{boss_marsh:true,ally_1_active:true,ally_1_0:true});
  g.enterMap('marsh');if(g.dialogue)g.closeDialogue();
  const a=g.map.entities.find(e=>e.pledge),b=g.map.entities.find(e=>e.eclipse);
  assert.ok(a&&b);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>72);
  for(const e of [a,b]){
    assert.equal(g.collides(g.player,e.x,e.y),false);
    g.player.setPosition(e);g.updateInteraction();assert.equal(g.lastInteract,e);
  }
});

test('Voix · banque française, prologue et portraits, annulation pendant le décodage',async()=>{
  const window={};
  vm.runInNewContext(read('assets/doublage.js'),{window});
  const bank=window.VEILBOUND_VOICES;
  assert.equal(Object.keys(bank).length,175);
  assert.equal(new Set(Object.values(bank)).size,175);
  for(const data of Object.values(bank)){
    const bytes=Buffer.from(data,'base64');
    assert.ok(bytes.length>2000);assert.equal(bytes[0],255);
  }
  const g=start();
  for(const slide of g.introSlides)assert.ok(bank[slide.text]);
  g.mode='pause';g.openCompanions();
  for(let i=0;i<4;i++){g.browseCompany(i);assert.ok(bank[g.companionInfo().c.intro]);}
  for(const ending of ['libre','gardien','sans_masque']){
    g.state.ending=ending;
    for(const choice of ['public','private']){
      g.state.flags={['house13_'+choice]:true};
      for(const scene of g.echoScripts())for(const [,,text] of scene.lines)assert.ok(bank[text],text);
    }
  }
  for(const id of regions){
    g.enterMap(id);if(g.dialogue)g.closeDialogue();
    for(let i=0;i<4;i++){
      g.state.worldTime=i*150;g.walkTown(true);
      for(const e of g.locals){
        g.player.setPosition(e);g.interact(e);
        assert.ok(bank[g.spokenLine().text],e.name);
        g.closeDialogue();
      }
    }
  }
  const audio={muted:false,ctx:{}};
  const source=read('game.js');
  const v=vm.runInNewContext(source.slice(source.indexOf('const SPOKEN_KEY'),source.indexOf('class Game {'))+'\nnew StageVoice()',{
    window,document:{getElementById:()=>null},audio,atob
  });
  let decode,started=false;
  audio.ctx.decodeAudioData=()=>new Promise(resolve=>{decode=resolve;});
  audio.ctx.createBufferSource=()=>{started=true;throw Error('trop tard');};
  const ticket=v.ticket={};
  const task=v.recording(ticket,bank[g.introSlides[0].text],'',0);
  v.stop();decode({});await task;assert.equal(started,false);
});
