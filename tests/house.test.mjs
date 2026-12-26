import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

function approach(game, id) {
  const entity = game.map.entities.find(item => item.id === id);
  assert.ok(entity, id);
  game.player.setPosition(entity);
  game.updateInteraction();
  assert.equal(game.lastInteract, entity);
  assert.ok(game.interactPrompt);
  game.interact(game.lastInteract);
}

function read(game, id) {
  approach(game, id);
  assert.equal(game.mode, 'dialogue');
  const message = game.dialogue.lines.join(' ');
  game.closeDialogue();
  return message;
}

function start(storage) {
  const game = launch(storage);
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  game.enterMap('city');
  game.closeDialogue();
  approach(game, 'mask_garde');
  game.acceptMaskUnlock();
  return game;
}

function defeatMarshal(game) {
  const boss = game.enemies.find(enemy => enemy.bossKind === 'marshal');
  game.player.setPosition(boss);
  boss.takeDamage(boss.hp);
  game.updateVictory(2);
  game.continueVictory();
  game.acceptMaskUnlock();
  assert.equal(game.player.mask, 'corneille');
}

function recoverMemory(game) {
  const memory = game.map.entities.find(item => item.id === 'city_mem_1');
  game.player.setPosition(memory);
  game.collectPickups();
  game.closeDialogue();
  assert.equal(game.state.collected.city_mem_1, true);
}

function discover(storage) {
  const game = start(storage);
  recoverMemory(game);
  defeatMarshal(game);
  game.switchMask('garde');
  read(game, 'sentinelle_city');
  assert.equal(game.state.flags.echo_city, true);
  return game;
}

test('maison · le souvenir seul puis la victoire seule ne déclenchent aucune inscription', () => {
  const early = start();
  assert.ok(read(early, 'house13').includes('fenêtre est noire'));
  recoverMemory(early);
  assert.ok(read(early, 'thirteenth').includes('effilochée'));
  read(early, 'sentinelle_city');
  assert.ok(!early.state.flags.echo_city);
  assert.equal(early.houseDecision(), null);

  const game = start();
  defeatMarshal(game);
  const shards = game.player.shards;
  assert.ok(read(game, 'contrebandiere').includes('treize'));
  read(game, 'contrebandiere');
  assert.equal(game.player.shards, shards + 4);
  assert.ok(read(game, 'thirteenth').includes('livre'));
  recoverMemory(game);
  assert.ok(read(game, 'house13').includes('Sentinelle'));
  read(game, 'sentinelle_city');
  assert.ok(!game.state.flags.echo_city);
  game.switchMask('garde');
  approach(game, 'sentinelle_city');
  assert.ok(!game.state.flags.echo_city);
  game.closeDialogue();
  assert.ok(game.state.flags.echo_city);
  assert.ok(game.getObjective().includes('Carillon'));
  game.switchMask('anonyme');
  const clue = read(game, 'thirteenth');
  assert.ok(clue.includes('Garde') && clue.includes('Corneille'));
  assert.equal(game.houseDecision(), null);
});

test('maison · une sauvegarde v2 après le Palais sans inscription permet encore les deux gestes', () => {
  const storage = new Map();
  const game = discover(storage);
  game.state.flags.finalDefeated = true;
  game.finishEnding('libre');
  game.returnFromEnding();
  const old = JSON.parse(storage.get('veilbound_save_v2'));
  assert.equal(old.version, 2);
  assert.ok(!old.flags.house13_private && !old.flags.house13_public);
  const resumed = launch(storage);
  resumed.continueGame();
  resumed.enterMap('city');
  resumed.closeDialogue();
  for (const [mask, id] of [['garde', 'house13'], ['corneille', 'thirteenth']]) {
    resumed.switchMask(mask);
    approach(resumed, id);
    assert.equal(resumed.mode, 'choice');
    resumed.selectChoice(0);
    assert.equal(resumed.mode, 'playing');
    assert.equal(resumed.houseDecision(), null);
  }
  approach(resumed, 'house13');
  resumed.selectChoice(1);
  assert.equal(resumed.houseDecision(), 'private');
  resumed.closeDialogue();
  assert.ok(read(resumed, 'house13').includes('garde du matin'));
});

for (const [mask, target, decision, action] of [
  ['garde', 'thirteenth', 'public', 'SONNER'],
  ['corneille', 'house13', 'private', 'GLISSER LE BILLET'],
]) {
  test('maison · ' + action + ' persiste sans modifier les 37 étapes et réagit aux trois fins', () => {
    const storage = new Map();
    const game = discover(storage);
    game.switchMask(mask);
    const shards = game.player.shards;
    const before = { ...game.progress() };
    assert.equal(before.total, 37);
    approach(game, target);
    assert.equal(game.mode, 'choice');
    game.render();
    assert.equal(game.choiceIndex, 0);
    assert.equal(game.choice.options[0].title, 'ATTENDRE');
    assert.equal(game.choice.options[1].title, action);
    game.selectChoice(0);
    assert.equal(game.mode, 'playing');
    assert.equal(game.houseDecision(), null);
    game.saveGame(false);

    const waiting = launch(storage);
    waiting.continueGame();
    assert.equal(waiting.houseDecision(), null);
    waiting.switchMask(mask);
    approach(waiting, target);
    // Une mise en veille sauvegarde et remplace l’objet d’état, même en plein choix.
    waiting.saveGame(false);
    waiting.selectChoice(1);
    assert.equal(waiting.mode, 'dialogue');
    assert.equal(waiting.houseDecision(), decision);

    // Fermeture de l’onglet avant même la dernière réplique.
    const resumed = launch(storage);
    resumed.continueGame();
    assert.equal(resumed.houseDecision(), decision);
    assert.equal(resumed.state.flags['house13_' + decision], true);
    assert.ok(resumed.journalText('city_mem_1').includes(decision === 'public' ? 'sur la place' : 'Seule la treizième maison'));
    assert.ok(resumed.regionHint(resumed.atlasRegions().find(r => r.id === 'city')).includes('Éloi'));
    resumed.switchMask(mask === 'garde' ? 'corneille' : 'garde');
    for (const id of ['thirteenth', 'house13']) read(resumed, id);
    assert.equal(resumed.houseDecision(), decision);
    assert.equal(Object.keys(resumed.state.flags).filter(key => key.startsWith('house13_')).length, 1);
    assert.equal(resumed.player.shards, shards);
    assert.deepEqual({ ...resumed.progress() }, before);

    for (const [ending, line] of [
      ['libre', 'garde du matin'],
      ['sans_masque', 'ta paume'],
      ['gardien', 'à vous d’attendre'],
    ]) {
      resumed.state.flags.finalDefeated = true;
      resumed.finishEnding(ending);
      resumed.returnFromEnding();
      resumed.enterMap('city');
      resumed.closeDialogue();
      const after = read(resumed, 'house13');
      assert.ok(after.includes(line), ending);
      assert.ok(after.includes(decision === 'public' ? 'sur la place' : 'au revers de la porte'));
      assert.equal(resumed.houseDecision(), decision);
    }
  });
}
