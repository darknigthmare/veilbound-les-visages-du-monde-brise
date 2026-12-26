import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const regions=['city','forest','marsh','forge','archives','palace'];
function duel(id,storage=new Map()){
  const g=launch(storage);
  g.newGame();g.finishIntro();g.closeDialogue();
  g.enterMap(id);g.closeDialogue();
  const p=g.player,b=g.enemies.find(e=>e.bossKind);
  p.setPosition({x:b.x-70,y:b.y+75});
  b.update(.01);g.updateBossIntro(3);g.updateCamera(1,true);
  assert.equal(g.mode,'playing');
  return {g,p,b,a:b.arena,storage};
}
function claim(a,p,s){
  p.setPosition(s);a.impact(s.x,s.y,1,true);a.update(.01);
}

for(const id of regions){
  test('Colosses · '+id+' · six socles accessibles, effet local et récompense de victoire unique',()=>{
    const {g,p,b,a,storage}=duel(id);
    assert.equal(a.pillars.length,6);
    for(const s of a.pillars)assert.equal(g.collides(p,s.x,s.y),false);
    p.dashCD=p.powerCD=1;p.poison=1;p.hp=p.maxHp-2;p.stability=25;
    const s=a.pillars[0];
    claim(a,p,s);a.update(.12);
    assert.equal(a.collected,1);
    if(id==='city')assert.equal(p.block,2);
    if(id==='forest'){assert.equal(p.powerCD,0);assert.equal(p.dashCD,0);}
    if(id==='marsh'){assert.equal(p.hp,p.maxHp-1);assert.equal(p.poison,0);}
    if(id==='forge'){
      assert.ok(g.puddles[0].molten);
      b.x=s.x+45;b.y=s.y;
      g.updatePuddles(.02);
      assert.ok(b.hp<b.maxHp);
      assert.equal(p.hp,p.maxHp-2);
    }
    if(id==='archives')assert.ok(b.frozen>0&&b.frozen<=.85);
    if(id==='palace')assert.equal(g.projectiles.filter(shot=>shot.owner==='player').length,3);
    const max=p.maxStability;
    for(const base of a.pillars.slice(1,3))claim(a,p,base);
    assert.equal(p.stability,55);
    assert.equal(p.maxStability,max);
    assert.ok(!g.state.flags['laurel_'+id]);
    const currency=p.shards;
    b.takeDamage(b.hp);b.die();
    assert.equal(g.mode,'victory');assert.equal(g.victory.trophy,true);
    assert.equal(p.maxStability,max+3);assert.equal(p.shards,currency+5);
    assert.ok(g.state.flags['laurel_'+id]);
    g.render();
    const reload=launch(storage);reload.continueGame();
    assert.equal(reload.player.maxStability,max+3);
    assert.equal(reload.state.flags['laurel_'+id],true);
    assert.equal(reload.progress().total,37);
    assert.ok(!reload.enemies.some(e=>e.bossKind));
  });
}

test('Colosses · un tir du héros ne frappe le même socle qu’une fois, les volées perdent un tir derrière un couvert',()=>{
  const {g,b,p,a}=duel('city');
  const [s,t]=a.pillars;
  g.projectile(p,s.x,s.y,0,0,8,1,1);
  g.updateProjectiles(.03);g.updateProjectiles(.04);
  assert.equal(s.health,1);
  g.melee(p,s.x,s.y,20,1,0,'#ffffff');
  assert.equal(s.health,0);
  p.invuln=0;
  p.setPosition({x:t.x,y:t.y+60});
  g.projectile(b,t.x,t.y-60,0,470,8,2,1,{owner:'enemy'});
  g.updateProjectiles(.3);
  assert.equal(t.health,0);
  assert.equal(p.hp,p.maxHp);
  assert.equal(g.projectiles.filter(o=>o.owner==='enemy').length,0);
  g.projectile(b,t.x,t.y-60,0,470,8,2,1,{owner:'enemy'});
  g.updateProjectiles(.3);
  assert.equal(p.hp,p.maxHp-2);
});

test('Colosses · charges, onde et pulvérisation du Colosse, aucun mur créé',()=>{
  const {g,b,p,a}=duel('forest');
  const [s,t,u]=a.pillars;
  b.x=s.x;b.y=s.y+72;b.chargeDir={x:0,y:-1};b.charge=.4;b.update(.1);
  assert.equal(s.health,0);
  g.enemyAreaAt(b,t.x,t.y,40,1,'#ffffff');
  assert.equal(t.health,0);
  p.mask='colosse';g.melee(p,u.x,u.y,28,2,0,'#ffffff');
  assert.equal(u.health,0);
  assert.ok(a.pillars.every(base=>!g.collides(p,base.x,base.y)));
});

test('Colosses · la pause et la sortie figent les récoltes, la reprise reconstruit le décor du combat',()=>{
  const {g,b,p,a,storage}=duel('city');
  const [s,t]=a.pillars;
  a.impact(s.x,s.y,1,true);p.setPosition(s);g.mode='pause';
  a.update(4);
  assert.equal(a.collected,0);assert.equal(s.age,0);
  g.mode='playing';p.setPosition(g.map.spawn);
  assert.equal(a.impact(t.x,t.y,1,true),false);
  assert.equal(t.health,2);
  p.setPosition(s);a.update(.1);assert.equal(a.collected,1);
  g.saveGame(false);const next=launch(storage);next.continueGame();
  const arena=next.enemies.find(e=>e.bossKind).arena;
  assert.equal(arena.collected,0);
  assert.ok(arena.pillars.every(base=>base.health===2&&!base.used));
  p.invuln=0;p.takeDamage(999,null,true);
  g.restartArea();assert.notEqual(g.enemies.find(e=>e.bossKind),b);
  assert.equal(g.bossActive,null);assert.ok(!g.state.flags.laurel_city);
});

test('Colosses · la métamorphose fracture chaque flanc, le plan reste facultatif et le geste esquivable',()=>{
  for(const id of regions){
    const {g,b,p,a}=duel(id);
    for(const reduced of [false,true]){
      g.reducedMotion=reduced;
      b.takeDamage(.35*b.maxHp);
      const old=b.formChange.remaining;
      b.update(.55);g.render();g.renderGuardianHUD(true);
      assert.equal(b.formChange.remaining,old-.55);
      assert.equal(a.pillars.filter(s=>!s.health).length,reduced?4:2);
      assert.equal(g.mode,'playing');
      assert.ok(p.canAct());
      assert.equal(g.warnings.length,0);
      assert.match(g.accessibilityNotice,/losanges/);
    }
  }
});
