import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

function player(ally=-1){
  const g=launch();
  g.newGame();g.finishIntro();g.closeDialogue();
  const p=g.player;
  p.unlocked.push('garde','phalene','spectre');
  p.invuln=0;p.facing={x:1,y:0};
  if(ally>=0){
    g.state.flags['ally_'+ally+'_0']=g.state.flags['ally_'+ally+'_active']=true;
    g.refreshCompany();
  }
  return p;
}

function target(p,offset=35){
  p.game.spawnEnemy('automaton',p.x+offset,p.y);
  return p.game.enemies.at(-1);
}

function dodge(p){
  p.startDash();p.takeDamage(1,{x:p.x-12,y:p.y});
  assert.equal(p.counterTime,1.2);
  p.dashTimer=0;
}

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' / '+b);

test('Riposte · fenêtre en temps de jeu, première cible par coup et pas de cumul',()=>{
  const p=player(),g=p.game,e=target(p),other=target(p);
  dodge(p);g.mode='pause';g.update(2);g.mode='playing';
  assert.match(g.artCaption(),/Riposte/);
  p.attack();
  near(e.hp,8-1.15*1.6);near(other.hp,8-1.15);
  g.drawCombatArt();g.renderHUD();g.renderTouchHUD();
  p.attackCD=0;p.attack();
  near(e.hp,8-1.15*2.6);
  p.invuln=p.dashCD=0;dodge(p);p.update(1.21);p.attack();
  near(e.hp,8-1.15*3.6);
});

test('Riposte · le projectile conserve le visage et consomme le bonus une seule fois',()=>{
  const p=player(),g=p.game,e=target(p,68),other=target(p,84);
  p.mask='spectre';dodge(p);p.attack();p.mask='garde';g.updateProjectiles(.18);
  near(e.hp,8-1.25*1.6);near(other.hp,8-1.25);
  assert.equal(g.artBeat.mask,'spectre');
  assert.equal(g.artBeat.type,'counter');
});

test('Exécution · 22 % inclus, un seul bonus de stabilité, respect de l’invulnérabilité',()=>{
  const p=player(),g=p.game,e=target(p),other=target(p);
  p.stability=20;e.hp=other.hp=e.maxHp*.22;
  e.invuln=.3;assert.equal(g.canFinish(e),false);
  e.invuln=0;assert.match(g.artHint(),/Exécution/);
  g.drawCombatArt();p.attack();g.drawCombatArt();
  assert.ok(e.dead);assert.equal(other.dead,false);near(other.hp,1.76-1.15);
  near(p.stability,26);assert.equal(g.artBeat.type,'finish');
  g.reducedMotion=true;g.drawCombatArt();assert.match(g.artCaption(),/Exécution/);
});

test('Gardien · aucun contournement de l’arène ni exécution, riposte limitée à 30 %',()=>{
  const p=player(),g=p.game;
  g.enterMap('city');g.closeDialogue();
  const b=g.enemies.find(e=>e.bossKind),a=g.map.bossArena;
  b.x=a.x+a.w/2;b.y=a.y+a.h/2;b.hp=7;
  assert.equal(g.canFinish(b),false);
  g.strikeTarget(b,1,0,0,{strike:{mask:'garde',counter:true}});
  near(b.hp,7);
  p.setPosition({x:b.x-40,y:b.y});b.update(.01);g.updateBossIntro(3);
  p.invuln=0;dodge(p);p.attack();
  near(b.hp,7-1.15*1.3);assert.equal(b.form,3);
  assert.equal(b.dead,false);
});

for(let ally=0;ally<4;ally++)test('Relais · partenaire '+(ally+1)+' et aide passive indépendants',()=>{
  const p=player(ally),g=p.game,e=target(p);
  g.state.allyWait=4;g.updateCompany(.01);
  p.attack();g.drawCombatArt();
  assert.match(g.artHint(),/Changez/);
  g.switchMask('garde');p.attackCD=0;p.stability=50;p.dashCD=.45;
  assert.match(g.artHint(),/Même cible/);
  p.attack();g.drawCombatArt();
  assert.equal(g.artBeat.type,'link');assert.equal(g.artBeat.ally,ally);
  near(e.hp,8-1.15-1.9-(ally===0?1.5:.85));
  near(e.stun,ally===1?.8:0);near(p.stability,ally===2?58:50);
  near(p.dashCD,ally===3?0:.45);near(g.state.allyWait,3.99);
  assert.equal(g.activeRelay(),null);
  g.enemies=[];const next=target(p);p.attackCD=0;p.attack();
  assert.equal(g.activeRelay(),null);
  g.state.playtime+=5;p.attackCD=0;p.attack();
  assert.equal(g.activeRelay()?.enemy,next);
});

test('Relais · les tirs automatiques et le Fil ne marquent pas, le changement de salle efface les fenêtres',()=>{
  const p=player(1),g=p.game,e=target(p);
  g.projectile(p,e.x,e.y,0,0,6,.25,.3);g.updateProjectiles(.01);
  p.power();p.update(.09);assert.equal(g.activeRelay(),null);
  p.dashTimer=0;e.x=p.x+35;e.y=p.y;p.attack();assert.ok(g.activeRelay());
  g.state.playtime+=3;assert.equal(g.activeRelay(),null);
  p.attackCD=0;p.attack();assert.ok(g.activeRelay());
  p.counterTime=1;g.enterMap('hub');
  assert.equal(g.artBeat,null);assert.equal(g.activeRelay(),null);
  assert.equal(p.counterTime,0);
});
