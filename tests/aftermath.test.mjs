import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const regions = ['hub', 'city', 'forest', 'marsh', 'forge', 'archives', 'palace'];
const masks = ['anonyme', 'garde', 'corneille', 'phalene', 'crapaud', 'colosse', 'horloger', 'spectre'];
const slot = 'veilbound_save_v2';

function postgame(storage, ending = 'libre', house = 'public') {
  const game = launch(storage);
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  const flags = game.state.flags;
  for (const id of regions.slice(1, -1)) {
    flags['boss_' + id] = true;
    game.state.collected[id + '_mem_1'] = true;
  }
  game.player.unlocked = [...masks];
  game.player.sigils = ['Cloche', 'Racine', 'Marée', 'Braise', 'Nom'];
  game.player.memories = 5;
  flags.echo_city = true;
  if (house) flags['house13_' + house] = true;
  flags.finalDefeated = true;
  game.finishEnding(ending);
  game.returnFromEnding();
  return game;
}

function resume(storage) {
  const game = launch(storage);
  game.continueGame();
  game.closeDialogue();
  assert.equal(game.mode, 'playing');
  assert.equal(JSON.parse(storage.get(slot)).version, 2);
  return game;
}

function move(game, id) {
  game.enterMap(id);
  game.closeDialogue();
  assert.equal(game.map.id, id);
}

function find(game, type) {
  return game.map.entities.find(e => e.type === type);
}

function use(game, e) {
  assert.ok(e);
  game.player.setPosition(e);
  assert.equal(game.collides(game.player, e.x, e.y), false, e.id);
  game.updateInteraction();
  assert.equal(game.lastInteract, e, e.id);
  assert.ok(game.interactPrompt && !game.interactPrompt.includes('undefined'));
  game.interact(e);
}

function talk(game, e) {
  use(game, e);
  assert.equal(game.mode, 'dialogue');
  const text = game.dialogue.lines.join(' ');
  game.closeDialogue();
  return text;
}

function act(game, e, choice = 1) {
  game.player.setPosition(e);
  game.switchMask(e.step.mask);
  assert.equal(game.player.mask, e.step.mask);
  use(game, e);
  if (e.step.choice) {
    assert.equal(game.mode, 'choice');
    assert.equal(game.choiceIndex, 0);
    game.selectChoice(0);
    assert.ok(!game.state.flags[e.id]);
    assert.ok(!game.state.flags['dawn_' + game.map.id]);
    use(game, e);
    game.saveGame(false);
    game.selectChoice(choice);
  }
  assert.equal(game.mode, 'dialogue', e.id);
  game.closeDialogue();
}

test('lendemains · la campagne avant le choix final ne déclenche aucun chantier', () => {
  const game = launch();
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  game.state.flags.finalDefeated = true;
  for (const id of regions) {
    move(game, id);
    assert.equal(find(game, 'neighbor'), undefined);
    assert.equal(find(game, 'dawn'), undefined);
    assert.equal(find(game, 'refuge'), undefined);
    assert.equal(game.aftermathHint(id), '');
  }
  assert.deepEqual({ ...game.aftermathProgress() }, { done: 0, total: 7 });
});

