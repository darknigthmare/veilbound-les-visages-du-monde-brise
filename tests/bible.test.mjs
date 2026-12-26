import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';
import { ART_KEYS } from '../scripts/lib/standalone.mjs';

test('la couverture de la bible est calculée à partir des critères uniques de chaque section', () => {
  const suivi = read('docs/PROGRESSION.md');
  const rows = suivi.split('\n').filter(line => /^\| \d+\.\d+ \|/.test(line))
    .map(line => line.split('|').map(value => value.trim()));
  const sections = suivi.split('\n').filter(line => /^\| \d+ ·/.test(line));
  assert.equal(new Set(rows.map(row => row[1])).size, rows.length);
  assert.equal(sections.length, 9);
  const check = (set, line) => {
    const counts = ['Livré', 'Partiel', 'À faire'].map(state => set.filter(row => row[3] === state).length);
    assert.equal(counts.reduce((sum, n) => sum + n, 0), set.length);
    const rate = (100 * counts[0] / set.length).toLocaleString('fr-FR', {maximumFractionDigits: 1});
    assert.ok(line.replaceAll('**', '').endsWith('| ' + [...counts, set.length, rate + ' %'].join(' | ') + ' |'), line);
  };
  sections.forEach((section, i) => check(rows.filter(row => row[1].startsWith((i + 1) + '.')), section));
  check(rows, suivi.split('\n').find(line => line.includes('**Ensemble**')));
});

test('la grille du moteur et les planches de la bible concordent avec la distribution', () => {
  const grid = read('game.js').match(/const ART_GRID = \{([^}]+)\}/)[1];
  const cells = [...grid.matchAll(/(\w+):\[(\d+),(\d+)\]/g)];
  assert.deepEqual(cells.map(([, key]) => key).sort(), [...ART_KEYS].sort());
  const total = cells.reduce((n, [, , columns, rows]) => n + Number(columns) * Number(rows), 0);
  const suivi = read('docs/PROGRESSION.md');
  assert.ok(suivi.includes(total + ' éléments graphiques'));
  assert.ok(suivi.includes(ART_KEYS.length + ' fichiers WebP'));
});
