import assert from 'node:assert/strict';
import test from 'node:test';
import { quotedValues, read } from './helpers.mjs';

const source = read('game.js');

test('les huit visages restent présents et ordonnés', () => {
  const order = source.match(/const\s+MASK_ORDER\s*=\s*\[([^\]]+)\]/)?.[1] ?? '';
  assert.deepEqual(quotedValues(order), ['anonyme', 'garde', 'corneille', 'phalene', 'crapaud', 'colosse', 'horloger', 'spectre']);
});

test('la campagne conserve ses sept zones et six gardiens', () => {
  const builders = source.match(/const\s+MAP_BUILDERS\s*=\s*\{([^}]+)\}/)?.[1] ?? '';
  for (const zone of ['hub', 'city', 'forest', 'marsh', 'forge', 'archives', 'palace']) {
    assert.match(builders, new RegExp(`\\b${zone}\\s*:`), `zone absente : ${zone}`);
  }
  const bossInfo = source.match(/const\s+BOSS_INFO\s*=\s*\{([\s\S]*?)\n\};/)?.[1] ?? '';
  for (const zone of ['city', 'forest', 'marsh', 'forge', 'archives', 'palace']) {
    assert.match(bossInfo, new RegExp(`\\b${zone}\\s*:`), `gardien absent : ${zone}`);
  }
});

test('les cinq sceaux déverrouillent le Palais dans l’ordre de campagne', () => {
  for (const sigil of ['Cloche', 'Racine', 'Marée', 'Braise', 'Nom']) assert.ok(source.includes(`'${sigil}'`));
  assert.match(source, /nodeUnlocked\s*\([^)]*\)\s*\{[\s\S]*?id===['"]forest['"][\s\S]*?boss_city/);
  assert.match(source, /id===['"]marsh['"][\s\S]*?boss_forest/);
  assert.match(source, /id===['"]forge['"][\s\S]*?boss_marsh/);
  assert.match(source, /id===['"]archives['"][\s\S]*?boss_forge/);
  assert.match(source, /id===['"]palace['"][\s\S]*?sigils\.length\s*>=\s*5/);
});

test('victoire, défaite, reprise et trois conclusions ont un état explicite', () => {
  for (const mode of ['victory', 'gameover', 'ending']) assert.ok(source.includes(`'${mode}'`), `mode absent : ${mode}`);
  for (const ending of ['libre', 'sans_masque', 'gardien']) assert.ok(source.includes(`${ending}:`), `conclusion absente : ${ending}`);
  assert.match(source, /continueGame\s*\(/);
  assert.match(source, /restartArea\s*\(/);
  assert.match(source, /state\.ending\s*=/);
});

test('les jalons majeurs déclenchent une sauvegarde automatique', () => {
  const saveCalls = source.match(/saveGame\s*\(\s*false\s*\)/g) ?? [];
  assert.ok(saveCalls.length >= 6, 'les changements majeurs doivent être sauvegardés automatiquement');
  assert.match(source, /unlockMask\s*\([^)]*\)[\s\S]*?saveGame\s*\(\s*false\s*\)/);
  assert.match(source, /boss_[^\n]+[\s\S]{0,900}?saveGame\s*\(\s*false\s*\)/);
});
