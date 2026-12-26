import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const route = ['city', 'forest', 'marsh', 'forge', 'archives', 'palace'];
const seals = ['Cloche', 'Racine', 'Marée', 'Braise', 'Nom'];
const faces = ['anonyme', 'garde', 'corneille', 'phalene', 'crapaud', 'colosse', 'horloger', 'spectre'];
const slot = 'veilbound_save_v2';
const center = (x, y) => ({ x: (x + .5) * 40, y: (y + .5) * 40 });

function start(storage) {
  const game = launch(storage);
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  assert.equal(game.map.id, 'hub');
  return game;
}

function travel(game, target) {
  const portal = game.map.entities.find(e => e.type === 'portal' && e.target === target);
  assert.ok(portal, 'Portail absent vers ' + target);
  game.player.setPosition(portal);
  game.updateInteraction();
  assert.equal(game.lastInteract, portal);
  game.interact(portal);
  game.closeDialogue();
}

function checkFrame(game, mode) {
  assert.equal(game.mode, mode);
  game.update(1 / 60);
  game.render();
}

test('la campagne relie les sept cartes, les six victoires et les trois conclusions persistantes', () => {
  const storage = new Map();
  const game = start(storage);
  const opened = new Set();
  assert.deepEqual({ ...game.progress() }, {
    bosses: 0, masks: 0, memories: 0, chests: 0, upgrades: 0, ending: 0, total: 37, done: 0,
  });
  travel(game, 'palace');
  assert.equal(game.map.id, 'hub');
  for (const [i, id] of route.entries()) {
    assert.equal(game.nodeUnlocked(id), true);
    if (i + 1 < route.length) assert.equal(game.nodeUnlocked(route[i + 1]), false);
    travel(game, id);
    assert.equal(game.map.id, id);
    for (const shrine of game.map.entities.filter(e => e.type === 'shrine')) {
      game.player.setPosition(shrine);
      game.interact(shrine);
      checkFrame(game, 'maskUnlock');
      game.acceptMaskUnlock();
      assert.equal(game.player.mask, shrine.mask);
    }
    const boss = game.enemies.find(enemy => enemy.bossKind);
    const hp = boss.hp;
    boss.takeDamage(hp);
    assert.equal(boss.hp, hp, 'Le boss doit être protégé hors de son arène');
    game.player.setPosition(boss);
    const shards = game.player.shards;
    boss.takeDamage(hp);
    checkFrame(game, 'victory');
    boss.die();
    assert.equal(game.player.shards, shards + 5);
    assert.deepEqual([...game.player.sigils], seals.slice(0, i + 1));
    const resumed = launch(storage);
    resumed.continueGame();
    assert.equal(resumed.player.shards, shards + 5);
    assert.equal(resumed.progress().bosses, i + 1);
    assert.deepEqual({ ...resumed.progress() }, { ...game.progress() });
    assert.equal(resumed.enemies.some(e => e.bossKind), false);
    if (id !== 'palace') {
      const portal = resumed.map.entities.find(e => e.type === 'portal' && e.runtime);
      assert.equal(portal?.target, 'hub');
      assert.equal(resumed.collides(resumed.player, portal.x, portal.y), false);
    }
    if (id === 'city') {
      assert.equal(resumed.player.mask, 'corneille');
      assert.equal(resumed.player.unlocked.filter(m => m === 'corneille').length, 1);
    }
    game.updateVictory(2);
    game.continueVictory();
    if (id === 'city') game.acceptMaskUnlock();
    if (id !== 'palace') {
      for (const item of game.map.entities.filter(e => e.kind === 'memory')) {
        game.player.setPosition(item);
        game.collectPickups();
        game.closeDialogue();
      }
      collectChests(game, opened);
      travel(game, 'hub');
    }
  }
  assert.deepEqual([...game.player.unlocked].sort(), [...faces].sort());
  assert.equal(game.player.memories, 5);
  checkFrame(game, 'choice');
  assert.deepEqual({ ...game.progress() }, {
    bosses: 6, masks: 7, memories: 5, chests: 10, upgrades: 0, ending: 0, total: 37, done: 28,
  });
  for (const [i, ending] of ['libre', 'sans_masque', 'gardien'].entries()) {
    const fork = new Map(storage);
    const branch = launch(fork);
    branch.continueGame();
    if (branch.mode !== 'choice') {
      const throne = branch.map.entities.find(e => e.type === 'endingPedestal');
      assert.ok(throne, 'Après une interruption, le trône doit permettre de choisir');
      branch.interact(throne);
    }
    branch.selectChoice(i);
    checkFrame(branch, 'ending');
    assert.equal(branch.progress().done, 29);
    branch.returnFromEnding();
    travel(branch, 'palace');
    const chests = new Set(opened);
    collectChests(branch, chests);
    assert.equal(chests.size, 11);
    travel(branch, 'hub');
    branch.interact(branch.map.entities.find(e => e.type === 'loom'));
    for (const mask of faces.slice(1)) branch.purchaseUpgrade(mask);
    const loaded = launch(fork);
    loaded.continueGame();
    assert.equal(loaded.map.id, 'hub');
    assert.equal(loaded.state.ending, ending);
    assert.deepEqual([...loaded.player.sigils], seals);
    assert.equal(loaded.player.memories, 5);
    for (const key of chests) assert.equal(loaded.state.collected[key], true);
    for (const mask of faces.slice(1)) assert.equal(loaded.player.upgraded(mask), true);
    assert.deepEqual({ ...loaded.progress() }, {
      bosses: 6, masks: 7, memories: 5, chests: 11, upgrades: 7, ending: 1, total: 37, done: 37,
    });
  }
});

