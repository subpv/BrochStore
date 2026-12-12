// Starts the store with made-up apps, to look at the page without a Gitea: node test/demo.mjs → http://localhost:8099
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startFakeGitea } from './fake-gitea.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fx = (n) => fs.readFileSync(path.join(here, 'fixtures', n));
const logo = fs.readFileSync(path.join(here, '..', 'web', 'icons', 'logo.svg'), 'utf8');
const icon = (bg, letter) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/><text x="256" y="330" font-size="240" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#fff">${letter}</text></svg>`;
const shot = (bg, title, n) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 844"><rect width="390" height="844" fill="#0d1016"/><rect y="0" width="390" height="300" fill="${bg}" opacity=".35"/>
<text x="24" y="90" font-size="34" font-family="sans-serif" font-weight="800" fill="#fff">${title}</text><text x="24" y="130" font-size="18" font-family="sans-serif" fill="#8d96a7">Bildschirm ${n}</text>
${[0, 1, 2, 3, 4].map((i) => `<rect x="24" y="${340 + i * 90}" width="342" height="70" rx="16" fill="#181d27"/><rect x="40" y="${355 + i * 90}" width="40" height="40" rx="10" fill="${bg}"/><rect x="96" y="${362 + i * 90}" width="${150 + i * 20}" height="12" rx="6" fill="#3a4252"/>`).join('')}</svg>`;

const apps = {
  'subpv/juice': { releases: [{ tag: 'v0.6.13', name: 'Juice 0.6.13', date: '2026-12-10T18:00:00Z', body: '- Liedtexte erscheinen jetzt von allein\n- Weihnachts-Rückblick („Wrapped“)\n- Kleine Fehler behoben', apk: fx('dk.maidev.juice-613.apk') }],
    files: { 'store/store.json': JSON.stringify({ name: 'Juice', summary: 'Deine Musik vom eigenen Server, auch offline.', category: 'Musik & Audio', web: 'https://example.org/juice', en: { summary: 'Your music from your own server, offline too.', category: 'Music & Audio' } }),
      'store/description.md': 'Juice spielt die Musik vom Familien-Server ab.\n\n- Playlists und Alben\n- Offline hören\n- Liedtexte zum Mitsingen\n- Hörbücher merken sich die Stelle',
      'store/icon.svg': icon('#F76707', 'J'), 'store/screenshots/1.svg': shot('#F76707', 'Startseite', 1), 'store/screenshots/2.svg': shot('#F2A541', 'Album', 2), 'store/screenshots/3.svg': shot('#E9879A', 'Liedtext', 3) } },
  'subpv/sport': { releases: [{ tag: 'v1.4.5', date: '2026-12-08T09:00:00Z', body: 'Neuer Wochen-Widget.', apk: fx('app.sport.training-1405.apk') }],
    files: { 'store/store.json': JSON.stringify({ name: 'Sport', summary: 'Training planen, Läufe aufzeichnen, Coach fragen.', category: 'Gesundheit & Fitness' }),
      'store/icon.svg': icon('#4caf98', 'S'), 'store/screenshots/1.svg': shot('#4caf98', 'Woche', 1), 'store/screenshots/2.svg': shot('#8065ab', 'Lauf', 2) } },
  'subpv/write': { releases: [{ tag: 'v2.0.0', date: '2026-11-20T09:00:00Z', apk: fx('dk.maidev.juice-612.apk') }], files: {} },
  'subpv/BrochStore': { releases: [{ tag: 'v0.1.0', apk: fx('dk.maidev.brochstore-100.apk') }], files: { 'store/store.json': '{"name":"BrochStore"}', 'store/icon.svg': logo } },
};
delete apps['subpv/write'];   // same package as juice in the fixtures

const gitea = await startFakeGitea(apps);
const port = process.env.PORT || '8099';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'broch-demo-'));
const p = spawn(process.execPath, [path.join(here, '..', 'server.mjs')], { stdio: 'inherit',
  env: { ...process.env, PORT: port, DATA_DIR: dataDir, GITEA_URL: gitea.url, GITEA_TOKEN: gitea.token, SYNC_MINUTES: '0' } });
const stop = () => { p.kill(); gitea.close(); fs.rmSync(dataDir, { recursive: true, force: true }); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
