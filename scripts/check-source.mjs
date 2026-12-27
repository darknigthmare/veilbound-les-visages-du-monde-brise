import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { PROJECT_ROOT, PUBLIC_FILES, STANDALONE } from './lib/standalone.mjs';

const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};
const read = (relativePath) => fs.readFileSync(path.join(PROJECT_ROOT, relativePath), 'utf8');

const requiredFiles = [
  ...PUBLIC_FILES,
  'README.md',
  'AUDIT.md',
];
for (const relativePath of requiredFiles) {
  expect(fs.existsSync(path.join(PROJECT_ROOT, relativePath)), `Fichier requis absent : ${relativePath}`);
}

const packageJson = JSON.parse(read('package.json'));
expect(!packageJson.dependencies, 'Le projet doit rester sans dépendances de production.');
expect(!packageJson.devDependencies, 'Le projet doit rester sans dépendances de développement.');
for (const script of ['check', 'test', 'build', 'build:check']) {
  expect(typeof packageJson.scripts?.[script] === 'string', `Script npm absent : ${script}`);
}

const html = read('index.html');
const css = read('styles.css');
const javascript = read('game.js');
expect(/<!doctype html>/i.test(html), 'index.html doit déclarer HTML5.');
expect(/<html\b[^>]*\blang=["']fr["']/i.test(html), 'index.html doit déclarer la langue française.');
expect(/<meta\b[^>]*\bcharset=["']utf-8["']/i.test(html), 'index.html doit être en UTF-8.');
expect(/<meta\b[^>]*\bname=["']viewport["']/i.test(html), 'Le viewport mobile est absent.');
expect(/<canvas\b[^>]*\bid=["']game["'][^>]*\btabindex=["']0["']/i.test(html), 'Le canvas jouable doit être focalisable.');
expect(/<link\b[^>]*\brel=["']manifest["'][^>]*\bhref=["'](?:\.\/)?manifest\.webmanifest["']/i.test(html), 'Le manifest doit être relié depuis index.html.');
expect(/<link\b[^>]*\bhref=["'](?:\.\/)?styles\.css["']/i.test(html), 'styles.css doit être relié depuis index.html.');
expect(/<script\b[^>]*\bsrc=["'](?:\.\/)?game\.js["']/i.test(html), 'game.js doit être relié depuis index.html.');
expect(!/(?:src|href)=["']https?:\/\//i.test(html), 'Le runtime ne doit charger aucune ressource distante.');

try {
  new vm.Script(javascript, { filename: 'game.js' });
  new vm.Script(read('rendering.js'), { filename: 'rendering.js' });
} catch (error) {
  failures.push(`Syntaxe JavaScript invalide : ${error.message}`);
}
expect(/navigator\.serviceWorker[\s\S]{0,500}register\(["'](?:\.\/)?sw\.js["']/m.test(`${html}\n${javascript}`), 'sw.js doit être enregistré par index.html ou game.js.');
expect(/touch-action\s*:\s*none/i.test(css), 'Le canvas doit neutraliser les gestes navigateur concurrents.');
expect(/@media\s*\([^)]*(?:pointer\s*:\s*coarse|max-width)/i.test(css), 'Une présentation tactile dédiée est requise.');

const manifest = JSON.parse(read('manifest.webmanifest'));
expect(manifest.name === 'VEILBOUND — Les Visages du Monde Brisé', 'Nom de manifest inattendu.');
expect(manifest.short_name === 'VEILBOUND', 'Nom court de manifest inattendu.');
expect(manifest.lang === 'fr', 'Le manifest doit déclarer « fr ».');
expect(/^\.\/index\.html(?:\?.*)?$/.test(manifest.start_url), 'start_url doit rester local à index.html.');
expect(manifest.scope === './', 'Le scope PWA doit être « ./ ».');
expect(['standalone', 'fullscreen'].includes(manifest.display), 'Le manifest doit demander un affichage applicatif.');
expect(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'Le manifest doit fournir une icône.');
for (const icon of manifest.icons ?? []) {
  const iconPath = String(icon.src ?? '').replace(/^\.\//, '');
  expect(Boolean(iconPath) && fs.existsSync(path.join(PROJECT_ROOT, iconPath)), `Icône de manifest absente : ${icon.src}`);
}

const serviceWorker = read('sw.js');
const cacheVersion = serviceWorker.match(/const\s+CACHE_VERSION\s*=\s*["']([^"']+)["']/)?.[1];
expect(cacheVersion === packageJson.version, `Le cache offline (${cacheVersion ?? 'absent'}) doit suivre la version ${packageJson.version}.`);
for (const eventName of ['install', 'activate', 'fetch']) {
  expect(new RegExp(`addEventListener\\(["']${eventName}["']`).test(serviceWorker), `Événement Service Worker absent : ${eventName}`);
}
expect(/skipWaiting\s*\(/.test(serviceWorker), 'Le Service Worker doit activer la nouvelle version sans délai.');
expect(/clients\.claim\s*\(/.test(serviceWorker), 'Le Service Worker doit reprendre les pages ouvertes.');
const shellBlock = serviceWorker.match(/const\s+APP_SHELL\s*=\s*\[([\s\S]*?)\];/)?.[1] ?? '';
const shellFiles = [...shellBlock.matchAll(/["']([^"']+)["']/g)].map((match) => match[1]);
for (const required of PUBLIC_FILES.filter(file => !['sw.js', STANDALONE].includes(file)).map(file => './' + file)) {
  expect(shellFiles.includes(required), `Ressource offline absente de APP_SHELL : ${required}`);
}
for (const entry of shellFiles) {
  if (entry === './') continue;
  const relativePath = entry.replace(/^\.\//, '');
  expect(fs.existsSync(path.join(PROJECT_ROOT, relativePath)), `APP_SHELL référence un fichier absent : ${entry}`);
}

if (failures.length > 0) {
  console.error(`Vérification échouée (${failures.length}) :`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Source cohérente : ${requiredFiles.length} fichiers requis, JavaScript valide, PWA ${packageJson.version} versionnée.`);
}
