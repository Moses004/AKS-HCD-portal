import http from 'node:http';
import fs from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const NO_CACHE_FILES = new Set(['index.html', 'sw.js', 'manifest.webmanifest']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
};

if (!fs.existsSync(INDEX_FILE)) {
  console.error('Production bundle not found at dist/index.html. Run "npm run build" first.');
  process.exit(1);
}

const getCacheControl = (relativePath) => {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const baseName = path.posix.basename(normalized);
  if (NO_CACHE_FILES.has(baseName)) {
    return 'no-cache, no-store, must-revalidate';
  }
  if (normalized.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
};

const resolveSafePath = (rawUrlPath) => {
  let decoded;
  try {
    decoded = decodeURIComponent(rawUrlPath);
  } catch {
    return null;
  }

  const trimmed = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, trimmed);
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    return null;
  }
  return candidate;
};

const sendFile = async (res, filePath, cacheControl, method) => {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const body = await readFile(filePath);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Content-Length': String(body.byteLength),
    'Cache-Control': cacheControl,
  });
  res.end(method === 'HEAD' ? undefined : body);
};

const server = http.createServer(async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      ...SECURITY_HEADERS,
      Allow: 'GET, HEAD',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end('Method Not Allowed');
    return;
  }

  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    pathname = parsed.pathname || '/';
  } catch {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const resolved = resolveSafePath(pathname);
  if (!resolved) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    let targetFile = resolved;
    const info = await stat(targetFile).catch(() => null);

    if (info && info.isDirectory()) {
      targetFile = path.join(targetFile, 'index.html');
      const indexInfo = await stat(targetFile).catch(() => null);
      if (indexInfo && indexInfo.isFile()) {
        await sendFile(res, targetFile, 'no-cache, no-store, must-revalidate', method);
        return;
      }
    } else if (info && info.isFile()) {
      const relative = path.relative(DIST_DIR, targetFile);
      await sendFile(res, targetFile, getCacheControl(relative), method);
      return;
    }

    // Do not serve HTML fallback for missing static asset chunks or explicit file extensions
    const normalizedPath = pathname.replace(/^\/+/, '');
    if (normalizedPath.startsWith('assets/') || path.posix.extname(normalizedPath) !== '') {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    await sendFile(res, INDEX_FILE, 'no-cache, no-store, must-revalidate', method);
  } catch (err) {
    console.error('Error serving request:', err);
    res.writeHead(500, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`AKS-HCD Portal serving dist/ on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
