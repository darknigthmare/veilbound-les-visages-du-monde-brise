import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const regions=['hub','city','forest','marsh','forge','archives','palace'];
function start(storage=new Map()){
  const g=launch(storage);g.newGame();g.finishIntro();g.closeDialogue();return g;
}
function go(g,id){
  g.enterMap(id);if(g.dialogue)g.closeDialogue();
}

test('Carillons · 21 emplacements libres, sans collision ni recouvrement des objectifs',()=>{
  const g=start();
  for(const ending of [null,'libre']){
    g.state.ending=ending;
    for(const id of regions){
      go(g,id);
      assert.equal(g.bells.length,3);
      for(const bell of g.bells){
        assert.ok(!g.collides(g.player,bell.x,bell.y),bell.key);
        assert.ok(!g.map.bossArena||bell.x<g.map.bossArena.x,bell.key);
        for(const e of g.map.entities)assert.ok(Math.hypot(e.x-bell.x,e.y-bell.y)>=38,bell.key+' '+e.id);
        for(const other of g.bells)if(bell!==other)assert.ok(Math.hypot(bell.x-other.x,bell.y-other.y)>200);
      }
    }
  }
});

test('Carillons · 21 coques et 28 airs, récompenses uniques, reprise et Atlas inchangé',()=>{
  const storage=new Map(),g=start(storage),progress=g.progress().done;
  const shards=g.player.shards;
  for(const id of regions){
    go(g,id);
    for(const bell of g.bells){
      const p=g.player;
      p.setPosition({x:bell.x-30,y:bell.y});
      p.facing={x:1,y:0};p.attackCD=0;p.attack();
      assert.equal(g.state.destroyed[bell.key],true,bell.key);
      g.strikeBell(bell.x,bell.y,30);
      p.setPosition(bell);
      for(let sky=0;sky<4;sky++){
        g.state.worldTime=sky*150;g.listenBell();g.listenBell();
      }
    }
    assert.equal(g.bellLedger().seals,3);
    assert.equal(g.bellLedger().notes,4);
  }
  assert.equal(g.player.shards,shards+14);
  const resumed=launch(storage);resumed.continueGame();
  assert.match(resumed.bellSummary(),/21\/21 · 28\/28 · 100 %/);
  assert.equal(resumed.player.shards,shards+14);
  assert.equal(resumed.progress().done,progress);
});

test('Carillons · la pluie soigne, le vent réarme, le soleil protège, la brume restaure',()=>{
  const g=start(),p=g.player;
  for(const [id,t] of [['city',0],['forest',150],['palace',150],['marsh',0]]){
    go(g,id);const b=g.bells[0];g.state.worldTime=t;
    g.reducedMotion=true;p.setPosition(b);p.hp=2;p.poison=1;p.stability=0;
    p.powerCD=1;p.dashCD=1;
    g.listenBell();assert.equal(g.bellLedger().notes,0);
    g.strikeBell(b.x,b.y,10);g.listenBell();g.render();
    assert.equal(g.bellLedger().notes,1);
    if(id==='city'){assert.equal(p.hp,3);assert.equal(p.poison,0);}
    if(id==='forest'){assert.equal(p.dashCD,0);assert.equal(p.powerCD,0);}
    if(id==='palace')assert.equal(p.block,2);
    if(id==='marsh')assert.equal(p.stability,30);
    assert.equal(g.particles.length,0);
  }
});

test('Carillons · trajet protégé, projectiles alliés non consommés et exercices isolés',()=>{
  const g=start(),b=g.bells[0],p=g.player;
  p.setPosition({x:b.x-70,y:b.y});
  const tile=g.tileAtWorld;
  g.tileAtWorld=()=>'#';g.areaEffect(b.x,b.y,50,1);g.tileAtWorld=tile;
  assert.equal(g.bellLedger().seals,0);
  g.projectile(p,p.x,p.y,500,0,8,1,1);
  g.updateProjectiles(.2);
  assert.equal(g.bellLedger().seals,1);
  assert.equal(g.projectiles.length,1);
  g.mode='pause';g.showGestures();g.startPractice(0);
  const room=g.practice.room;
  room.areaEffect(0,0,4000,1);room.listenBell();
  assert.equal(room.bells,undefined);
  assert.equal(g.bellLedger().seals,1);
});