test('le Maréchal ne tire pas sur un joueur hors de l’arène, même après une première rencontre', () => {
  const game = start();
  travel(game, 'city');
  const boss = game.enemies.find(enemy => enemy.bossKind);
  const doorway = center(38, 11);
  game.player.setPosition(doorway);
  assert.equal(game.playerInsideBossArena(), false);
  boss.update(.02);
  assert.equal(game.bossActive, null);
  game.player.setPosition(boss);
  boss.update(.02);
  assert.equal(game.bossActive, boss);
  game.updateBossIntro(3);
  game.player.setPosition(doorway);
  boss.stateTimer = 0;
  for (let frame = 0; frame < 180; frame++) boss.update(1 / 60);
  assert.equal(game.projectiles.length, 0);
  assert.equal(game.warnings.length, 0);
  assert.equal(game.player.hp, game.player.maxHp);
});

function collectChests(game, opened) {
  for (const chest of game.map.entities.filter(e => e.type === 'chest')) {
    game.player.setPosition(chest);
    game.switchMask(chest.requires);
    game.interact(chest);
    assert.equal(game.state.collected[chest.id], true, chest.id);
    opened.add(chest.id);
  }
}

test('la sauvegarde v1 est migrée, bornée et restaurée depuis une copie si le JSON est corrompu', () => {
  const storage = new Map([['veilbound_save_v1', JSON.stringify({
    version: 1, seenIntro: true, mapId: 'inconnu', flags: { boss_city: true },
    player: { unlocked: ['garde', 'garde', 'intrus'], mask: 'intrus', hp: 300, maxHp: 10, shards: -4 },
    checkpoint: { mapId: 'hub', x: 99999, y: 99999 },
  })]]);
  const game = launch(storage);
  game.continueGame();
  assert.equal(JSON.parse(storage.get(slot)).version, 2);
  assert.equal(game.map.id, 'hub');
  assert.equal(game.player.mask, 'anonyme');
  assert.deepEqual([...game.player.unlocked].sort(), ['anonyme', 'corneille', 'garde']);
  assert.deepEqual([...game.player.sigils], ['Cloche']);
  assert.equal(game.player.hp, 10);
  assert.equal(game.player.shards, 0);
  assert.equal(game.collides(game.player, game.player.x, game.player.y), false);
  game.player.shards = 16;
  game.saveGame(false);
  game.player.shards = 17;
  game.saveGame(false);
  storage.set(slot, '{');
  const recovered = launch(storage);
  recovered.continueGame();
  assert.equal(recovered.player.shards, 16);
});

