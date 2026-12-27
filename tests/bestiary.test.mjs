import assert from 'node:assert/strict';
import test from 'node:test';
import {launch} from './runtime-helper.mjs';

const lands=['city','forest','marsh','forge','archives'];
function game(store=new Map()){
  const g=launch(store);
  g.newGame();g.finishIntro();g.closeDialogue();
  return g;
}
function visit(g,id){
  g.enterMap(id);
  if(g.mode==='dialogue')g.closeDialogue();
  assert.equal(g.mode,'playing');
  return g.enemies.filter(e=>e.elite);
}
function face(g,e){
  g.player.x=e.x+(e.kind==='automaton'?60:20);
  g.player.y=e.y;
  g.player.invuln=0;
  e.attackTimer=0;
  e.update(.01);
}

test('Élites · neuf spécialités, aucun renfort ni gardien modifié, aucun deuxième butin',()=>{
  const g=game(),families=new Set();
  for(const id of lands){
    for(const e of visit(g,id)){
      families.add(e.kind);
      assert.ok(!e.bossKind);
      assert.equal(g.collides(e,e.x,e.y),false,e.kind);
      const base=g.spawnEnemy(e.kind,e.x,e.y);
      assert.ok(!base.elite);
      assert.equal(e.hp,base.hp+1);
      const before=g.player.shards;
      e.die();e.die();
      assert.equal(g.player.shards,before+base.xp);
    }
    const before=g.player.shards;
    for(const e of visit(g,id))e.die();
    assert.equal(g.player.shards,before);
  }
  assert.equal(families.size,9);
  assert.equal(visit(g,'palace').length,0);
  assert.equal(g.progress().done,0);
});

test('Bestiaire · pause, signal, tir ou impact verrouillé, puis récupération et frappe ordinaire',()=>{
  for(const id of lands){
    const g=game();
    for(const e of visit(g,id)){
      g.projectiles.length=0;g.rings.length=0;
      face(g,e);
      const w=e.windup;
      assert.equal(w.elite,e.elite);
      assert.equal(g.dangerCue().label,e.elite.label);
      const hp=g.player.hp;
      g.mode='pause';e.update(1);
      assert.equal(w.remaining,w.duration);
      g.mode='playing';g.player.y+=112;
      g.drawEnemy(e);
      e.update(w.duration);
      assert.ok(e.rest>0);
      assert.equal(g.player.hp,hp);
      if(w.zone){
        const ring=g.rings.at(-1);
        assert.equal(ring.x,w.zone.x);
        assert.equal(ring.y,w.zone.y);
        assert.equal(ring.target,w.zone.r);
      }else{
        assert.equal(g.projectiles.length,w.angles.length);
        g.projectiles.forEach((v,i)=>{
          assert.equal(v.x,w.origin.x);
          assert.equal(v.y,w.origin.y);
          assert.ok(Math.abs(Math.cos(w.angles[i])-v.vx/Math.hypot(v.vx,v.vy))<1e-6);
        });
      }
      e.update(.52);face(g,e);
      assert.ok(e.windup&&!e.windup.elite);
      e.cancelAttack();
    }
  }
});

test('Bestiaire · pas de tir à travers les murs, après gel, traversée spectrale ou entrée dans une arène',()=>{
  const g=game(),e=visit(g,'city')[1],p=g.player;
  const old=g.blocksProjectile;
  g.blocksProjectile=()=>true;
  face(g,e);assert.equal(e.windup,null);
  g.blocksProjectile=old;
  face(g,e);assert.ok(e.windup.elite);
  e.applyControl('frozen',1);
  assert.equal(e.windup,null);
  e.frozen=0;face(g,e);p.phase=1;e.update(.01);
  assert.equal(e.windup,null);
  p.phase=0;e.specialReady=true;face(g,e);e.update(1);
  assert.equal(g.projectiles.length,3);
  const a=g.map.bossArena;p.x=a.x+40;p.y=a.y+40;
  g.updateProjectiles(.01);
  assert.equal(g.projectiles.length,0);
});

test('Carnet · découverte persistante, neuf fiches consultables et rattrapage des anciennes sauvegardes',()=>{
  const store=new Map(),g=game(store);
  assert.equal(g.bestiary().done,0);
  face(g,visit(g,'city')[0]);
  const resumed=launch(store);
  resumed.continueGame();
  assert.equal(resumed.bestiary().done,1);
  for(const id of lands)resumed.state.flags['boss_'+id]=true;
  assert.equal(resumed.bestiary().done,9);
  assert.match(resumed.bestiary().score,/100 %/);
  resumed.activatePauseOption('SOUVENIRS');
  resumed.renderJournal();
  for(let i=0;i<9;i++){
    resumed.showBestiary(i);
    resumed.syncAccessibility();
    resumed.renderJournal();
  }
  resumed.showBestiary(null);resumed.renderJournal();
});
