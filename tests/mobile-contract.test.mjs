import assert from 'node:assert/strict';
import test from 'node:test';
import { quotedValues, read } from './helpers.mjs';

const html = read('index.html');
const css = read('styles.css');
const source = read('game.js');
const requiredActions = ['attack', 'power', 'dash', 'interact', 'map', 'mute', 'pause', 'mask-prev', 'mask-next'];

test('le DOM fournit le contrat tactile complet avec des libellés accessibles', () => {
  const actions = new Set([...html.matchAll(/data-touch=["']([^"']+)["']/g)].map((match) => match[1]));
  for (const action of requiredActions) assert.ok(actions.has(action), `bouton tactile absent : ${action}`);
  const touchButtons = [...html.matchAll(/<button\b[^>]*data-touch=["'][^"']+["'][^>]*>/g)].map((match) => match[0]);
  assert.equal(touchButtons.length, requiredActions.length);
  for (const button of touchButtons) assert.match(button, /aria-label=["'][^"']+["']/);
});

test('chaque commande tactile est consommée par la logique de jeu', () => {
  for (const action of requiredActions) {
    assert.match(
      source,
      new RegExp(`(?:actionPressed|isDown)\\(\\s*["']${action}["']`),
      `action tactile non consommée : ${action}`,
    );
  }
  assert.match(source, /pointercancel/);
  assert.match(source, /setPointerCapture/);
});

test('l’interface tactile respecte les zones sûres et l’orientation paysage', () => {
  assert.match(css, /env\(safe-area-inset-(?:top|right|bottom|left)/);
  assert.match(css, /@media\s*\([^)]*(?:pointer\s*:\s*coarse|max-width)/);
  assert.match(html, /id=["']orientation-notice["']/);
  assert.match(css, /orientation\s*:\s*portrait/);
});

test('une surface textuelle annonce le contexte du canvas', () => {
  for (const id of ['screen-title', 'game-help', 'game-status', 'accessible-actions']) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `surface accessible absente : ${id}`);
  }
  assert.match(html, /aria-live=["']polite["']/);
  const ids = quotedValues(html.match(/aria-describedby=["']([^"']+)["']/)?.[1] ?? '');
  assert.ok(html.includes('game-status') && html.includes('game-help'));
  assert.match(source, /game-status|accessibleStatus|accessible-actions|accessibleActions/, 'le jeu doit mettre à jour la surface accessible');
});
