import assert from 'node:assert/strict';
import test from 'node:test';
import { read } from './helpers.mjs';

const source = read('game.js');

test('la sauvegarde expose un schéma entier et une clé locale versionnée', () => {
  const declaredVersion = source.match(/const\s+SAVE_VERSION\s*=\s*(\d+)/)?.[1];
  const stateVersion = source.match(/function\s+freshState\s*\(\)\s*\{[\s\S]*?\bversion\s*:\s*(?:SAVE_VERSION|(\d+))/)?.[1];
  const version = Number.parseInt(declaredVersion ?? stateVersion ?? '', 10);
  const keyVersion = Number.parseInt(source.match(/const\s+SAVE_KEY\s*=\s*["'][^"']*_v(\d+)["']/)?.[1] ?? '', 10);

  assert.ok(Number.isInteger(version) && version >= 1, 'freshState doit porter une version de schéma entière');
  assert.ok(Number.isInteger(keyVersion) && keyVersion >= 1, 'SAVE_KEY doit porter un suffixe de version');
  assert.ok(keyVersion <= version, 'la clé de stockage ne peut pas être plus récente que le schéma');
});

test('lecture, écriture et reprise sont protégées contre un stockage indisponible ou illisible', () => {
  assert.match(source, /readSave\s*\([^)]*\)\s*\{[\s\S]*?try\s*\{[\s\S]*?localStorage\.getItem\s*\(\s*SAVE_KEY\s*\)[\s\S]*?JSON\.parse/);
  assert.match(source, /catch\s*\([^)]*\)\s*\{[\s\S]*?return\s+null/);
  assert.match(source, /saveGame\s*\([^)]*\)\s*\{[\s\S]*?try\s*\{[\s\S]*?JSON\.stringify[\s\S]*?localStorage\.setItem\s*\(\s*SAVE_KEY\s*,/);
  assert.match(source, /continueGame\s*\([^)]*\)\s*\{[\s\S]*?readSave\s*\([^)]*\)[\s\S]*?else\s+this\.newGame\s*\(/);
});

test('les données chargées sont réconciliées avec un état sain', () => {
  assert.match(source, /loadState\s*\([^)]*\)\s*\{[\s\S]*?freshState\s*\(\)/, 'loadState doit repartir des valeurs sûres');
  for (const collection of ['flags', 'collected', 'destroyed', 'repaired']) {
    assert.match(source, new RegExp(`state\\.${collection}\\s*=`), `${collection} doit être réconcilié`);
  }
  assert.match(source, /function\s+normalizeSave\s*\([^)]*\)\s*\{[\s\S]*?const\s+state\s*=\s*freshState\s*\(\)/, 'la normalisation doit repartir de freshState');
  assert.match(source, /state\.player\s*=\s*\{[\s\S]*?safeNumber[\s\S]*?unlocked[\s\S]*?sigils/, 'le joueur chargé doit être reconstruit avec des valeurs contrôlées');
});

test('un chargement reprend le checkpoint sauvegardé au lieu de l’écraser au spawn', () => {
  const enterMap = source.match(/enterMap\s*\([^)]*\)\s*\{([\s\S]*?)\n\s*applyWorldChanges\s*\(/)?.[1] ?? '';
  assert.match(enterMap, /checkpoint/, 'enterMap doit consulter le checkpoint');
  assert.match(enterMap, /fromLoad/, 'la restauration doit distinguer un chargement d’une entrée normale');
  assert.match(enterMap, /setPosition\s*\(/, 'la position restaurée doit être appliquée au joueur');
});