test('la reprise rejoue une introduction interrompue sans lancer directement le combat', () => {
  const storage = new Map();
  const game = launch(storage);
  game.newGame();
  game.advanceIntro();
  game.advanceIntro();
  const loaded = launch(storage);
  loaded.continueGame();
  checkFrame(loaded, 'intro');
  assert.equal(loaded.introIndex, 2);
});

test('un stockage saturé empêche de quitter en perdant la progression active', () => {
  const storage = new Map();
  const game = start(storage);
  const saved = storage.get(slot);
  storage.set = () => { throw new Error('QuotaExceededError'); };
  game.player.shards = 13;
  game.mode = 'pause';
  game.activatePauseOption('QUITTER AU TITRE');
  assert.equal(game.mode, 'pause');
  assert.equal(game.player.shards, 13);
  assert.equal(storage.get(slot), saved);
});

test('le miroir restaure la position, une défaite compte une fois, le redémarrage manuel ne compte pas', () => {
  const storage = new Map();
  const game = start(storage);
  const mirror = game.map.entities.find(e => e.type === 'savepoint');
  game.player.setPosition(mirror);
  game.interact(mirror);
  const loaded = launch(storage);
  loaded.continueGame();
  assert.equal(loaded.player.x, mirror.x);
  assert.equal(loaded.player.y, mirror.y);
  loaded.player.invuln = 0;
  loaded.player.takeDamage(500);
  checkFrame(loaded, 'gameover');
  loaded.restartArea();
  loaded.restartArea();
  assert.equal(loaded.state.deaths, 1);
  assert.equal(loaded.player.hp, loaded.player.maxHp);
  assert.equal(loaded.player.y, mirror.y);
});

test('un ennemi vaincu ne paie qu’une fois et les invocations ne produisent pas d’éclats', () => {
  const game = start();
  travel(game, 'city');
  const first = game.enemies.find(e => !e.bossKind);
  first.die();
  const reward = game.player.shards;
  assert.ok(reward > 0);
  game.restartArea();
  game.enemies.find(e => e.rewardId === first.rewardId).die();
  assert.equal(game.player.shards, reward);
  game.spawnEnemy('leech', 240, 240).die();
  assert.equal(game.player.shards, reward);
});

test('tous les objets et personnages sont reliés au départ, une fois les seuils franchissables', () => {
  const game = start();
  const trapped = [];
  for (const id of ['hub', ...route]) {
    game.enterMap(id);
    const { spawn, entities } = game.map;
    const queue = [[Math.floor(spawn.x / 40), Math.floor(spawn.y / 40)]];
    const visited = new Set();
    for (const [x, y] of queue) {
      const key = x + ',' + y;
      if (visited.has(key) || ['#', 'Q'].includes(game.tileAt(x, y))) continue;
      visited.add(key);
      queue.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
    }
    for (const item of entities) {
      if (!visited.has(item.tx + ',' + item.ty)) trapped.push(id + '/' + (item.id ?? item.name));
    }
  }
  assert.deepEqual(trapped, []);
});

test('la Forge exige le Colosse et l’Horloger et sauvegarde les deux transformations de terrain', () => {
  const storage = new Map();
  const game = start(storage);
  game.enterMap('forge');
  game.closeDialogue();
  const player = game.player;
  for (const [mask, x, before, after] of [['colosse', 15, 'B', '.'], ['horloger', 34, 'R', 'r']]) {
    const shrine = game.map.entities.find(e => e.mask === mask);
    game.interact(shrine);
    game.acceptMaskUnlock();
    player.setPosition(center(x - 1, 12));
    player.powerCD = 0;
    assert.equal(game.tileAt(x, 12), before);
    player.power();
    assert.equal(game.tileAt(x, 12), after);
  }
  const reloaded = launch(storage);
  reloaded.continueGame();
  assert.equal(reloaded.tileAt(15, 12), '.');
  for (let x = 34; x <= 39; x++) assert.equal(reloaded.tileAt(x, 12), 'r');
});

