// A tiny stand-in for Gitea's API, enough for the store: repos, releases with APK assets, files in store/.
import http from 'node:http';

const TOKEN = 'test-token';

/**
 * repos: { 'owner/name': { description, releases: [{ tag, name, body, date, apk: Buffer, apkName }], files: { 'store/x': Buffer|string } } }
 * The object can be changed while running (e.g. push a new release) and the next request sees it.
 */
export function startFakeGitea(repos) {
  let assetId = 1;
  const ids = new Map();          // apk Buffer → asset id
  const idOf = (buf) => { if (!ids.has(buf)) ids.set(buf, assetId++); return ids.get(buf); };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `token ${TOKEN}`) return json(401, { message: 'token needed' });
    const base = `http://127.0.0.1:${server.address().port}`;
    const p = decodeURIComponent(url.pathname);

    const dl = /^\/dl\/(\d+)$/.exec(p);
    if (dl) {
      for (const r of Object.values(repos)) for (const rel of r.releases) if (idOf(rel.apk) === +dl[1]) { res.writeHead(200); return res.end(rel.apk); }
      return json(404, {});
    }
    if (p === '/api/v1/repos/search') return json(200, { ok: true, data: Object.keys(repos).map((full_name) => ({ full_name, archived: false })) });
    const m = /^\/api\/v1\/repos\/([^/]+\/[^/]+)(?:\/(releases|contents|raw)(?:\/(.*))?)?$/.exec(p);
    if (!m) return json(404, {});
    const repo = Object.entries(repos).find(([k]) => k.toLowerCase() === m[1].toLowerCase())?.[1];
    if (!repo) return json(404, {});
    if (!m[2]) return json(200, { full_name: m[1], name: m[1].split('/')[1], description: repo.description ?? '' });
    if (m[2] === 'releases') {
      return json(200, [...repo.releases].reverse().map((r, i) => ({
        id: 100 + i, tag_name: r.tag, name: r.name ?? r.tag, body: r.body ?? '', draft: false, prerelease: false,
        published_at: r.date ?? '2026-12-01T10:00:00Z', created_at: r.date ?? '2026-12-01T10:00:00Z',
        assets: [{ id: idOf(r.apk), name: r.apkName ?? 'app-release.apk', browser_download_url: `${base}/dl/${idOf(r.apk)}` }],
      })));
    }
    const path = m[3] ?? '';
    const files = repo.files ?? {};
    if (m[2] === 'raw') return files[path] != null ? (res.writeHead(200), res.end(files[path])) : json(404, {});
    // contents: a file → object, a folder → list
    if (files[path] != null) return json(200, { name: path.split('/').pop(), path, type: 'file' });
    const kids = new Map();
    for (const f of Object.keys(files)) if (f.startsWith(path + '/')) {
      const rest = f.slice(path.length + 1), name = rest.split('/')[0];
      kids.set(name, { name, path: `${path}/${name}`, type: rest.includes('/') ? 'dir' : 'file' });
    }
    return kids.size ? json(200, [...kids.values()]) : json(404, {});
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, token: TOKEN, close: () => server.close() })));
}
