import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

function encounter(map = 'city') {
  const game = launch();
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  game.enterMap(map);
  game.closeDialogue();
  const boss = game.enemies.find(e => e.bossKind);
  const a = game.map.bossArena;
  boss.x = a.x + a.w / 2;
  boss.y = a.y + a.h / 2;
  game.player.setPosition({x:boss.x, y:boss.y + 160});
  boss.update(.01);
  assert.equal(game.mode, 'bossIntro');
  game.updateBossIntro(3);
  assert.equal(game.mode, 'playing');
  return {game, boss, player:game.player};
}

function trigger(boss, previous) {
  boss.pattern = previous;
  boss.stateTimer = 0;
  boss.update(.01);
}

function near(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-6, value + ' / ' + expected);
}

for (const [map, previous, count, speed, kind] of [
  ['city',0,10,235,'boss'], ['forest',0,5,360,'lightning'],
  ['marsh',0,7,280,'song'], ['forge',1,5,260,'fire'],
  ['archives',1,5,360,'soul'], ['palace',0,9,360,'shard'],
]) {
  test(map + ' — la salve suit les rayons annoncés même après une esquive', () => {
    const {game, boss, player} = encounter(map);
    trigger(boss, previous);
    const w = boss.windup;
    assert.equal(w.kind, 'volley');
    assert.equal(w.angles.length, count);
    assert.ok(w.duration >= .35);
    const {x,y} = boss;
    player.setPosition({x, y:y-130});
    game.time += 2;
    boss.update(w.duration - .01);
    assert.equal(game.projectiles.length, 0);
    assert.equal(boss.x, x);
    assert.equal(boss.y, y);
    boss.update(.01);
    assert.equal(boss.windup, null);
    boss.update(.01);
    assert.equal(game.projectiles.length, count);
    for (const [i, shot] of game.projectiles.entries()) {
      near(shot.vx, Math.cos(w.angles[i])*speed);
      near(shot.vy, Math.sin(w.angles[i])*speed);
      assert.equal(shot.color, w.color);
      assert.equal(shot.kind, kind);
    }
  });
}

test('les phases rapides conservent leurs salves renforcées', () => {
  for (const [map,previous,count] of [['city',0,14],['palace',4,18]]) {
    const {game,boss} = encounter(map);
    boss.hp = boss.maxHp * .25;
    trigger(boss,previous);
    boss.update(boss.windup.remaining);
    assert.equal(game.projectiles.length, count);
  }
});

test('la pause fige les préparations et les projectiles, le spectre rompt la visée', () => {
  const {game,boss,player} = encounter();
  for (const kind of ['archer','wisp','librarian']) {
    const enemy = game.spawnEnemy(kind,boss.x,boss.y);
    enemy.attackTimer = 0;
    enemy.update(.01);
    const w = enemy.windup;
    assert.equal(w.kind, 'shot');
    game.mode = 'pause';
    enemy.update(5);
    assert.equal(w.remaining, w.duration);
    assert.equal(game.projectiles.length, 0);
    game.mode = 'playing';
    player.setPosition({x:enemy.x, y:enemy.y - 100});
    enemy.update(w.duration);
    const shot = game.projectiles[0];
    near(shot.vy, Math.sin(w.angles[0]) * (kind === 'wisp' ? 250 : 320));
    game.mode = 'pause';
    game.updateProjectiles(1);
    assert.equal(shot.life, shot.maxLife);
    game.mode = 'playing';
    enemy.attackTimer = 0;
    enemy.update(.01);
    assert.ok(enemy.windup);
    player.phase = 1;
    enemy.update(.01);
    assert.equal(enemy.windup, null);
    player.phase = 0;
    player.setPosition({x:boss.x, y:boss.y+160});
    enemy.die();
    game.updateProjectiles(.01);
    assert.equal(game.projectiles.length, 0);
  }
});

