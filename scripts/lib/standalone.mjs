import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ART_KEYS = ['title', 'world', 'floors', 'walls', 'actors', 'foes', 'items', 'masks', 'relics', 'cinema', 'ends', 'journal', 'dusk', 'compass', 'monuments', 'ornaments', 'voices', 'bearings', 'stride', 'duel', 'ascended', 'crowned', 'rebirth', 'vaults', 'regalia', 'eclipse', 'cast', 'echoes', 'colossi', 'allies', 'citizens', 'talents', 'hours', 'armature', 'expressions', 'hunt'];
export const STANDALONE = 'VEILBOUND_JEU_COMPLET.html';
export const PUBLIC_FILES = [
  'index.html', 'game.js', 'rendering.js', 'styles.css', 'manifest.webmanifest', 'sw.js', STANDALONE,
  'assets/doublage.js', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  ...ART_KEYS.map(key => `assets/${key}.webp`),
];

export async function embedArt() {
  const entries = await Promise.all(ART_KEYS.map(async key => {
    const data = await fs.readFile(path.join(PROJECT_ROOT, 'assets', key + '.webp'));
    if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP'
        || data.readUInt32LE(4) + 8 !== data.length) {
      throw new Error(`WebP invalide ou incomplet : ${key}`);
    }
    return [key, 'data:image/webp;base64,' + data.toString('base64')];
  }));
  return Object.fromEntries(entries);
}

export function normalizeEol(value) {
  return String(value).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function replaceExactlyOnce(source, pattern, replacement, label) {
  const matches = source.match(pattern) ?? [];
  if (matches.length !== 1) {
    throw new Error(`${label}: une occurrence attendue, ${matches.length} trouvée(s).`);
  }
  pattern.lastIndex = 0;
  return source.replace(pattern, () => replacement);
}

export function assembleStandalone({ html, css, javascript, art, voices, rendering }) {
  let page = normalizeEol(html);
  // Le fichier téléchargé ne doit pas chercher un manifest ou une icône sur disque.
  page = page.replace(/^[ \t]*<link\b[^>]*\brel=["'](?:manifest|icon|apple-touch-icon|preload)["'][^>]*>\n?/gmi, '');
  if(!voices?.includes('window.VEILBOUND_VOICES=')||/<\/script/i.test(voices))throw new Error('Banque vocale absente ou invalide.');
  page = replaceExactlyOnce(page, /<script async src="assets\/doublage\.js"><\/script>/gi,
    '<script>'+normalizeEol(voices)+'</script>', 'Voix intégrées');
  if(!rendering?.includes('window.VeilRender')||/<\/script/i.test(rendering))throw new Error('Rendu graphique absent ou invalide.');
  page = replaceExactlyOnce(page, /<script src="rendering\.js"><\/script>/gi,
    '<script>'+normalizeEol(rendering)+'</script>', 'Moteur graphique');
  const stylesheet = normalizeEol(css);
  const game = normalizeEol(javascript);

  if (/<\/style/i.test(stylesheet)) {
    throw new Error('styles.css contient une fermeture </style> incompatible avec l’intégration autonome.');
  }

  const safeGame = game.replace(/<\/script/gi, '<\\/script');
  page = replaceExactlyOnce(
    page,
    /<link\b[^>]*\bhref=["'](?:\.\/)?styles\.css["'][^>]*>/gi,
    `<style>\n${stylesheet}\n</style>`,
    'Feuille de style styles.css',
  );
  page = replaceExactlyOnce(
    page,
    /<script\b[^>]*\bsrc=["'](?:\.\/)?game\.js["'][^>]*>\s*<\/script>/gi,
    `<script>window.VEILBOUND_ART=${JSON.stringify(art)};</script>\n  <script>\n${safeGame}\n</script>`,
    'Script game.js',
  );

  if (!page.includes('<style>') || !page.includes('<script>')) {
    throw new Error('Le document autonome n’a pas reçu ses ressources intégrées.');
  }
  return page;
}
