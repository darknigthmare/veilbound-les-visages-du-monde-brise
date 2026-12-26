import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT_ROOT, PUBLIC_FILES } from './lib/standalone.mjs';

const host = '127.0.0.1';
const port = Number(process.env.VEILBOUND_PORT || '4173');
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('VEILBOUND_PORT doit être un port TCP valide.');
}

function resolveRequestPath(requestUrl) {
  const url = new URL(requestUrl, `http://${host}:${port}`);
  const pathname = decodeURIComponent(url.pathname);
  const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
  return PUBLIC_FILES.includes(relativePath) ? path.join(PROJECT_ROOT, relativePath) : null;
}

export const server = http.createServer((request, response) => {
  if (![host, 'localhost'].includes(request.headers.host?.split(':')[0])) {
    response.writeHead(403).end();
    return;
  }
  if (!['GET', 'HEAD'].includes(request.method ?? '')) {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end();
    return;
  }

  let target;
  try {
    target = resolveRequestPath(request.url ?? '/');
  } catch {
    response.writeHead(400);
    response.end('Requête invalide.');
    return;
  }
  if (!target) {
    response.writeHead(403);
    response.end('Accès refusé.');
    return;
  }

  fs.lstat(target, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Ressource introuvable.');
      return;
    }
    const contentType = mimeTypes[path.extname(target).toLowerCase()] || 'application/octet-stream';
    response.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    fs.createReadStream(target).on('error', () => response.destroy()).pipe(response);
  });
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(port, host, () => {
    console.log(`VEILBOUND disponible sur http://${host}:${port}`);
  });
}
