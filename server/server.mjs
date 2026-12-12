// BrochStore server: the web page, the catalog API the phones ask, the APK downloads and the Gitea webhook.
// Node 22, no dependencies. All settings come from environment variables (see docs/TRUENAS.md).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Catalog } from './src/catalog.mjs';
import { Reviews, RateLimit } from './src/reviews.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const cfg = {
  port: +(env.PORT || 8080),
  dataDir: env.DATA_DIR || '/data',
  webDir: env.WEB_DIR || path.join(here, 'web'),
  giteaUrl: (env.GITEA_URL || '').replace(/\/+$/, ''),
  giteaToken: env.GITEA_TOKEN || '',
  webhookSecret: env.WEBHOOK_SECRET || '',
  adminToken: env.ADMIN_TOKEN || '',
  repos: (env.STORE_REPOS || '').split(/[\s,]+/).filter(Boolean),
  storePackage: env.STORE_PACKAGE || 'dk.maidev.brochstore',
  syncMinutes: +(env.SYNC_MINUTES ?? 15),
  storeName: env.STORE_NAME || 'BrochStore',
};
if (!cfg.giteaUrl) console.warn('GITEA_URL is not set: the store stays empty');

const catalog = new Catalog(cfg);
fs.mkdirSync(cfg.dataDir, { recursive: true });
const reviews = new Reviews(cfg.dataDir);
const reviewLimit = new RateLimit(30, 3600_000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };

