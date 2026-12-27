import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import { server } from '../scripts/serve.mjs';
import { ART_KEYS, assembleStandalone, embedArt, PROJECT_ROOT, PUBLIC_FILES, STANDALONE } from '../scripts/lib/standalone.mjs';
import { read } from './helpers.mjs';

test('la version du jeu, le cache et le nom du manifeste restent synchronisés', () => {
  const packageJson = JSON.parse(read('package.json'));
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const serviceWorker = read('sw.js');
  assert.equal(packageJson.version, '1.10.0');
  assert.ok(read('game.js').includes(`'${packageJson.version}'`));
  assert.equal(manifest.name, 'VEILBOUND — Les Visages du Monde Brisé');
  assert.match(serviceWorker, new RegExp(`CACHE_VERSION\\s*=\\s*["']${packageJson.version.replaceAll('.', '\\.')}`));
});

test('le serveur local sert les fichiers publics avec les bons types et exclut le dépôt', async t => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/`;
  for (const [file, type] of [
    ['', 'text/html'], ['assets/title.webp', 'image/webp'], ['assets/icon-512.png', 'image/png'],
    ['rendering.js', 'text/javascript'], ['sw.js', 'text/javascript'], ['manifest.webmanifest', 'application/manifest+json'],
  ]) {
    const response = await fetch(root + file, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type').split(';')[0], type);
  }
  for (const file of ['.env', '.git/config', 'scripts/serve.mjs', 'docs/BIBLE_JEU.md']) {
    assert.equal((await fetch(root + file, { method: 'HEAD' })).status, 403);
  }
});

test('le générateur intègre les WebP avant le jeu sans modifier les sources CSS et JavaScript', async () => {
  const html = read('index.html');
  const css = read('styles.css');
  const javascript = read('game.js');
  const standalone = assembleStandalone({ html, css, javascript, art: await embedArt(), voices: read("assets/doublage.js"), rendering: read('rendering.js') });

  assert.doesNotMatch(standalone, /<link\b[^>]*href=["'](?:\.\/)?styles\.css["']/i);
  assert.doesNotMatch(standalone, /<script\b[^>]*src=["'](?:\.\/)?game\.js["']/i);
  assert.ok(standalone.includes(read('assets/doublage.js').trim()));
  assert.doesNotMatch(standalone, /<script [^>]*src=/);
  assert.ok(standalone.includes(css));
  assert.ok(standalone.includes(javascript));
  assert.ok(standalone.includes(read('rendering.js')));
  assert.ok(standalone.indexOf(read('rendering.js')) < standalone.indexOf(javascript));
  assert.doesNotMatch(standalone, /<link\b[^>]*href=/i);
  const data = standalone.match(/<script>window\.VEILBOUND_ART=(\{[^<]+\});<\/script>/);
  assert.ok(data && data.index < standalone.indexOf(javascript));
  const art = JSON.parse(data[1]);
  assert.deepEqual(Object.keys(art), ART_KEYS);
  for (const key of ART_KEYS) {
    const bytes = await fs.readFile(path.join(PROJECT_ROOT, 'assets', key + '.webp'));
    assert.ok(art[key] === 'data:image/webp;base64,' + bytes.toString('base64'), key);
  }
  assert.match(standalone, /<canvas\b[^>]*id=["']game["']/i);
});

test('le cache hors ligne couvre le jeu, ses médias et son sous-dossier sans capter les autres requêtes', async () => {
  const handlers = {};
  const items = new Set();
  const origin = 'https://example.test';
  const root = origin + '/jeu/';
  const self = {
    location: new URL(root + 'sw.js'),
    addEventListener(name, fn) { handlers[name] = fn; },
    skipWaiting() {},
    clients: { claim() {} },
  };
  const caches = {
    async open() { return { addAll(urls) { urls.forEach(({ url }) => items.add(url)); } }; },
    async keys() { return ['autre-application']; },
    async match(url) { return items.has(url) ? url : undefined; },
  };
  class LocalRequest extends Request {
    constructor(url, options) { super(new URL(url, root), options); }
  }
  vm.runInNewContext(read('sw.js'), {
    self, caches, URL, Request: LocalRequest, async fetch() { throw new Error('hors ligne'); },
  });
  for (const name of ['install', 'activate']) {
    let task;
    handlers[name]({ waitUntil(promise) { task = promise; } });
    await task;
  }
  const offline = url => {
    let result;
    handlers.fetch({ request: { url, mode: 'navigate', method: 'GET' }, respondWith(promise) { result = promise; } });
    return result;
  };
  assert.equal(await offline(root), root + 'index.html');
  assert.equal(await offline(root + STANDALONE), root + 'index.html');
  for (const resource of PUBLIC_FILES.filter(file => !['sw.js', STANDALONE].includes(file))) {
    assert.equal(await offline(root + resource + '?v=1'), root + resource);
  }
  assert.equal(offline(origin + '/autre/'), undefined);
  assert.equal(offline('https://autre.test/jeu/game.js'), undefined);
  assert.equal(offline(root + '.git/config'), undefined);
});
