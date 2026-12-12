// The catalog: which apps the store offers, built from Gitea releases.
// For each app repo: the newest release with an .apk attached is the current version; the repo's
// store/ folder (at that release's tag) gives name, texts, icon and screenshots.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readApk } from './apk.mjs';

const IMG = /\.(png|jpe?g|webp|svg)$/i;

/** English texts of an app, if its store/ folder has any; the page falls back to the German ones. */
function english(meta) {
  const e = meta.en && typeof meta.en === 'object' ? meta.en : {};
  const out = {};
  for (const k of ['name', 'summary', 'category']) if (typeof e[k] === 'string' && e[k].trim()) out[k] = e[k].trim();
  if (meta.descriptionEn) out.description = meta.descriptionEn;
  return Object.keys(out).length ? out : undefined;
}

/** store.json "web": the address of the app's web version, offered to iPhones instead of the APK. Only https. */
function webUrl(v) {
  try { const u = new URL(String(v ?? '')); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
}

export class Catalog {
  constructor(cfg) {
    this.cfg = cfg;
    this.file = path.join(cfg.dataDir, 'catalog.json');
    this.apkDir = path.join(cfg.dataDir, 'apk');
    this.mediaDir = path.join(cfg.dataDir, 'media');
    fs.mkdirSync(this.apkDir, { recursive: true });
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.state = { apps: {}, lastSync: null, errors: [] };
    try { this.state = { ...this.state, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch { /* first start */ }
    this.queue = Promise.resolve();
    this.listeners = new Set();
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 1));
    fs.renameSync(tmp, this.file);
    for (const fn of this.listeners) fn();
  }

  // ---------- Gitea ----------
  async api(p, { raw = false } = {}) {
    const url = p.startsWith('http') ? p : `${this.cfg.giteaUrl}/api/v1${p}`;
    const res = await fetch(url, { headers: this.cfg.giteaToken ? { Authorization: `token ${this.cfg.giteaToken}` } : {} });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Gitea ${res.status} for ${p.replace(/\?.*/, '')}`);
    return raw ? Buffer.from(await res.arrayBuffer()) : res.json();
  }

  async repos() {
    if (this.cfg.repos.length) return this.cfg.repos;
    // No list configured: every repo the token can see that has store/store.json.
    const found = [];
    for (let page = 1; page < 50; page++) {
      const r = await this.api(`/repos/search?limit=50&page=${page}`);
      const list = r?.data ?? [];
      for (const repo of list) {
        if (repo.archived) continue;
        if (await this.api(`/repos/${repo.full_name}/contents/store/store.json`)) found.push(repo.full_name);
      }
      if (list.length < 50) break;
    }
    return found;
  }

  // ---------- sync ----------
  /** Sync one repo (after a webhook) or all of them. Runs one at a time. */
  sync(repo) {
    const run = this.queue.then(() => this.#sync(repo));
    this.queue = run.catch(() => {});
    return run;
  }

  async #sync(only) {
    const errors = [];
    const repos = only ? [only] : await this.repos().catch((e) => { errors.push({ repo: '*', error: e.message }); return []; });
    for (const repo of repos) {
      try { await this.#syncRepo(repo); } catch (e) { errors.push({ repo, error: e.message }); console.error(`sync ${repo}: ${e.message}`); }
    }
    if (!only) {
      // apps whose repo is gone from the list disappear from the store
      const keep = new Set(repos.map((r) => r.toLowerCase()));
      for (const [pkg, a] of Object.entries(this.state.apps)) if (!keep.has(a.repo.toLowerCase()) && !errors.some((e) => e.repo === '*')) delete this.state.apps[pkg];
      this.state.errors = errors;
    } else {
      this.state.errors = [...this.state.errors.filter((e) => e.repo !== only), ...errors];
    }
    this.state.lastSync = new Date().toISOString();
    this.cleanup();
    this.save();
    return errors;
  }

  async #syncRepo(repo) {
    const releases = (await this.api(`/repos/${repo}/releases?limit=20&draft=false&pre-release=false`)) ?? [];
    const withApk = releases.filter((r) => !r.draft && !r.prerelease && r.assets?.some((a) => /\.apk$/i.test(a.name)));
    if (!withApk.length) return;
    const rel = withApk[0];
    const asset = rel.assets.filter((a) => /\.apk$/i.test(a.name)).sort((a, b) => /universal/i.test(b.name) - /universal/i.test(a.name))[0];
    const known = Object.values(this.state.apps).find((a) => a.repo === repo);

    let version = known?.version;
    if (!version || version.assetId !== asset.id) {
      const buf = await this.api(asset.browser_download_url, { raw: true });
      if (!buf) throw new Error(`could not download ${asset.name}`);
      const info = readApk(buf);
      if (known && known.pkg !== info.packageName) throw new Error(`package changed from ${known.pkg} to ${info.packageName}`);
      if (known && info.versionCode <= known.version.code && known.version.assetId !== asset.id)
        console.warn(`${repo}: release ${rel.tag_name} has versionCode ${info.versionCode}, not higher than ${known.version.code}: phones will not update`);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      const file = `${info.packageName}-${info.versionCode}.apk`;
      fs.writeFileSync(path.join(this.apkDir, file + '.tmp'), buf);
      fs.renameSync(path.join(this.apkDir, file + '.tmp'), path.join(this.apkDir, file));
      version = {
        code: info.versionCode, name: info.versionName, minSdk: info.minSdk, targetSdk: info.targetSdk,
        size: buf.length, sha256, file, assetId: asset.id, tag: rel.tag_name,
        releasedAt: rel.published_at ?? rel.created_at, permissions: info.permissions,
      };
    }

    const pkg = known?.pkg ?? version.file.replace(/-\d+\.apk$/, '');
    const meta = await this.#storeFolder(repo, version.tag, pkg);
    const history = withApk.slice(0, 8).map((r) => ({ tag: r.tag_name, name: r.name || r.tag_name, date: r.published_at ?? r.created_at, notes: (r.body ?? '').trim() }));
    const repoInfo = await this.api(`/repos/${repo}`).catch(() => null);
    this.state.apps[pkg] = {
      pkg, repo,
      name: meta.name || repoInfo?.name || repo.split('/')[1],
      summary: meta.summary || repoInfo?.description || '',
      description: meta.description || '',
      category: meta.category || '',
      color: /^#[0-9a-f]{6}$/i.test(meta.color ?? '') ? meta.color : '#F76707',
      hidden: !!meta.hidden,
      en: english(meta),
      web: webUrl(meta.web),
      icon: meta.icon, screenshots: meta.screenshots,
      version, history,
      // the version before stays downloadable a while, so a phone that is downloading right now can finish
      previous: known && known.version.file !== version.file ? known.version.file : known?.previous ?? null,
      updatedAt: version.releasedAt,
    };
  }

  /** Reads store/store.json, store/description.md, store/icon.*, store/screenshots/* at the release tag. */
  async #storeFolder(repo, tag, pkg) {
    const ref = encodeURIComponent(tag);
    const list = (await this.api(`/repos/${repo}/contents/store?ref=${ref}`)) ?? [];
    if (!Array.isArray(list)) return {};
    const meta = {};
    const raw = (p) => this.api(`/repos/${repo}/raw/${p.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`, { raw: true });
    const jsonFile = list.find((f) => f.name === 'store.json');
    if (jsonFile) {
      try { Object.assign(meta, JSON.parse((await raw(jsonFile.path)).toString('utf8'))); } catch (e) { throw new Error(`store/store.json: ${e.message}`); }
    }
    const desc = list.find((f) => /^description(\.de)?\.md$/i.test(f.name));
    if (desc) meta.description = (await raw(desc.path)).toString('utf8').trim();
    // optional English texts: store.json "en": { name, summary, category } and description.en.md
    const descEn = list.find((f) => /^description\.en\.md$/i.test(f.name));
    if (descEn) meta.descriptionEn = (await raw(descEn.path)).toString('utf8').trim();
    const pkgDir = pkg.replace(/[^\w.-]/g, '_');
    const keepMedia = async (f) => {
      const buf = await raw(f.path);
      const name = `${path.basename(f.name, path.extname(f.name))}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10)}${path.extname(f.name).toLowerCase()}`;
      const dir = path.join(this.mediaDir, pkgDir);
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(path.join(dir, name))) fs.writeFileSync(path.join(dir, name), buf);
      return `/media/${pkgDir}/${name}`;
    };
    const icon = list.find((f) => /^icon\.(png|jpe?g|webp|svg)$/i.test(f.name));
    meta.icon = icon ? await keepMedia(icon) : null;
    meta.screenshots = [];
    const shotDir = list.find((f) => f.type === 'dir' && f.name === 'screenshots');
    if (shotDir) {
      const shots = ((await this.api(`/repos/${repo}/contents/store/screenshots?ref=${ref}`)) ?? []).filter((f) => f.type === 'file' && IMG.test(f.name));
      shots.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      for (const s of shots.slice(0, 12)) meta.screenshots.push(await keepMedia(s));
    }
    return meta;
  }

  /** Deletes APKs and pictures nothing points at any more (keeps the one version before the current). */
  cleanup() {
    const files = new Set(), media = new Set();
    for (const a of Object.values(this.state.apps)) {
      files.add(a.version.file);
      if (a.previous) files.add(a.previous);
      for (const m of [a.icon, ...(a.screenshots ?? [])]) if (m) media.add(m);
    }
    for (const f of fs.readdirSync(this.apkDir)) if (!files.has(f)) fs.rmSync(path.join(this.apkDir, f), { force: true });
    for (const dir of fs.readdirSync(this.mediaDir)) {
      for (const f of fs.readdirSync(path.join(this.mediaDir, dir))) if (!media.has(`/media/${dir}/${f}`)) fs.rmSync(path.join(this.mediaDir, dir, f));
    }
  }

  // ---------- what the phones and the web page get ----------
  #brief(a) {
    return {
      pkg: a.pkg, name: a.name, summary: a.summary, category: a.category, color: a.color, icon: a.icon,
      versionCode: a.version.code, versionName: a.version.name, minSdk: a.version.minSdk,
      size: a.version.size, sha256: a.version.sha256, apk: `/apk/${a.version.file}`, updatedAt: a.updatedAt,
      shots: (a.screenshots ?? []).slice(0, 3),   // the start page shows a few pictures of every app
      en: a.en ? { name: a.en.name, summary: a.en.summary, category: a.en.category } : undefined,
      web: a.web ?? null,
    };
  }

  overview() {
    const apps = Object.values(this.state.apps);
    const self = apps.find((a) => a.pkg === this.cfg.storePackage);
    return {
      store: self ? this.#brief(self) : null,
      apps: apps.filter((a) => a.pkg !== this.cfg.storePackage && !a.hidden).map((a) => this.#brief(a)).sort((x, y) => x.name.localeCompare(y.name, 'de')),
      lastSync: this.state.lastSync,
    };
  }

  details(pkg) {
    const a = this.state.apps[pkg];
    if (!a) return null;
    const b = this.#brief(a);
    if (b.en && a.en.description) b.en.description = a.en.description;
    return { ...b, description: a.description, screenshots: a.screenshots, history: a.history, targetSdk: a.version.targetSdk, permissions: a.version.permissions ?? [] };
  }
}
