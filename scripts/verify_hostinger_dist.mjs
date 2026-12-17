import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const requireEnv = process.argv.includes('--require-env');

const assertFile = (relativePath) => {
  const fullPath = path.join(distDir, relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required build artifact: dist/${relativePath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
};

if (!fs.existsSync(distDir)) {
  console.error('dist/ directory not found. Run "npm run build" first.');
  process.exit(1);
}

const indexHtml = assertFile('index.html');
const htaccess = assertFile('.htaccess');
assertFile('manifest.webmanifest');
assertFile('sw.js');
assertFile('robots.txt');
assertFile('sitemap.xml');

const assetsDir = path.join(distDir, 'assets');
if (!fs.existsSync(assetsDir)) {
  throw new Error('Missing dist/assets directory.');
}

const assetFiles = fs.readdirSync(assetsDir);
const jsChunks = assetFiles.filter((f) => f.endsWith('.js'));
const cssChunks = assetFiles.filter((f) => f.endsWith('.css'));
if (jsChunks.length === 0 || cssChunks.length === 0) {
  throw new Error(`Expected JS and CSS bundles in dist/assets (found ${jsChunks.length} JS, ${cssChunks.length} CSS).`);
}

const manifestLinks = indexHtml.match(/<link[^>]*rel=["']manifest["'][^>]*>/gi) || [];
if (manifestLinks.length !== 1) {
  throw new Error(`Expected exactly 1 manifest link in dist/index.html, found ${manifestLinks.length}.`);
}

for (const token of [
  'RewriteRule ^ index.html [L]',
  'application/manifest+json .webmanifest',
  'no-cache, no-store, must-revalidate',
]) {
  if (!htaccess.includes(token)) {
    throw new Error(`dist/.htaccess is missing expected directive: ${token}`);
  }
}

for (const jsFile of jsChunks) {
  const contents = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
  if (/SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"][A-Za-z0-9_./+=-]{20,}/.test(contents)) {
    throw new Error(`Security violation: potential service-role key found in dist/assets/${jsFile}`);
  }
}

const hasUrl = Boolean((process.env.VITE_SUPABASE_URL || '').trim());
const hasKey = Boolean((process.env.VITE_SUPABASE_ANON_KEY || '').trim());
if (!hasUrl || !hasKey) {
  const message =
    'VITE_SUPABASE_URL and/or VITE_SUPABASE_ANON_KEY are not present in this environment. Ensure both are set in Hostinger before running npm run build.';
  if (requireEnv) {
    console.error(`[verify:hostinger] ERROR: ${message}`);
    process.exit(1);
  } else {
    console.warn(`[verify:hostinger] WARNING: ${message}`);
  }
}

console.log(
  `[verify:hostinger] Verified Hostinger static bundle in dist/ (${jsChunks.length} JS chunks, ${cssChunks.length} CSS chunks, .htaccess + PWA manifest + service worker ready).`
);
