import fs from 'node:fs/promises';
import path from 'node:path';
import { assembleStandalone, embedArt, normalizeEol, PROJECT_ROOT, PUBLIC_FILES, STANDALONE } from './lib/standalone.mjs';

const DEFAULT_OUTPUT = path.join(PROJECT_ROOT, STANDALONE);
const DIST = path.join(PROJECT_ROOT, 'dist');

function parseArguments(argv) {
  const options = { check: false, output: DEFAULT_OUTPUT };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--check') {
      options.check = true;
    } else if (argument === '--output') {
      const value = argv[index + 1];
      if (!value) throw new Error('--output attend un chemin.');
      options.output = path.resolve(process.cwd(), value);
      index += 1;
    } else {
      throw new Error(`Argument inconnu : ${argument}`);
    }
  }
  return options;
}

async function readSources() {
  const [html, css, javascript, art, voices, rendering] = await Promise.all([
    fs.readFile(path.join(PROJECT_ROOT, 'index.html'), 'utf8'),
    fs.readFile(path.join(PROJECT_ROOT, 'styles.css'), 'utf8'),
    fs.readFile(path.join(PROJECT_ROOT, 'game.js'), 'utf8'),
    embedArt(),
    fs.readFile(path.join(PROJECT_ROOT, 'assets/doublage.js'), 'utf8'),
    fs.readFile(path.join(PROJECT_ROOT, 'rendering.js'), 'utf8'),
  ]);
  return { html, css, javascript, art, voices, rendering };
}

async function publishFiles() {
  await fs.mkdir(path.join(DIST, 'assets'), { recursive: true });
  // Ne jamais publier un résidu local ou écraser une cible de lien symbolique.
  for (const dir of ['', 'assets']) {
    const root = path.join(DIST, dir);
    if ((await fs.lstat(root)).isSymbolicLink()) throw new Error(`Dossier de sortie non valide : ${root}`);
    for (const entry of await fs.readdir(root, { withFileTypes: true })) {
      if (!dir && entry.name === 'assets' && entry.isDirectory()) continue;
      const file = path.posix.join(dir, entry.name);
      if (!entry.isFile() || !PUBLIC_FILES.includes(file)) throw new Error(`Élément inattendu dans dist/ : ${file}`);
    }
  }
  await Promise.all(PUBLIC_FILES.map(file =>
    fs.copyFile(path.join(PROJECT_ROOT, file), path.join(DIST, file))));
  console.log(`Distribution Vercel : ${PUBLIC_FILES.length} fichiers dans dist/.`);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const standalone = assembleStandalone(await readSources());

  if (options.check) {
    let current;
    try {
      current = await fs.readFile(options.output, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new Error(`Fichier autonome absent : ${options.output}`);
      }
      throw error;
    }
    if (normalizeEol(current) !== normalizeEol(standalone)) {
      throw new Error('VEILBOUND_JEU_COMPLET.html est périmé. Exécutez « npm run build ».');
    }
    console.log(`Standalone synchronisé : ${path.relative(PROJECT_ROOT, options.output)}.`);
    return;
  }

  await fs.mkdir(path.dirname(options.output), { recursive: true });
  await fs.writeFile(options.output, standalone, 'utf8');
  const size = Buffer.byteLength(standalone, 'utf8');
  console.log(`Standalone généré : ${path.relative(PROJECT_ROOT, options.output)} (${size} octets).`);
  if (options.output === DEFAULT_OUTPUT) await publishFiles();
}

main().catch((error) => {
  console.error(`Échec du build : ${error.message}`);
  process.exitCode = 1;
});