function send(res, status, body, headers = {}) {
  const isJson = typeof body === 'object' && !Buffer.isBuffer(body);
  const data = isJson ? JSON.stringify(body) : body;
  res.writeHead(status, { 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

/** Sends a file; supports Range so big downloads can continue after a dropped connection. */
/**
 * index.html with a content fingerprint on app.js, app.css and qr.js. Cloudflare keeps .js/.css for hours
 * whatever the server says; a new address per version makes phones load the new page right away.
 */
let indexCache = null;
function indexHtml() {
  if (indexCache) return indexCache;
  const html = fs.readFileSync(path.join(cfg.webDir, 'index.html'), 'utf8').replace(/(href|src)="\/(app\.js|app\.css|qr\.js)"/g, (all, attr, name) => {
    const hash = crypto.createHash('sha1').update(fs.readFileSync(path.join(cfg.webDir, name))).digest('hex').slice(0, 10);
    return `${attr}="/${name}?v=${hash}"`;
  });
  return (indexCache = Buffer.from(html));
}

function sendIndex(req, res) {
  const body = indexHtml();
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sendFile(req, res, file, headers = {}) {
  let st;
  try { st = fs.statSync(file); if (!st.isFile()) throw 0; } catch { return send(res, 404, 'not found'); }
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Last-Modified': st.mtime.toUTCString(), ...headers };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? +m[1] : st.size - +m[2], end = m[1] && m[2] ? +m[2] : st.size - 1;
    if (start > end || end >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...base, 'Content-Length': st.size });
  return req.method === 'HEAD' ? res.end() : fs.createReadStream(file).pipe(res);
}

function readBody(req, limit = 5 << 20) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const isAdmin = (req) => !!cfg.adminToken && safeEqual(req.headers.authorization || '', `Bearer ${cfg.adminToken}`);

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);

  // --- Gitea webhook: a release was published → fetch it right away ---
  if (p === '/api/hooks/gitea' && req.method === 'POST') {
    const body = await readBody(req);
    if (!cfg.webhookSecret) return send(res, 403, { error: 'WEBHOOK_SECRET is not set on the server' });
    const sig = String(req.headers['x-gitea-signature'] || '');
    const want = crypto.createHmac('sha256', cfg.webhookSecret).update(body).digest('hex');
    if (!safeEqual(sig, want)) return send(res, 401, { error: 'wrong signature' });
    let ev; try { ev = JSON.parse(body.toString('utf8')); } catch { return send(res, 400, { error: 'bad json' }); }
    const repo = ev.repository?.full_name;
    const kind = req.headers['x-gitea-event'];
    if (repo && kind === 'release') {
      if (cfg.repos.length && !cfg.repos.some((r) => r.toLowerCase() === repo.toLowerCase())) return send(res, 200, { ignored: 'repo not in STORE_REPOS' });
      catalog.sync(repo).catch(() => {});
      return send(res, 202, { syncing: repo });
    }
    return send(res, 200, { ignored: kind });
  }

  // --- ratings and comments: GET everyone, PUT/DELETE the own one (device in X-Broch-Device), DELETE …/<id> admin ---
  const rv = /^\/api\/apps\/([\w.]+)\/reviews(?:\/([0-9a-f]{12}))?$/.exec(p);
  if (rv) {
    const pkg = rv[1], app = catalog.state.apps[pkg];
    if (!app || pkg === cfg.storePackage || app.hidden) return send(res, 404, { error: 'unknown app' });
    const device = String(req.headers['x-broch-device'] || '');
    if (req.method === 'GET' || req.method === 'HEAD') return send(res, 200, reviews.list(pkg, device));
    if (rv[2]) {
      if (req.method !== 'DELETE') return send(res, 405, 'method not allowed');
      if (!isAdmin(req)) return send(res, 401, { error: 'admin token needed' });
      return reviews.remove(pkg, { id: rv[2] }) ? send(res, 200, reviews.list(pkg)) : send(res, 404, { error: 'no such review' });
    }
    const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '');
    if (!reviewLimit.ok(ip)) return send(res, 429, { error: 'Zu viele Bewertungen auf einmal. Bitte später nochmal.' });
    if (req.method === 'DELETE') { reviews.remove(pkg, { device }); return send(res, 200, reviews.list(pkg, device)); }
    if (req.method !== 'PUT') return send(res, 405, 'method not allowed');
    let body;
    try { body = JSON.parse((await readBody(req, 8192)).toString('utf8')); } catch { return send(res, 400, { error: 'bad json' }); }
    const err = reviews.put(pkg, { ...body, device }, app.version.name);
    return err ? send(res, 400, { error: err }) : send(res, 200, reviews.list(pkg, device));
  }

  if (req.method !== 'GET' && req.method !== 'HEAD' && !(req.method === 'POST' && p === '/api/sync')) return send(res, 405, 'method not allowed');

  // --- API ---
  if (p === '/api/catalog') {
    const o = catalog.overview();
    return send(res, 200, { ...o, apps: o.apps.map((a) => ({ ...a, rating: reviews.summary(a.pkg) })) });
  }
  if (p.startsWith('/api/apps/')) {
    const d = catalog.details(p.slice('/api/apps/'.length));
    return d ? send(res, 200, { ...d, rating: reviews.summary(d.pkg) }) : send(res, 404, { error: 'unknown app' });
  }
  if (p === '/api/status') {
    if (!isAdmin(req)) return send(res, 401, { error: 'admin token needed' });
    return send(res, 200, { lastSync: catalog.state.lastSync, errors: catalog.state.errors, apps: Object.values(catalog.state.apps).map((a) => ({ pkg: a.pkg, repo: a.repo, version: a.version.name, code: a.version.code, tag: a.version.tag })) });
  }
  if (p === '/api/sync') {
    if (!isAdmin(req)) return send(res, 401, { error: 'admin token needed' });
    const errors = await catalog.sync();
    return send(res, 200, { ok: errors.length === 0, errors, apps: Object.keys(catalog.state.apps) });
  }
  if (p === '/api/health') return send(res, 200, { ok: true });

  // --- downloads ---
  const apk = /^\/apk\/([\w.]+-\d+\.apk)$/.exec(p);
  if (apk) {
    const app = Object.values(catalog.state.apps).find((a) => a.version.file === apk[1] || a.previous === apk[1]);
    if (!app) return send(res, 404, 'not found');
    const nice = `${app.name.replace(/[^\w.-]+/g, '-')}-${app.version.file === apk[1] ? app.version.name : 'old'}.apk`;
    return sendFile(req, res, path.join(catalog.apkDir, apk[1]), { 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Disposition': `attachment; filename="${nice}"` });
  }
  if (p === '/brochstore.apk' || p === '/store.apk') {
    const self = catalog.state.apps[cfg.storePackage];
    if (!self) return send(res, 404, 'Die BrochStore-App ist noch nicht veröffentlicht.');
    res.writeHead(302, { Location: `/apk/${self.version.file}`, 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (p.startsWith('/media/')) {
    const file = path.join(catalog.mediaDir, path.normalize(p.slice(7)).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(catalog.mediaDir + path.sep)) return send(res, 404, 'not found');
    return sendFile(req, res, file, { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }

  // --- the web page (also what the Android app shows) ---
  const file = path.join(cfg.webDir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (p !== '/' && p !== '/index.html' && file.startsWith(cfg.webDir + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const cache = url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : /\/(icons|fonts)\//.test(p) ? 'public, max-age=86400' : 'no-cache';
    return sendFile(req, res, file, { 'Cache-Control': cache });
  }
  return sendIndex(req, res); // /, /app/<pkg>, /einstellungen …
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { console.error(e); if (!res.headersSent) send(res, 500, { error: 'server error' }); else res.end(); });
});
server.listen(cfg.port, () => {
  console.log(`${cfg.storeName} listening on :${cfg.port}, gitea=${cfg.giteaUrl || '(none)'}, repos=${cfg.repos.join(',') || '(auto: repos with store/store.json)'}`);
  const tick = () => catalog.sync().then((e) => e.length && console.warn(`sync: ${e.length} problem(s)`)).catch((e) => console.error('sync', e));
  if (cfg.giteaUrl) {
    tick();
    if (cfg.syncMinutes > 0) setInterval(tick, cfg.syncMinutes * 60_000);
  }
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
