import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const regions = ['city','forest','marsh','forge','archives','palace'];

function encounter(map,storage = new Map(),reduced = false) {
  const game = launch(storage);
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  game.enterMap(map);
  game.closeDialogue();
  game.reducedMotion = reduced;
  const boss = game.enemies.find(e => e.bossKind);
  const a = game.map.bossArena;
  boss.x = a.x + a.w/2;
  boss.y = a.y + a.h/2;
  game.player.setPosition({x:boss.x,y:boss.y+140});
  boss.update(.01);
  assert.equal(game.mode,'bossIntro');
  game.updateBossIntro(.7);
  game.renderBossIntro();
  game.updateBossIntro(2.3);
  assert.equal(game.mode,'playing');
  assert.equal(game.bossIntro,null);
  assert.equal(boss.form,1);
  game.player.invuln = 0;
  return {game,boss,player:game.player};
}

function transform(boss,form) {
  const ratio = form === 2 ? .64 : .30;
  boss.takeDamage(boss.hp - boss.maxHp * ratio);
  assert.equal(boss.form,form);
  assert.ok(boss.formChange);
  boss.update(boss.formChange.duration);
  assert.equal(boss.formChange,null);
  assert.equal(boss.rite.step,1);
}

for (const [frame,map] of regions.entries()) {
  test(map + ' — les trois formes se succèdent et les gestes cessent à la victoire', () => {
    const {game,boss,player} = encounter(map);
    assert.equal(boss.guardian.frame,frame);
    assert.equal(new Set(boss.guardian.forms).size,3);
    const hp = player.hp;
    for (const form of [2,3]) {
      boss.takeDamage(.35*boss.maxHp);
      assert.equal(boss.form,form);
      const change = boss.formChange;
      assert.equal(change.from,form-1);
      assert.ok(game.accessibilityNotice.includes(boss.guardian.tells[form-1]));
      game.mode = 'pause';
      boss.update(5);
      assert.equal(change.remaining,change.duration);
      game.mode = 'playing';
      boss.update(change.duration/2);
      game.drawEnemy(boss);
      game.renderGuardianHUD(false);
      game.renderGuardianHUD(true);
      assert.equal(game.warnings.length,0);
      assert.equal(boss.windup,null);
      boss.update(change.duration/2);
      assert.equal(boss.formChange,null);
      assert.ok(boss.rite);
      assert.ok(game.warnings.length || boss.windup);
      game.drawEnemy(boss);
      assert.equal(player.hp,hp);
      assert.equal(game.mode,'playing');
    }
    const shards = player.shards;
    boss.takeDamage(boss.hp);
    boss.update(5);
    assert.equal(game.mode,'victory');
    assert.equal(player.shards,shards+5);
    assert.equal(game.warnings.length,0);
    assert.equal(game.projectiles.length,0);
    assert.equal(boss.rite,null);
  });

  test(map + ' — le gel, la sortie et la reprise annulent les gestes sans les rejouer', () => {
    const storage = new Map();
    const {game,boss,player} = encounter(map,storage,true);
    transform(boss,2);
    assert.equal(boss.applyControl('frozen',1),true);
    assert.equal(game.warnings.length,0);
    assert.equal(boss.rite,null);
    assert.equal(boss.windup,null);
    boss.update(.4);
    transform(boss,3);
    assert.equal(game.saveGame(false),true);
    const oldHp = player.hp;
    player.setPosition(game.map.spawn);
    boss.update(.03);
    game.updateWarnings(1);
    assert.equal(player.hp,oldHp);
    assert.equal(game.warnings.length,0);
    assert.equal(boss.windup,null);
    assert.equal(boss.rite,null);
    const restored = launch(storage);
    restored.continueGame();
    const resumed = restored.enemies.find(enemy=>enemy.bossKind);
    assert.equal(restored.map.id,map);
    assert.equal(resumed.hp,resumed.maxHp);
    assert.equal(resumed.form,1);
    assert.equal(resumed.formChange,null);
    assert.equal(restored.warnings.length,0);
    assert.equal(restored.projectiles.length,0);
  });

  test(map + ' — la forme finale reste esquivable et retourne au cycle normal', () => {
    const {game,boss,player} = encounter(map);
    transform(boss,3);
    const oldHp = player.hp;
    for (let frame=0;frame<220 && boss.rite;frame++) {
      // Marche à vitesse normale, sans invulnérabilité ni téléportation.
      const step = boss.rite.step;
      const distance = player.speed()/60;
      if (map==='city') {
        // Entrer dans l'intervalle de la première salve, puis reculer à la seconde annonce.
        if (frame < 24) game.moveActor(player,distance,0);
        else if (step === 2 && frame < 70) game.moveActor(player,0,distance);
      } else {
        const east = map==='forest' ? step===1 : step===2 && (map==='archives' || map==='marsh');
        game.moveActor(player,east ? distance : 0,east ? 0 : -distance);
      }
      boss.update(1/60);
      game.updateProjectiles(1/60);
      game.updateWarnings(1/60);
    }
    assert.equal(boss.rite,null);
    for (let frame=0;frame<180 && game.projectiles.length;frame++) game.updateProjectiles(1/60);
    assert.equal(player.hp,oldHp);
    assert.equal(game.warnings.length,0);
    assert.equal(game.mode,'playing');
    boss.update(.5);
    assert.equal(boss.pattern,1);
    assert.ok(boss.windup);
  });
}

