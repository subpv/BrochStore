// Reads what the store needs from an APK file without any Android tools:
// package name, versionCode, versionName, minSdk and targetSdk from the binary AndroidManifest.xml.
import zlib from 'node:zlib';

/** Returns the bytes of one file inside a ZIP (an APK is a ZIP), or null. */
export function zipEntry(buf, wanted) {
  const min = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('broken zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === wanted) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + csize);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error(`zip method ${method} not supported`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function stringPool(buf, at) {
  const headerSize = buf.readUInt16LE(at + 2);
  const count = buf.readUInt32LE(at + 8), flags = buf.readUInt32LE(at + 16), start = buf.readUInt32LE(at + 20);
  const utf8 = (flags & 0x100) !== 0;
  const out = [];
  for (let i = 0; i < count; i++) {
    let p = at + start + buf.readUInt32LE(at + headerSize + i * 4);
    if (utf8) {
      p += buf[p] & 0x80 ? 2 : 1;                       // length in UTF-16 units: skipped
      let len = buf[p];
      if (len & 0x80) { len = ((len & 0x7f) << 8) | buf[p + 1]; p += 2; } else p += 1;
      out.push(buf.toString('utf8', p, p + len));
    } else {
      let len = buf.readUInt16LE(p);
      if (len & 0x8000) { len = ((len & 0x7fff) << 16) | buf.readUInt16LE(p + 2); p += 4; } else p += 2;
      out.push(buf.toString('utf16le', p, p + len * 2));
    }
  }
  return out;
}

// Android attribute resource ids: obfuscated builds can leave the attribute names empty.
const ATTR = { 0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x0101020c: 'minSdkVersion', 0x01010270: 'targetSdkVersion', 0x01010003: 'name' };

/** Parses the binary AndroidManifest.xml into a list of elements {name, attrs}. */
export function parseManifest(buf) {
  if (buf.readUInt16LE(0) !== 0x0003) throw new Error('not a binary manifest');
  let strings = [], resIds = [];
  const elements = [];
  let p = buf.readUInt16LE(2);
  while (p < buf.length) {
    const type = buf.readUInt16LE(p), headerSize = buf.readUInt16LE(p + 2), size = buf.readUInt32LE(p + 4);
    if (size === 0) break;
    if (type === 0x0001) strings = stringPool(buf, p);
    else if (type === 0x0180) for (let i = p + headerSize; i < p + size; i += 4) resIds.push(buf.readUInt32LE(i));
    else if (type === 0x0102) {
      const ext = p + 16;
      const name = strings[buf.readUInt32LE(ext + 4)];
      const attrStart = buf.readUInt16LE(ext + 8), attrSize = buf.readUInt16LE(ext + 10), attrCount = buf.readUInt16LE(ext + 12);
      const attrs = {};
      for (let i = 0; i < attrCount; i++) {
        const a = ext + attrStart + i * attrSize;
        const nameIdx = buf.readUInt32LE(a + 4), raw = buf.readUInt32LE(a + 8);
        const dataType = buf[a + 15], data = buf.readUInt32LE(a + 16);
        const key = ATTR[resIds[nameIdx]] ?? strings[nameIdx];
        if (!key) continue;
        if (dataType === 0x03) attrs[key] = strings[data];
        else if (dataType >= 0x10 && dataType <= 0x1f) attrs[key] = data | 0;
        else if (raw !== 0xffffffff) attrs[key] = strings[raw];
        else attrs[key] = { ref: data, type: dataType };
      }
      elements.push({ name, attrs });
    }
    p += size;
  }
  return elements;
}

/** What the store needs to know about an APK. */
export function readApk(buf) {
  const manifest = zipEntry(buf, 'AndroidManifest.xml');
  if (!manifest) throw new Error('APK has no AndroidManifest.xml');
  const els = parseManifest(manifest);
  const m = els.find((e) => e.name === 'manifest');
  if (!m?.attrs.package) throw new Error('APK manifest has no package name');
  const sdk = els.find((e) => e.name === 'uses-sdk')?.attrs ?? {};
  const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? +v : null);
  return {
    packageName: m.attrs.package,
    versionCode: num(m.attrs.versionCode) ?? 0,
    versionName: typeof m.attrs.versionName === 'string' ? m.attrs.versionName : String(m.attrs.versionCode ?? ''),
    minSdk: num(sdk.minSdkVersion) ?? 1,
    targetSdk: num(sdk.targetSdkVersion) ?? num(sdk.minSdkVersion) ?? 1,
    permissions: els.filter((e) => e.name === 'uses-permission').map((e) => e.attrs.name).filter((n) => typeof n === 'string'),
  };
}
