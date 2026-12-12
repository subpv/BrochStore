// Ratings and comments: one per device and app, 1–5 stars, an optional name and text.
// The device sends a random or Android ID; only a salted hash of it is stored, never the ID itself.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_TEXT = 1000;
const MAX_NAME = 40;

export class Reviews {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'reviews.json');
    try { this.state = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.state = {}; }
    this.state.salt ??= crypto.randomBytes(16).toString('hex');
    this.state.apps ??= {};          // pkg → [{ id, who, stars, name, text, version, date, edited }]
    this.save();
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 1));
    fs.renameSync(tmp, this.file);
  }

  /** The stored form of a device: a hash, so the file says nothing about the phone. */
  who(device) {
    return crypto.createHash('sha256').update(this.state.salt + ':' + device).digest('hex').slice(0, 32);
  }

  static validDevice(d) { return typeof d === 'string' && /^[\w-]{8,80}$/.test(d); }

  summary(pkg) {
    const list = this.state.apps[pkg] ?? [];
    if (!list.length) return { avg: 0, count: 0 };
    return { avg: Math.round((list.reduce((s, r) => s + r.stars, 0) / list.length) * 10) / 10, count: list.length };
  }

  /** Everything the app page shows; `device` marks the caller's own review. */
  list(pkg, device) {
    const list = this.state.apps[pkg] ?? [];
    const me = device && Reviews.validDevice(device) ? this.who(device) : null;
    const dist = [0, 0, 0, 0, 0];
    for (const r of list) dist[r.stars - 1]++;
    const pub = (r) => ({ id: r.id, stars: r.stars, name: r.name, text: r.text, version: r.version, date: r.date, edited: r.edited || undefined });
    return {
      ...this.summary(pkg),
      dist,
      mine: me ? (list.find((r) => r.who === me) ? pub(list.find((r) => r.who === me)) : null) : null,
      reviews: list.filter((r) => r.text).sort((a, b) => (b.edited || b.date).localeCompare(a.edited || a.date)).map(pub),
    };
  }

  /** Create or change the device's review. Returns an error text or null. */
  put(pkg, { device, stars, name, text }, version) {
    if (!Reviews.validDevice(device)) return 'Gerät unbekannt';
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return 'Bitte 1 bis 5 Sterne wählen';
    name = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    text = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXT);
    const list = (this.state.apps[pkg] ??= []);
    const who = this.who(device);
    const now = new Date().toISOString();
    const old = list.find((r) => r.who === who);
    if (old) Object.assign(old, { stars, name, text, version, edited: now });
    else list.push({ id: crypto.randomBytes(6).toString('hex'), who, stars, name, text, version, date: now });
    this.save();
    return null;
  }

  /** The device removes its own review; or the admin removes one by id. */
  remove(pkg, { device, id }) {
    const list = this.state.apps[pkg] ?? [];
    const i = id ? list.findIndex((r) => r.id === id) : Reviews.validDevice(device) ? list.findIndex((r) => r.who === this.who(device)) : -1;
    if (i < 0) return false;
    list.splice(i, 1);
    this.save();
    return true;
  }
}

/** A few writes per address and hour are plenty for a family; this stops a runaway script. */
export class RateLimit {
  constructor(max = 30, ms = 3600_000) { this.max = max; this.ms = ms; this.hits = new Map(); }
  ok(key) {
    const now = Date.now();
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.ms);
    if (list.length >= this.max) { this.hits.set(key, list); return false; }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < this.ms)) this.hits.delete(k);
    return true;
  }
}