test('la charge parcourt exactement la distance annoncée, même près du bord', () => {
  for (const [map,previous,range] of [['city',1,151.2],['forest',2,270.4],['archives',0,151.2],['palace',1,151.2]]) {
    const {game, boss, player} = encounter(map);
    trigger(boss,previous);
    const w = boss.windup;
    const {x,y} = boss;
    assert.equal(w.kind, 'charge');
    assert.equal(w.duration, boss.telegraph);
    near(w.range,range);
    player.setPosition({x, y:y-160});
    boss.update(w.duration);
    assert.equal(boss.telegraph, 0);
    for (let i=0; i<30 && boss.charge>0; i++) boss.update(.031);
    near(boss.x,x + Math.cos(w.angles[0])*range);
    near(boss.y,y + Math.sin(w.angles[0])*range);
    const edge = game.map.bossArena.x + game.map.bossArena.w - boss.r;
    boss.x = edge - 10;
    player.setPosition({x:edge+5, y:boss.y+15});
    boss.beginCharge();
    near(boss.windup.range, Math.sqrt(200));
    const startY = boss.y;
    boss.update(boss.windup.duration);
    boss.update(.1);
    near(boss.x,edge);
    near(boss.y,startY+10);
    // Au bord droit, une charge parallèle au mur reste possible.
    player.setPosition({x:edge, y:boss.y-120});
    boss.beginCharge();
    near(boss.windup.range,range);
  }
});

test('un contrôle accepté interrompt une charge ou un tir sans contourner la résistance du boss', () => {
  const {game, boss} = encounter();
  trigger(boss,1);
  boss.update(boss.windup.duration);
  assert.ok(boss.charge > 0);
  assert.equal(boss.applyControl('stun',1), true);
  assert.equal(boss.charge,0);
  boss.update(.3);
  trigger(boss,0);
  assert.equal(boss.applyControl('frozen',1), false);
  assert.ok(boss.windup);
  boss.update(boss.windup.duration);
  assert.equal(game.projectiles.length,10);
  boss.controlLock = 0;
  trigger(boss,0);
  assert.equal(boss.applyControl('frozen',1), true);
  assert.equal(boss.windup,null);
});

test('sortir de l’arène annule les attaques, sans effacer les projectiles renvoyés par le Garde', () => {
  const {game,boss,player} = encounter();
  trigger(boss,0);
  boss.update(boss.windup.duration);
  // Laisser la salve s'écarter du boss avant de la renvoyer.
  game.updateProjectiles(.24);
  const reflected = game.projectiles[0];
  player.invuln = 0;
  player.block = 1;
  player.setPosition(reflected);
  game.updateProjectiles(.001);
  assert.equal(reflected.owner,'player');
  trigger(boss,1);
  player.setPosition(game.map.spawn);
  boss.update(.01);
  game.updateProjectiles(.001);
  assert.equal(boss.windup,null);
  assert.equal(boss.telegraph,0);
  assert.equal(game.projectiles.length,1);
  assert.equal(game.projectiles[0],reflected);
  player.setPosition(boss);
  boss.update(.5);
  assert.equal(boss.charge,0);
});

for (const map of ['forge','archives','palace']) {
  test(map + ' — la zone reste fixe, se suspend et disparaît après interruption ou sortie', () => {
    const {game,boss,player} = encounter(map);
    trigger(boss,2);
    const w = game.warnings[0];
    assert.equal(w.source,boss);
    assert.ok(w.max >= .55);
    game.mode = 'pause';
    game.updateWarnings(2);
    assert.equal(w.t,w.max);
    game.mode = 'playing';
    const hp = player.hp;
    player.invuln = 0;
    player.setPosition({x:w.x, y:w.y-160});
    boss.y -= 50;
    game.updateWarnings(w.max);
    assert.equal(player.hp,hp);
    assert.equal(game.rings.at(-1).y,w.y);
    trigger(boss,2);
    player.setPosition(game.warnings[0]);
    game.updateWarnings(1);
    assert.ok(player.hp < hp);
    assert.equal(game.warnings.length,0);
    trigger(boss,2);
    boss.applyControl('stun',1);
    assert.equal(game.warnings.length,0);
    boss.update(.3);
    trigger(boss,2);
    player.setPosition(game.map.spawn);
    const rings = game.rings.length;
    game.updateWarnings(1);
    assert.equal(game.warnings.length,0);
    assert.equal(game.rings.length,rings);
  });
}

test('un décès arrête les impacts simultanés et la reprise repart sans attaque en attente', () => {
  const {game, boss, player} = encounter('palace');
  player.invuln = 0;
  player.hp = 1;
  trigger(boss,2);
  let extra = 0;
  game.areaWarning(player.x,player.y,50,.7,()=>extra++);
  game.updateWarnings(1);
  assert.equal(game.mode,'gameover');
  game.updateWarnings(1);
  assert.equal(extra,0);
  game.restartArea();
  assert.equal(game.mode, 'playing');
  assert.equal(game.warnings.length,0);
  assert.equal(game.projectiles.length,0);
  assert.ok(game.enemies.every(e=>!e.windup));
});

