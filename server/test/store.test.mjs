// End-to-end: a fake Gitea, the real store server, and what a phone or browser would ask.
// Run: cd server && node --test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startFakeGitea } from './fake-gitea.mjs';
import { readApk } from '../src/apk.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fx = (n) => fs.readFileSync(path.join(here, 'fixtures', n));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SECRET = 'hook-secret', ADMIN = 'admin-secret';
let gitea, proc, base, dataDir;

const repos = {
  'subpv/juice': {
    description: 'Musik',
    releases: [{ tag: 'v0.6.12', body: '- Liedtexte\n- **schneller**', apk: fx('dk.maidev.juice-612.apk') }],
    files: {
      'store/store.json': JSON.stringify({ name: 'Juice', summary: 'Deine Musik', category: 'Musik', color: '#4caf98', web: 'https://juice.example.org/', en: { summary: 'Your music', category: 'Music' } }),
      'store/description.md': 'Alle Lieder vom Server.\n\n- Offline hören',
      'store/description.en.md': 'All songs from the server.',
      'store/icon.png': PNG,
      'store/screenshots/02.png': Buffer.concat([PNG, Buffer.from([2])]),
      'store/screenshots/01.png': Buffer.concat([PNG, Buffer.from([1])]),
    },
  },
  'subpv/sport': { description: 'Training', releases: [{ tag: 'v1.4.5', apk: fx('app.sport.training-1405.apk') }], files: { 'store/store.json': '{"name":"Sport","web":"http://sport.example.org"}' } },
  'subpv/BrochStore': { releases: [{ tag: 'v0.1.0', apk: fx('dk.maidev.brochstore-100.apk') }], files: { 'store/store.json': '{"name":"BrochStore"}' } },
  'subpv/notes': { releases: [], files: {} },                                     // no store/ folder: not in the store
};

const get = (p, opt) => fetch(base + p, opt);
const json = async (p, opt) => (await get(p, opt)).json();
const sign = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('hex');

