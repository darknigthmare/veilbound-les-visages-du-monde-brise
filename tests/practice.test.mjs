import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const masks=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
const key='veilbound_save_v2';

function session(storage=new Map()){
  // La manette virtuelle passe par les mêmes entrées que le clavier et le tactile.
  let now=0;
  const pad={axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  const events={};
  const g=launch(storage,{
    navigator:{getGamepads:()=>[pad]},
    addEventListener:(name,f)=>(events[name]??=[]).push(f),
  });
  const frame=(...buttons)=>{
    pad.buttons.forEach((b,n)=>b.pressed=buttons.includes(n));
    g.loop(now+=25);
  };
  const press=b=>{frame(b);frame();};
  const right=n=>{for(let i=0;i<n;i++)frame(15);};
  g.newGame();g.finishIntro();g.closeDialogue();
  return {g,frame,press,right,hide:()=>{for(const f of events.pagehide)f();},blur:()=>{for(const f of events.blur)f();}};
}

test('Gestes · le premier reflet ne donne ni masque, ni maîtrise, ni crédit dans l’Atlas',()=>{
  const storage=new Map(),{g,press,right}=session(storage);
  const old=JSON.stringify(g.progress()),origin=g.map;
  press(9);press(15);assert.equal(g.mode,'gestures');
  const {playtime,worldTime}=g.state;
  assert.equal(g.gestureAvailable(0),true);
  for(let i=1;i<=6;i++){
    assert.equal(g.gestureAvailable(i),false);
    g.startPractice(i);assert.equal(g.mode,'gestures');
  }
  press(0);
  assert.equal(g.mode,'practice');assert.equal(g.practice.room.player.mask,'anonyme');
  right(45);assert.equal(g.practice.done,false);
  press(5);press(2);right(44);assert.equal(g.practice.done,true);
  assert.equal(g.practiceScore(),'1/7   ·   14,3 %');
  press(3);assert.equal(g.mode,'pause');assert.equal(g.map,origin);
  assert.match(g.accessibilityNotice,/portail de la cité/i);
  assert.equal(g.player.mask,'anonyme');
  assert.deepEqual([...g.player.unlocked],['anonyme']);
  assert.deepEqual(Object.keys(g.state.flags),['practice_garde']);
  assert.equal(JSON.stringify(g.progress()),old);
  assert.equal(g.state.playtime,playtime);assert.equal(g.state.worldTime,worldTime);
  const copy=launch(storage);copy.continueGame();
  assert.equal(copy.practiceProgress().done,1);
  assert.equal(copy.map.id,'hub');
  assert.deepEqual([...copy.player.unlocked],['anonyme']);
});

test('Gestes · les sept seuils du Palais se franchissent sans ennemi par les véritables commandes',()=>{
  const storage=new Map(),{g,frame,press,right}=session(storage);
  g.player.unlocked=[...masks];
  g.enterMap('palace');g.closeDialogue();
  const map=g.map,player=g.player,position=[player.x,player.y];
  const before=JSON.stringify(g.progress()),flags=Object.keys(g.state.flags);
  const enemies=g.enemies.map(enemy=>[enemy.x,enemy.y,enemy.hp]);
  press(9);press(15);press(0);
  for(let i=0;i<7;i++){
    const t=g.practice,{room,step}=t;
    assert.equal(g.mode,'practice');assert.equal(step.mask,masks[i+1]);
    assert.equal(room.enemies.length,0);
    for(let y=5;y<=7;y++)assert.deepEqual(
      [...room.map.tiles[y].slice(10,10+step.width)],
      [...map.tiles[y+7].slice(step.x,step.x+step.width)]
    );
    right(30);
    assert.ok(room.player.x<400);assert.equal(t.done,false);
    press(5);assert.equal(room.player.mask,step.mask);
    if([1,4,5,6].includes(i)){
      right(20);assert.ok(room.player.x<400);
      frame(2,15);
    }
    right(98);
    assert.equal(t.done,true,step.name);
    assert.ok(room.player.x>=t.goal);
    assert.equal(g.practiceProgress().done,i+1);
    assert.equal(g.map,map);assert.equal(g.player,player);
    assert.deepEqual([player.x,player.y],position);
    assert.equal(g.tileAt(45,13),'B');assert.equal(g.tileAt(53,13),'R');
    assert.equal(JSON.stringify(g.progress()),before);
    press(3);
  }
  assert.equal(g.mode,'pause');
  assert.equal(g.practiceScore(),'7/7   ·   100 %');
  assert.deepEqual(g.enemies.map(enemy=>[enemy.x,enemy.y,enemy.hp]),enemies);
  const save=JSON.parse(storage.get(key));
  assert.deepEqual(save.repaired,{});assert.deepEqual(save.destroyed,{});
  assert.deepEqual(Object.keys(save.flags).filter(k=>!k.startsWith('practice_')),flags);
  assert.equal(save.mapId,'palace');
  const copy=launch(storage);copy.continueGame();
  assert.equal(copy.practiceProgress().done,7);assert.equal(copy.map.id,'palace');
  assert.equal(JSON.stringify(copy.progress()),before);
});

test('Gestes · essai depuis le sanctuaire, nouvel essai, perte du focus et rechargement',()=>{
  const storage=new Map(),{g,press,right,hide,blur}=session(storage);
  g.enterMap('forge');g.closeDialogue();
  const shrine=g.map.entities.find(e=>e.mask==='horloger');
  g.interact(shrine);press(2);
  assert.equal(g.mode,'practice');assert.equal(g.gestureIndex,5);
  press(5);right(30);press(2);
  assert.equal(g.practice.room.tileAt(10,6),'r');
  assert.equal(g.practice.done,false);assert.equal(g.tileAt(34,12),'R');
  hide();
  const copy=launch(storage);copy.continueGame();
  assert.equal(copy.mode,'playing');assert.equal(copy.map.id,'forge');
  assert.equal(copy.player.mask,'horloger');assert.equal(copy.player.stability,100);
  assert.equal(copy.tileAt(34,12),'R');assert.equal(copy.practiceProgress().done,0);
  press(3);assert.equal(g.practice.room.tileAt(10,6),'R');
  press(5);right(30);press(2);right(90);
  assert.equal(g.practice.done,true);assert.equal(g.practiceProgress().done,1);
  const snapshot=storage.get(key);
  press(0);assert.equal(g.practice.done,false);assert.equal(g.practice.room.tileAt(10,6),'R');
  blur();assert.equal(g.mode,'gestures');press(1);
  assert.equal(g.mode,'playing');assert.equal(g.maskUnlock,null);
  assert.equal(g.player.mask,'horloger');assert.equal(g.tileAt(34,12),'R');
  assert.equal(storage.get(key),snapshot);
});

test('Gestes · la phase expirée rend le point de départ sûr et le geste reste rejouable',()=>{
  const {g,press,right,frame}=session();
  g.unlockMask('spectre');press(2);press(5);
  right(26);press(2);right(8);
  const room=g.practice.room,p=room.player;
  assert.equal(room.tileAtWorld(p.x,p.y),'S');
  for(let n=0;n<128;n++)frame();
  assert.ok(p.x<400&&p.phase<=0);
  assert.equal(g.practice.done,false);
  press(2);right(40);assert.equal(g.practice.done,true);
  press(3);assert.equal(g.mode,'playing');assert.equal(g.player.mask,'spectre');
});

test('Gestes · sauvegarde refusée, résultat temporaire annoncé et nouvelle écriture possible',()=>{
  const storage=new Map(),{g,press,right}=session(storage);
  const previous=storage.get(key);
  press(9);press(15);press(0);press(5);
  storage.set=()=>{throw new Error('quota');};
  right(80);
  assert.match(g.practice.hint,/temporaire/);
  assert.equal(storage.get(key),previous);
  delete storage.set;
  press(0);press(5);right(80);
  assert.equal(JSON.parse(storage.get(key)).flags.practice_garde,true);
});