for (const [mask, x, tile] of [['garde', 13, 'G'], ['phalene', 23, 'V'], ['crapaud', 35, '~'], ['spectre', 64, 'S']]) {
  test('une rupture en plein passage laisse l’Anonyme sur un sol sûr (' + mask + ')', () => {
    const game = start();
    game.enterMap('palace');
    game.closeDialogue();
    game.unlockMask(mask);
    game.acceptMaskUnlock();
    const p = game.player;
    p.setPosition(center(x, 13));
    if (mask === 'spectre') p.power();
    assert.equal(game.tileAtWorld(p.x, p.y), tile);
    assert.equal(game.collides(p, p.x, p.y), false);
    game.forceMaskBreak();
    assert.equal(p.mask, 'anonyme');
    assert.equal(game.collides(p, p.x, p.y), false);
  });
}

test('la fin de phase dans une cloison ne piège pas le Spectre', () => {
  const game = start();
  game.enterMap('archives');
  game.closeDialogue();
  game.unlockMask('spectre');
  game.acceptMaskUnlock();
  const p = game.player;
  p.power();
  p.setPosition(center(29, 12));
  p.phase = 0.01;
  game.updatePlaying(0.02);
  assert.equal(game.collides(p, p.x, p.y), false);
});

test('l’éveil débite exactement cinq éclats et le journal restitue le souvenir ramassé', () => {
  const storage = new Map();
  const game = start(storage);
  travel(game, 'city');
  game.interact(game.map.entities.find(e => e.type === 'shrine'));
  game.acceptMaskUnlock();
  const memory = game.map.entities.find(e => e.kind === 'memory');
  game.player.setPosition(memory);
  game.collectPickups();
  assert.equal(game.player.memories, 1);
  game.closeDialogue();
  game.collectPickups();
  assert.equal(game.player.memories, 1);
  travel(game, 'hub');
  game.player.shards = 10;
  game.interact(game.map.entities.find(e => e.type === 'loom'));
  checkFrame(game, 'upgrade');
  game.purchaseUpgrade('garde');
  game.purchaseUpgrade('garde');
  assert.equal(game.player.shards, 5);
  const loaded = launch(storage);
  loaded.continueGame();
  assert.equal(loaded.player.upgraded('garde'), true);
  assert.equal(loaded.state.collected[memory.id], true);
  loaded.activatePauseOption('SOUVENIRS');
  checkFrame(loaded, 'journal');
  assert.equal(loaded.journalRects.length, 1);
});

test('la bile du Crapaud ne touche que les ennemis et le poison s’éteint hors de la mare', () => {
  const game = start();
  travel(game, 'city');
  game.unlockMask('crapaud');
  game.acceptMaskUnlock();
  const p = game.player;
  const enemy = game.enemies[0];
  p.invuln = 0;
  p.power();
  const pool = game.puddles[0];
  enemy.x = pool.x;
  enemy.y = pool.y;
  game.updatePuddles(.05);
  assert.equal(p.hp, p.maxHp);
  assert.ok(enemy.hp < enemy.maxHp && enemy.poison > 0);
  enemy.stun = 10;
  for (let i = 0; i < 50; i++) enemy.update(.05);
  assert.ok(enemy.poison <= 0);
  const after = enemy.hp;
  for (let i = 0; i < 40; i++) enemy.update(.05);
  assert.equal(enemy.hp, after);
  game.puddles = [{ ...pool, owner: 'enemy', tick: 0, x: p.x, y: p.y }];
  game.updatePuddles(.05);
  assert.ok(p.hp < p.maxHp);
});

test('la herse du Palais demande une ruée de la Corneille et libère le joueur en fin de course', () => {
  const game = start();
  game.enterMap('palace');
  game.closeDialogue();
  const p = game.player;
  assert.equal(game.tileSolid('C', p, true), true);
  game.unlockMask('corneille');
  game.acceptMaskUnlock();
  assert.equal(game.tileSolid('C', p, false), true);
  assert.equal(game.tileSolid('C', p, true), false);
  p.setPosition(center(15, 13));
  p.startDash();
  for (let i = 0; i < 20; i++) game.updatePlaying(1 / 60);
  assert.ok(p.x > 19 * 40 + p.r);
  assert.equal(game.collides(p, p.x, p.y), false);
});