for (const [ending, route, house, cityStart] of [
  ['libre', 1, 'public', 'registre'],
  ['sans_masque', 2, 'private', 'loquet'],
  ['gardien', 1, 'private', 'refus'],
]) {
  test('lendemains · sept refuges, quatre passages et récompenses uniques sous ' + ending, () => {
    const storage = new Map();
    let game = postgame(storage, ending, house);
    const before = { ...game.progress() };
    const shards = game.player.shards;
    assert.equal(before.total, 37);
    for (const [index, id] of regions.entries()) {
      move(game, id);
      assert.equal(game.aftermathProgress().done, index);
      const beforeWorker = find(game, 'neighbor');
      const site = find(game, 'refuge');
      assert.equal(site.built, false);
      assert.ok(talk(game, beforeWorker).includes(game.aftermathHint(id)));
      assert.ok(talk(game, site).includes(game.aftermathHint(id)));
      assert.ok(game.regionHint(game.atlasRegions()[index]).includes(game.aftermathHint(id)));
      assert.equal(game.getObjective(), game.aftermathHint(id));
      game.drawAftermath();
      for (const e of [site, beforeWorker, find(game, 'dawn')]) assert.equal(game.drawAftermathEntity(e), true);
      assert.equal(game.drawAftermathEntity(find(game, 'portal')), false);
      if (id === 'city') {
        assert.equal(site.tx, house === 'public' ? 23 : 31);
        assert.equal(find(game, 'dawn').step.key, cityStart);
      }
      const count = [2, 2, 2, 4, 2, 2, 7][index];
      for (let n = 0; n < count; n++) {
        const step = find(game, 'dawn');
        assert.ok(step, id + ' ' + n);
        if (id === 'palace') assert.equal(step.step.mask, masks[n + 1]);
        game.player.setPosition(step);
        game.switchMask(step.step.mask === 'anonyme' ? 'garde' : 'anonyme');
        talk(game, step);
        assert.ok(!game.state.flags[step.id]);
        assert.equal(game.player.shards, shards + index);
        act(game, step, route);
        const paid = game.player.shards;
        game.interact(step);
        assert.equal(game.player.shards, paid);
        assert.equal(game.mode, 'playing');
        game = resume(storage);
        assert.equal(game.map.id, id);
        assert.equal(game.player.shards, shards + index + Number(n + 1 === count));
      }
      assert.equal(find(game, 'dawn'), undefined);
      assert.equal(game.aftermathProgress().done, index + 1);
      const home = find(game, 'refuge');
      const worker = find(game, 'neighbor');
      assert.equal(home.built, true);
      assert.notDeepEqual([worker.tx, worker.ty], [beforeWorker.tx, beforeWorker.ty]);
      assert.equal(game.drawAftermathEntity(home), true);
      game.drawAftermath();
      const story = talk(game, worker);
      if (id === 'archives') assert.ok(story.includes(route === 1 ? 'auteurs' : 'emprunteurs'));
      if (id === 'forest') assert.ok(story.includes(route === 1 ? 'clairière' : 'troisième souche'));
      if (id !== 'hub' && id !== 'palace') assert.ok(game.journalText(id + '_mem_1').includes(home.name));
      if (id === 'forest') {
        for (let x = 16; x <= 20; x++) assert.equal(game.tileAt(x, route === 1 ? 12 : 16), 'd');
        assert.equal(game.tileAt(16, route === 1 ? 16 : 12), 'V');
      }
      if (id === 'marsh') for (let x = 15; x <= 22; x++) assert.equal(game.tileAt(x, 12), 'd');
      if (id === 'forge') assert.equal(game.tileAt(30, 14), 'd');
      if (id === 'archives') assert.equal(game.tileAt(29, 14), 'd');
      game.player.hp = 1;
      game.player.stability = 1;
      game.player.poison = 4;
      talk(game, home);
      assert.equal(game.player.poison, 0);
      assert.equal(game.player.hp, game.player.maxHp);
      assert.equal(game.player.stability, game.player.maxStability);
      game = resume(storage);
      assert.equal(game.player.x, home.x);
      assert.equal(game.player.y, home.y);
      talk(game, find(game, 'refuge'));
      assert.equal(game.player.shards, shards + index + 1);
      assert.deepEqual({ ...game.progress() }, before);
      game.render();
    }
    const exits = game.map.entities.filter(e => e.id === 'dawn_return');
    assert.equal(exits.length, 1);
    use(game, exits[0]);
    assert.equal(game.map.id, 'hub');
    assert.equal(game.aftermathProgress().done, 7);
    const weaver = game.map.entities.find(e => e.id === 'tisseuse');
    assert.ok(talk(game, weaver).includes('bobine'));
    assert.equal(resume(storage).state.flags.dawn_thread, true);
    assert.ok(talk(game, weaver).includes('nom'));
    assert.equal(game.player.shards, shards + 7);
  });
}