test('les treize coups du Maréchal sont répartis en deux salves distinctes et interruptibles', () => {
  const {game,boss,player} = encounter('city');
  transform(boss,3);
  assert.equal(boss.windup.angles.length,6);
  boss.update(boss.windup.duration);
  assert.equal(game.projectiles.length,6);
  player.setPosition({x:boss.x+100,y:boss.y});
  boss.update(.23);
  assert.equal(boss.windup.angles.length,7);
  assert.equal(boss.windup.angles[0],0);
  boss.update(boss.windup.duration);
  assert.equal(game.projectiles.length,13);
});

test('la Biche croise deux axes et le Chœur suit les trois derniers pas', () => {
  const forest = encounter('forest');
  transform(forest.boss,3);
  assert.equal(forest.game.warnings.length,5);
  assert.equal(new Set(forest.game.warnings.map(w=>w.x)).size,1);
  forest.game.updateWarnings(.7);
  forest.boss.update(.85);
  assert.equal(forest.game.warnings.length,5);
  assert.equal(new Set(forest.game.warnings.map(w=>w.y)).size,1);
  const {game,boss,player} = encounter('marsh');
  transform(boss,3);
  for (let i=0;i<3;i++) {
    assert.equal(game.warnings.length,1);
    const warning = game.warnings[0];
    assert.equal(warning.x,player.x);
    assert.equal(warning.y,player.y);
    player.y -= 90;
    game.updateWarnings(.7);
    boss.update(.76);
  }
  assert.equal(game.warnings.length,0);
  assert.equal(player.hp,player.maxHp);
});

test('la Mère frappe les flancs puis le centre, les lames du Palais inversent leur ouverture', () => {
  const forge = encounter('forge');
  transform(forge.boss,3);
  const first = forge.game.warnings;
  assert.equal(first.length,2);
  assert.ok(first[0].x+first[0].r < forge.player.x-forge.player.r);
  assert.ok(first[1].x-first[1].r > forge.player.x+forge.player.r);
  forge.game.updateWarnings(.86);
  forge.boss.update(1.01);
  assert.equal(forge.game.warnings.length,1);
  assert.equal(forge.game.warnings[0].x,forge.player.x);
  const {game,boss,player} = encounter('palace');
  const hp = player.hp;
  transform(boss,3);
  assert.equal(game.warnings.length,3);
  const left = Math.min(...game.warnings.map(w=>w.x));
  player.x = left - 60;
  game.updateWarnings(.8);
  assert.equal(player.hp,hp);
  boss.update(.95);
  assert.equal(game.warnings.length,3);
  assert.equal(game.warnings[0].x,player.x);
});