before(async () => {
  gitea = await startFakeGitea(repos);
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'broch-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  base = `http://127.0.0.1:${port}`;
  proc = spawn(process.execPath, [path.join(here, '..', 'server.mjs')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, GITEA_URL: gitea.url, GITEA_TOKEN: gitea.token, WEBHOOK_SECRET: SECRET, ADMIN_TOKEN: ADMIN, SYNC_MINUTES: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stderr.on('data', (d) => process.stderr.write(d));
  for (let i = 0; i < 100; i++) { try { if ((await get('/api/health')).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 50)); }
  // the first sync starts by itself at boot; wait for it
  for (let i = 0; i < 100 && !(await json('/api/catalog')).lastSync; i++) await new Promise((r) => setTimeout(r, 50));
});
after(() => { proc?.kill(); gitea?.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('reads package, version and SDK levels from an APK', () => {
  assert.deepEqual(readApk(fx('dk.maidev.juice-612.apk')), {
    packageName: 'dk.maidev.juice', versionCode: 612, versionName: '0.6.12', minSdk: 24, targetSdk: 35, permissions: ['android.permission.INTERNET'],
  });
});

test('catalog lists the apps with a store/ folder, sorted, and the store app separately', async () => {
  const c = await json('/api/catalog');
  assert.deepEqual(c.apps.map((a) => a.name), ['Juice', 'Sport']);
  assert.equal(c.store.pkg, 'dk.maidev.brochstore');
  const j = c.apps[0];
  assert.equal(j.pkg, 'dk.maidev.juice');
  assert.equal(j.versionCode, 612);
  assert.equal(j.summary, 'Deine Musik');
  assert.equal(j.color, '#4caf98');
  assert.match(j.icon, /^\/media\/dk\.maidev\.juice\/icon-[0-9a-f]{10}\.png$/);
  assert.equal(c.apps[1].summary, 'Training');                 // falls back to the repo description
});

test('details have texts, screenshots in order and release notes', async () => {
  const d = await json('/api/apps/dk.maidev.juice');
  assert.equal(d.description, 'Alle Lieder vom Server.\n\n- Offline hören');
  assert.equal(d.screenshots.length, 2);
  assert.match(d.screenshots[0], /\/01-/);
  assert.equal(d.history[0].notes, '- Liedtexte\n- **schneller**');
  assert.equal((await get(d.screenshots[1])).status, 200);
  assert.equal((await get('/api/apps/nope')).status, 404);
});

test('APK download is the exact file, with resumable ranges', async () => {
  const a = (await json('/api/catalog')).apps[0];
  const res = await get(a.apk);
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(res.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), a.sha256);
  const part = await get(a.apk, { headers: { Range: 'bytes=10-19' } });
  assert.equal(part.status, 206);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), buf.subarray(10, 20));
});

test('/brochstore.apk leads to the newest store app', async () => {
  const r = await get('/brochstore.apk', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/apk/dk.maidev.brochstore-100.apk');
});

test('webhook needs the right signature; a new release shows up right away', async () => {
  const body = JSON.stringify({ action: 'published', repository: { full_name: 'subpv/juice' } });
  const bad = await get('/api/hooks/gitea', { method: 'POST', body, headers: { 'X-Gitea-Event': 'release', 'X-Gitea-Signature': 'nope' } });
  assert.equal(bad.status, 401);

  repos['subpv/juice'].releases.push({ tag: 'v0.6.13', body: 'Neu', apk: fx('dk.maidev.juice-613.apk') });
  const ok = await get('/api/hooks/gitea', { method: 'POST', body, headers: { 'X-Gitea-Event': 'release', 'X-Gitea-Signature': sign(body) } });
  assert.equal(ok.status, 202);
  let j;
  for (let i = 0; i < 100; i++) { j = (await json('/api/catalog')).apps[0]; if (j.versionCode === 613) break; await new Promise((r) => setTimeout(r, 50)); }
  assert.equal(j.versionCode, 613);
  assert.equal(j.versionName, '0.6.13');
  // a phone that was downloading the old one can still finish
  assert.equal((await get('/apk/dk.maidev.juice-612.apk')).status, 200);
  assert.deepEqual((await json('/api/apps/dk.maidev.juice')).history.map((h) => h.tag), ['v0.6.13', 'v0.6.12']);
});

test('admin endpoints need the token; files outside the folders stay hidden', async () => {
  assert.equal((await get('/api/sync', { method: 'POST' })).status, 401);
  const s = await json('/api/sync', { method: 'POST', headers: { Authorization: `Bearer ${ADMIN}` } });
  assert.equal(s.ok, true);
  // the data folder (catalog.json) is never served, however the address is written
  for (const p of ['/media/../catalog.json', '/media/%2e%2e/catalog.json', '/media/..%2fcatalog.json', '/media/x/..%2f..%2fcatalog.json', '/apk/../catalog.json', '/catalog.json']) {
    assert.doesNotMatch(await (await get(p)).text(), /"lastSync"/, p);
  }
});

test('the web page and its files are served', async () => {
  assert.match(await (await get('/')).text(), /<title>BrochStore<\/title>/);
  assert.match(await (await get('/app/dk.maidev.juice')).text(), /app\.js/);         // page addresses → index.html
  assert.equal((await get('/app.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
});

test('page files carry a content fingerprint, so a proxy cache can never serve an old page', async () => {
  const html = await (await get('/')).text();
  for (const name of ['app.js', 'app.css', 'qr.js']) {
    const m = html.match(new RegExp(`"/${name.replace('.', '\\.')}\\?v=([0-9a-f]{10})"`));
    assert.ok(m, name);
    const r = await get(`/${name}?v=${m[1]}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /immutable/);
  }
  assert.equal((await get('/index.html')).headers.get('cache-control'), 'no-cache');
});

test('ratings: one per device, changeable, average in the catalog, admin can remove a comment', async () => {
  const url = '/api/apps/dk.maidev.juice/reviews';
  const put = (device, body) => get(url, { method: 'PUT', headers: { 'X-Broch-Device': device, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  assert.equal((await put('w-phone-one-111', { stars: 6 })).status, 400);                 // 1–5 only
  assert.equal((await put('x', { stars: 5 })).status, 400);                               // no valid device
  assert.equal((await put('w-phone-one-111', { stars: 5, name: 'Oma', text: 'Super <b>App</b>' })).status, 200);
  assert.equal((await put('w-phone-two-222', { stars: 2 })).status, 200);                 // stars without comment
  let r = await json(url, { headers: { 'X-Broch-Device': 'w-phone-one-111' } });
  assert.equal(r.count, 2);
  assert.equal(r.avg, 3.5);
  assert.deepEqual(r.dist, [0, 1, 0, 0, 1]);
  assert.equal(r.mine.stars, 5);
  assert.equal(r.reviews.length, 1);                                                      // only reviews with text are listed
  assert.equal(r.reviews[0].text, 'Super <b>App</b>');                                    // stored as text, the page escapes it
  assert.ok(!JSON.stringify(r).includes('phone-one'), 'device IDs never leave the server');

  // the same phone again changes its review instead of adding one
  await put('w-phone-two-222', { stars: 4, text: 'Doch gut' });
  r = await json(url);
  assert.equal(r.count, 2);
  assert.equal(r.avg, 4.5);
  assert.equal(r.mine, null);

  const cat = await json('/api/catalog');
  assert.deepEqual(cat.apps.find((a) => a.pkg === 'dk.maidev.juice').rating, { avg: 4.5, count: 2 });

  // removing: own review by device, someone else's only with the admin token
  const id = r.reviews.find((x) => x.text === 'Doch gut').id;
  assert.equal((await get(`${url}/${id}`, { method: 'DELETE' })).status, 401);
  assert.equal((await get(`${url}/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${ADMIN}` } })).status, 200);
  await get(url, { method: 'DELETE', headers: { 'X-Broch-Device': 'w-phone-one-111' } });
  assert.equal((await json(url)).count, 0);

  assert.equal((await get('/api/apps/dk.maidev.brochstore/reviews')).status, 404);       // the store itself is not rated
  assert.equal((await get('/api/apps/no.such.app/reviews')).status, 404);
});

test('optional English texts from store/ are passed along; German stays the default', async () => {
  const c = await json('/api/catalog');
  const juice = c.apps.find((a) => a.pkg === 'dk.maidev.juice');
  assert.equal(juice.summary, 'Deine Musik');
  assert.deepEqual(juice.en, { summary: 'Your music', category: 'Music' });
  assert.equal(c.apps.find((a) => a.pkg === 'app.sport.training').en, undefined);
  const d = await json('/api/apps/dk.maidev.juice');
  assert.equal(d.en.description, 'All songs from the server.');
  assert.equal(d.description, 'Alle Lieder vom Server.\n\n- Offline hören');
});

test('iPhones get the web version: only https addresses are passed on', async () => {
  const c = await json('/api/catalog');
  assert.equal(c.apps.find((a) => a.pkg === 'dk.maidev.juice').web, 'https://juice.example.org/');
  assert.equal(c.apps.find((a) => a.pkg === 'app.sport.training').web, null);   // plain http is not offered
  assert.equal((await json('/api/apps/dk.maidev.juice')).web, 'https://juice.example.org/');
});