test('les masques insuffisants laissent les portes du Palais fermées, même après la Cité', () => {
  const game = start();
  game.state.flags.boss_city = true;
  game.enterMap('palace');
  game.closeDialogue();
  const p = game.player;
  for (const tile of ['G', 'C', 'V', '~', 'S', 'R', 'Q', 'B']) {
    assert.equal(game.tileSolid(tile, p), true, tile);
  }
  game.unlockMask('phalene');
  game.acceptMaskUnlock();
  assert.equal(game.tileSolid('V', p), false);
  assert.equal(game.tileSolid('Q', p), true);
  assert.equal(game.tileSolid('R', p), true);
});

for (const [id, witness, mask] of [
  ['city', 'sentinelle_city', 'garde'],
  ['forest', 'enfant_racine', 'phalene'],
  ['marsh', 'medecin_marais', 'crapaud'],
  ['forge', 'automate_forge', 'horloger'],
  ['archives', 'archiviste', 'spectre'],
]) {
  test('le témoignage de ' + witness + ' enrichit une seule fois le journal après la victoire', () => {
    const storage = new Map();
    const game = start(storage);
    game.enterMap(id);
    game.closeDialogue();
    game.unlockMask(mask);
    game.acceptMaskUnlock();
    const npc = game.map.entities.find(e => e.id === witness);
    const memory = game.map.entities.find(e => e.id === id + '_mem_1');
    const flag = 'echo_' + id;
    const listen = () => {
      game.player.setPosition(npc);
      game.interact(npc);
      assert.equal(game.mode, 'dialogue');
    };
    game.state.flags['boss_' + id] = true;
    listen();
    game.closeDialogue();
    assert.ok(!game.state.flags[flag], 'Souvenir absent');
    delete game.state.flags['boss_' + id];
    game.player.setPosition(memory);
    game.collectPickups();
    game.closeDialogue();
    listen();
    game.closeDialogue();
    assert.ok(!game.state.flags[flag], 'Gardien encore présent');
    game.state.flags['boss_' + id] = true;
    game.switchMask('anonyme');
    listen();
    game.closeDialogue();
    assert.ok(!game.state.flags[flag], 'Mauvais visage');
    game.switchMask(mask);
    const shards = game.player.shards;
    const before = game.journalText(memory.id);
    const done = game.progress().done;
    listen();
    assert.ok(!game.state.flags[flag], 'La réponse attend la fermeture du dialogue');
    game.closeDialogue();
    assert.equal(game.state.flags[flag], true);
    const extended = game.journalText(memory.id);
    assert.ok(extended.includes(before) && extended.length > before.length);
    listen();
    game.closeDialogue();
    assert.equal(game.journalText(memory.id), extended);
    assert.equal(game.player.shards, shards);
    assert.equal(game.progress().done, done);
    const resumed = launch(storage);
    resumed.continueGame();
    assert.equal(resumed.state.flags[flag], true);
    assert.equal(resumed.journalText(memory.id), extended);
    assert.equal(resumed.player.shards, shards);
  });
}

test('la herse de la Cité apparaît après le Maréchal puis reste ouverte après le coffre de la Corneille', () => {
  const storage = new Map();
  const game = start(storage);
  travel(game, 'city');
  for (const x of [18, 19]) assert.notEqual(game.tileAt(x, 15), 'C');
  game.state.flags.boss_city = true;
  game.unlockMask('corneille');
  game.acceptMaskUnlock();
  game.enterMap('city');
  for (const x of [18, 19]) assert.equal(game.tileAt(x, 15), 'C');
  const chest = game.map.entities.find(e => e.id === 'city_chest_crow');
  game.player.setPosition(chest);
  game.interact(chest);
  assert.equal(game.state.collected[chest.id], true);
  const resumed = launch(storage);
  resumed.continueGame();
  assert.equal(resumed.map.id, 'city');
  resumed.switchMask('anonyme');
  for (const x of [18, 19]) {
    assert.equal(resumed.tileSolid(resumed.tileAt(x, 15), resumed.player), false);
  }
});