test('lendemains · une ancienne v2 sans inscription découvre le chantier en confirmant le billet', () => {
  const storage = new Map();
  postgame(storage, 'gardien', null);
  const game = resume(storage);
  move(game, 'city');
  assert.equal(find(game, 'refuge'), undefined);
  assert.ok(game.getObjective().includes('Carillon'));
  game.switchMask('corneille');
  use(game, find(game, 'house'));
  game.selectChoice(1);
  game.closeDialogue();
  assert.equal(find(game, 'refuge').tx, 31);
  assert.equal(find(game, 'dawn').step.key, 'refus');
  assert.equal(resume(storage).houseDecision(), 'private');
});

test('lendemains · les trois roseaux se retrouvent dans le désordre, même après une interruption', () => {
  const storage = new Map();
  let game = postgame(storage);
  move(game, 'marsh');
  for (const key of ['lune', 'trait', 'cercle']) {
    assert.ok(!game.map.entities.some(e => e.step?.key === 'aveu'));
    act(game, game.map.entities.find(e => e.step?.key === key));
    game = resume(storage);
  }
  assert.equal(find(game, 'dawn').step.key, 'aveu');
});

test('lendemains · le balancier exige le vrai don disponible et sa dépense de stabilité', () => {
  const game = postgame(new Map());
  move(game, 'forge');
  const clock = find(game, 'dawn');
  game.switchMask('horloger');
  game.player.powerCD = 1;
  use(game, clock);
  assert.ok(!game.state.flags[clock.id]);
  game.player.powerCD = 0;
  game.player.stability = 0;
  use(game, clock);
  assert.ok(!game.state.flags[clock.id]);
  game.player.stability = game.player.maxStability;
  act(game, clock);
  assert.ok(game.player.stability < game.player.maxStability);
  assert.equal(find(game, 'dawn').step.key, 'gaine');
});

test('lendemains · le dernier geste se conserve en mémoire si le quota est épuisé, sans récompense en double', () => {
  const storage = new Map();
  const game = postgame(storage);
  const shards = game.player.shards;
  act(game, find(game, 'dawn'));
  storage.set = () => { throw new Error('QuotaExceededError'); };
  const last = find(game, 'dawn');
  game.switchMask('anonyme');
  use(game, last);
  assert.ok(game.dialogue.lines.join(' ').includes('Sauvegarde impossible'));
  game.closeDialogue();
  assert.equal(game.player.shards, shards + 1);
  const wake = talk(game, find(game, 'refuge'));
  assert.ok(wake.includes('pas pu enregistrer'));
  delete storage.set;
  assert.equal(game.saveGame(false), true);
  const saved = resume(storage);
  assert.equal(saved.player.shards, shards + 1);
  assert.equal(find(saved, 'dawn'), undefined);
  assert.equal(find(saved, 'refuge').built, true);
});

test('lendemains · après reconstruction, la passerelle, la digue et la cloison se traversent à pied', () => {
  const storage = new Map();
  let game = postgame(storage, 'sans_masque');
  for (const [id, start, end, y] of [['forest', 15, 21, 12], ['marsh', 14, 23, 12], ['archives', 28, 30, 14]]) {
    move(game, id);
    for (let n = 0; n < 4 && find(game, 'dawn'); n++) act(game, find(game, 'dawn'));
    game = resume(storage);
    const p = game.player;
    p.setPosition({ x: (start + .5) * 40, y: (y + .5) * 40 });
    game.switchMask('anonyme');
    for (let i = 0; i < (end - start) * 10; i++) game.moveActor(p, 4, 0);
    assert.equal(p.x, (end + .5) * 40);
    assert.equal(game.collides(p, p.x, p.y), false);
  }
});