test('le double du Prince échange sa place après le signal uniquement', () => {
  const {game,boss} = encounter('archives');
  transform(boss,3);
  const origin = boss.x, target = boss.rite.mirror;
  game.updateWarnings(.79);
  assert.equal(boss.x,origin);
  game.updateWarnings(.02);
  assert.equal(boss.x,target.x);
  assert.equal(boss.y,target.y);
  assert.equal(boss.rite.mirror,null);
  assert.equal(game.collides(boss,boss.x,boss.y),false);
  boss.update(1.05);
  assert.equal(boss.windup.kind,'charge');
  assert.equal(boss.applyControl('stun',1),true);
  assert.equal(boss.windup,null);
  assert.equal(boss.rite,null);
});

test('un coup létal pendant une transformation termine le combat sans seconde récompense', () => {
  const {game,boss,player} = encounter('city');
  const shards = player.shards;
  boss.takeDamage(.72*boss.maxHp);
  assert.equal(boss.form,3);
  assert.equal(boss.formChange.from,1);
  boss.takeDamage(boss.hp);
  boss.update(4);
  boss.die();
  assert.equal(player.shards,shards+5);
  assert.equal(game.mode,'victory');
  assert.equal(boss.formChange,null);
  assert.equal(boss.rite,null);
});

test('chaque geste de forme revient après trois séquences ordinaires', () => {
  for (const map of regions) {
    const {game,boss,player} = encounter(map);
    player.invuln = 30;
    transform(boss,2);
    const original = boss.rite;
    let previous = boss.pattern;
    let count = 0;
    for (let frame=0;frame<900;frame++) {
      boss.update(1/60);
      game.updateWarnings(1/60);
      if (boss.pattern !== previous) {
        count++;
        previous = boss.pattern;
      }
      if (boss.rite && boss.rite!==original) break;
    }
    assert.ok(boss.rite && boss.rite!==original,map);
    assert.equal(count,3,map);
    assert.equal(game.mode,'playing',map);
  }
});

test('la transition efface les tirs du gardien, conserve les renvois et reste interruptible', () => {
  const {game,boss} = encounter('city');
  boss.radial(10,235,1,'#ffd895');
  boss.update(boss.windup.remaining);
  const returned = game.projectiles[0];
  returned.owner = 'player';
  returned.x += 64;
  boss.takeDamage(.37*boss.maxHp);
  game.updateProjectiles(.01);
  assert.deepEqual([...game.projectiles],[returned]);
  assert.ok(boss.formChange);
  const hp = boss.hp;
  game.mode = 'pause';
  boss.takeDamage(hp);
  assert.equal(boss.hp,hp);
  game.mode = 'playing';
  assert.equal(boss.applyControl('stun',1),true);
  assert.equal(boss.form,2);
  assert.equal(boss.formChange,null);
  assert.equal(boss.rite,null);
});

test('les éclats du Conservateur ne drainent la stabilité qu’en cas de blessure', () => {
  const {game,boss,player} = encounter('palace');
  transform(boss,3);
  boss.cancelAttack();
  const stability = player.stability;
  boss.pattern = 0;
  boss.stateTimer = 0;
  boss.update(.01);
  boss.update(boss.windup.duration);
  assert.equal(game.projectiles.length,9);
  assert.equal(player.stability,stability);
  const shot = game.projectiles[4];
  assert.equal(shot.drain,8);
  game.projectiles = [shot];
  player.setPosition(shot);
  player.block = 1;
  game.updateProjectiles(.001);
  assert.equal(shot.owner,'player');
  assert.equal(player.stability,stability);
  player.block = 0;
  shot.owner = 'enemy';
  game.updateProjectiles(.001);
  assert.equal(player.stability,stability-8);
});