test('un projectile létal met fin à la salve sans toucher les autres cibles après la victoire', () => {
  const {game, boss, player} = encounter();
  const extra = game.spawnEnemy('archer', boss.x, boss.y);
  game.projectile(player,boss.x,boss.y,0,0,8,boss.hp,1,{pierce:1});
  game.updateProjectiles(.01);
  assert.equal(game.mode,'victory');
  assert.equal(extra.hp,extra.maxHp);
  assert.equal(game.projectiles.length,0);
});

test('l’esquive parfaite restitue 12 de stabilité au maximum et divise le délai restant une seule fois', () => {
  for (const [mask,missing] of [['anonyme',30],['corneille',5]]) {
    const {boss,player} = encounter();
    player.mask = mask;
    player.invuln = 0;
    player.startDash();
    near(player.dodgeWindow,.12);
    player.update(.07);
    player.stability = player.maxStability - missing;
    const {hp,dashCD,stability} = player;
    for (let hit = 0; hit < 2; hit++) {
      assert.equal(player.takeDamage(1,boss),false);
      assert.equal(player.hp,hp);
      assert.equal(player.dodgeWindow,0);
      assert.equal(player.stability,Math.min(player.maxStability,stability + 12));
      near(player.dashCD,dashCD / 2);
    }
  }
});

test('la pause et les dangers du terrain ne déclenchent ni ne consomment une esquive parfaite', () => {
  const {game,boss,player} = encounter();
  player.invuln = 0;
  player.stability = 40;
  player.startDash();
  const {hp,stability,dashCD,dodgeWindow} = player;
  assert.ok(dodgeWindow > 0);
  game.mode = 'pause';
  game.update(.2);
  assert.equal(player.takeDamage(1,boss),false);
  game.mode = 'playing';
  assert.equal(player.takeDamage(1,boss,true),false);
  assert.equal(player.takeDamage(1,null,true),false);
  assert.equal(player.stability,stability);
  assert.equal(player.hp,hp);
  assert.equal(player.dashCD,dashCD);
  assert.equal(player.dodgeWindow,dodgeWindow);
});

test('l’invulnérabilité préalable ou une esquive tardive ne donnent aucun bonus', () => {
  for (const invuln of [0,.03,1]) {
    const {boss,player} = encounter();
    player.invuln = invuln;
    player.startDash();
    if (invuln === 0) player.update(.13);
    assert.ok(player.dashTimer > 0 && player.invuln > 0);
    assert.ok(player.dodgeWindow <= 0);
    player.stability = 40;
    const {hp,stability,dashCD} = player;
    assert.equal(player.takeDamage(1,boss),false);
    assert.equal(player.stability,stability);
    assert.equal(player.hp,hp);
    assert.equal(player.dashCD,dashCD);
  }
});

test('la frappe anticipée part une seule fois après le délai d’attaque ou la fin de la ruée', () => {
  for (const timer of ['attackCD','dashTimer']) {
    const {boss,player} = encounter();
    player[timer] = .08;
    player.strikeBuffer = .14;
    player.update(.04);
    assert.ok(player.strikeTime <= 0);
    near(player.strikeBuffer,.10);
    boss.x = player.x + 30 + (timer === 'dashTimer' ? 590 * .04 : 0);
    boss.y = player.y;
    player.update(.04);
    assert.ok(player.strikeTime > 0);
    assert.equal(player.strikeBuffer,0);
    const hp = boss.hp;
    assert.ok(hp < boss.maxHp);
    player.update(.3);
    assert.equal(boss.hp,hp);
    assert.ok(player.attackCD <= 0);
  }
});

test('une frappe anticipée expirée ou interrompue par une pause ne se rejoue pas', () => {
  for (const pause of [false,true]) {
    const {game,boss,player} = encounter();
    boss.x = player.x + 30;
    boss.y = player.y;
    player.attackCD = pause ? .06 : .18;
    player.strikeBuffer = .14;
    if (pause) {
      game.mode = 'pause';
      game.update(.01);
      game.mode = 'playing';
    } else {
      player.update(.15);
    }
    assert.ok(player.strikeBuffer <= 0);
    player.update(.07);
    assert.ok(player.attackCD <= 0);
    assert.ok(player.strikeTime <= 0);
    assert.equal(boss.hp,boss.maxHp);
  }
});
