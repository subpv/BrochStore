// BrochStore web page. In a normal browser it is the catalog with download links and the "get the app" guide.
// Inside the BrochStore Android app, window.BrochNative is there and the buttons install, update and open apps.
'use strict';

const N = window.BrochNative || null;               // the Android app's bridge (null in a browser)
const inApp = !!N;
const isAndroid = /Android/i.test(navigator.userAgent);
// In the app the native frame already keeps the page clear of the status and navigation bar.
if (inApp) document.documentElement.classList.add('in-app');
const view = document.getElementById('view');
const S = {
  catalog: null,       // { store, apps, lastSync }
  details: {},         // pkg → details
  reviews: {},         // pkg → { avg, count, dist, mine, reviews }
  draft: {},           // pkg → { stars, name, text } of the rating being written
  installed: {},       // pkg → { code, name, mine }   (app only)
  info: null,          // { versionCode, versionName, sdk, canInstall, autoUpdate }  (app only)
  busy: {},            // pkg → { phase: 'download'|'install'|'wait', percent }
  error: null,
};

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mb = (n) => (n / 1048576).toLocaleString('de-DE', { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' MB';
const day = (d) => (d ? new Date(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const ANDROID = { 21: '5', 22: '5.1', 23: '6', 24: '7', 25: '7.1', 26: '8', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
const androidName = (sdk) => 'Android ' + (ANDROID[sdk] ?? `(API ${sdk})`);
const I = {
  gear: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg class="i" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  check: '<svg class="i" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>',
  down: '<svg class="i" viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M5 20h14"/></svg>',
  close: '<svg class="i" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  shield: '<svg class="i" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  refresh: '<svg class="i" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg>',
};

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

/** Very small Markdown: paragraphs, "- " lists, ### headings, **bold**, links. Everything else is plain text. */
function md(text) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="text-decoration:underline">$1</a>');
  const out = []; let list = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (li) { (list ??= []).push(`<li>${inline(li[1])}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    if (h) out.push(`<h3>${inline(h[1])}</h3>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}

function icon(a, big = false) {
  const cls = big ? 'ico big' : 'ico';
  return a.icon ? `<div class="${cls}"><img src="${esc(a.icon)}" alt="" loading="lazy"></div>`
    : `<div class="${cls}" style="background:${esc(a.color)}">${esc((a.name || '?')[0].toUpperCase())}</div>`;
}

// ---------- talking to the server and to the phone ----------
async function load() {
  try {
    const r = await fetch('/api/catalog', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    S.catalog = await r.json(); S.error = null;
  } catch { S.error = 'Der Store ist gerade nicht erreichbar. Bist du online?'; }
  readPhone();
}

function readPhone() {
  if (!inApp) return;
  try {
    S.info = JSON.parse(N.info());
    const pkgs = (S.catalog?.apps ?? []).map((a) => a.pkg);
    if (S.catalog?.store) pkgs.push(S.catalog.store.pkg);
    S.installed = JSON.parse(N.installed(JSON.stringify(pkgs)));
  } catch (e) { console.error(e); }
}

async function details(pkg) {
  if (!S.details[pkg]) {
    const r = await fetch(`/api/apps/${encodeURIComponent(pkg)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    S.details[pkg] = await r.json();
  }
  return S.details[pkg];
}

// ---------- ratings ----------
/** One rating per phone: the app's Android ID, in a browser a random ID it keeps. */
function deviceId() {
  if (S.info?.device) return S.info.device;
  let id = localStorage.getItem('brochDevice');
  if (!id) {
    id = 'w-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('brochDevice', id);
  }
  return id;
}

async function reviews(pkg, init = {}) {
  const r = await fetch(`/api/apps/${encodeURIComponent(pkg)}/reviews`, { cache: 'no-store', ...init, headers: { 'X-Broch-Device': deviceId(), ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || 'Das hat nicht geklappt');
  S.reviews[pkg] = body;
  const d = S.draft[pkg];
  if (body.mine && !d) S.draft[pkg] = { stars: body.mine.stars, name: body.mine.name, text: body.mine.text };
  return body;
}

const stars = (n, cls = '') => `<span class="stars ${cls}" aria-label="${n} von 5 Sternen">${[1, 2, 3, 4, 5].map((i) => `<i class="${n >= i - 0.25 ? 'on' : n >= i - 0.75 ? 'half' : ''}">★</i>`).join('')}</span>`;
const avgText = (r) => (r?.count ? `★ ${String(r.avg).replace('.', ',')}` : '');

function ratingSection(a) {
  const r = S.reviews[a.pkg];
  if (!r) return '<div class="sec"><h2>Bewertungen</h2></div><div class="skeleton" style="height:90px"></div>';
  const d = S.draft[a.pkg] ?? { stars: 0, name: localStorage.getItem('brochName') || '', text: '' };
  const max = Math.max(1, ...r.dist);
  const summary = r.count
    ? `<div class="card rating"><div class="big"><b>${String(r.avg).replace('.', ',')}</b>${stars(r.avg)}<span class="muted small">${r.count} ${r.count === 1 ? 'Bewertung' : 'Bewertungen'}</span></div>
        <div class="bars">${[5, 4, 3, 2, 1].map((n) => `<div><span>${n}</span><i style="width:${(r.dist[n - 1] / max) * 100}%"></i></div>`).join('')}</div></div>`
    : '<p class="muted">Noch keine Bewertungen. Sei die oder der Erste!</p>';
  const form = `<div class="card mine"><b>${r.mine ? 'Deine Bewertung' : 'Wie findest du die App?'}</b>
      <div class="pick" role="radiogroup">${[1, 2, 3, 4, 5].map((i) => `<button class="${i <= d.stars ? 'on' : ''}" data-act="star" data-n="${i}" aria-label="${i} Sterne">★</button>`).join('')}</div>
      <div class="more-fields${d.stars ? '' : ' hide'}">
        <input class="field" data-draft="name" maxlength="40" placeholder="Dein Name (optional)" value="${esc(d.name || '')}">
        <textarea class="field" data-draft="text" maxlength="1000" rows="3" placeholder="Was gefällt dir, was nicht? (optional)">${esc(d.text || '')}</textarea>
        <div class="row" style="gap:10px"><button class="btn primary" data-act="rate" data-pkg="${esc(a.pkg)}">${r.mine ? 'Ändern' : 'Senden'}</button>
        ${r.mine ? `<button class="linkbtn" data-act="unrate" data-pkg="${esc(a.pkg)}">Löschen</button>` : ''}</div>
      </div></div>`;
  const list = r.reviews.map((x) => `<div class="review"><div class="who"><b>${esc(x.name || 'Jemand')}</b>${stars(x.stars, 'small')}<span class="muted small">${day(x.edited || x.date)}</span></div><p>${esc(x.text)}</p></div>`).join('');
  return `<div class="sec"><h2>Bewertungen</h2></div>${summary}${form}${list}`;
}

/** What the button for an app should say and do. */
function stateOf(a) {
  if (S.busy[a.pkg]) return 'busy';
  if (!inApp) return 'download';
  if (S.info && a.minSdk > S.info.sdk) return 'tooOld';
  const have = S.installed[a.pkg];
  if (!have) return 'install';
  if (have.code < a.versionCode) return 'update';
  return 'open';
}

function button(a, big = false) {
  const st = stateOf(a);
  const cls = `btn ${big ? 'big block ' : ''}`;
  const b = S.busy[a.pkg];
  if (st === 'busy') {
    const label = b.phase === 'download' ? (b.percent >= 0 ? `${b.percent} %` : 'Lädt…') : b.phase === 'wait' ? 'Wartet…' : 'Installiert…';
    return `<button class="${cls}busy" disabled><span class="bar" style="width:${b.phase === 'download' ? Math.max(4, b.percent) : 100}%"></span><span class="lbl">${label}</span></button>`;
  }
  if (st === 'download') return `<a class="${cls}${big ? 'primary' : ''}" href="${esc(a.apk)}" download data-stop>${I.down}<span>${big ? `Herunterladen (${mb(a.size)})` : 'Laden'}</span></a>`;
  if (st === 'tooOld') return `<button class="${cls}" disabled>Geht nicht</button>`;
  if (st === 'install') return `<button class="${cls}primary" data-act="install" data-pkg="${esc(a.pkg)}">Installieren</button>`;
  if (st === 'update') return `<button class="${cls}primary" data-act="install" data-pkg="${esc(a.pkg)}">Aktualisieren</button>`;
  return `<button class="${cls}${big ? 'teal' : ''}" data-act="open" data-pkg="${esc(a.pkg)}">Öffnen</button>`;
}

function install(pkg) {
  const a = S.catalog.apps.find((x) => x.pkg === pkg) || (S.catalog.store?.pkg === pkg ? S.catalog.store : null);
  if (!a || S.busy[pkg]) return;
  if (S.info && !S.info.canInstall) { allowInstalls(); return; }
  S.busy[pkg] = { phase: 'download', percent: 0 };
  render();
  N.install(a.pkg, new URL(a.apk, location.href).href, a.sha256, a.versionCode, a.name);
}

function allowInstalls() { N.allowInstalls(); }

/** Updates the store itself owns run without a question; with the store open we can just start them. */
function autoUpdateNow() {
  if (!inApp || !S.info?.autoUpdate || !S.info.canInstall || !S.catalog) return;
  for (const a of S.catalog.apps) {
    const have = S.installed[a.pkg];
    if (have?.mine && have.code < a.versionCode && !S.busy[a.pkg]) install(a.pkg);
  }
  // The store updates itself last, once nothing else is installing: Android closes it for that.
  const st = S.catalog.store;
  if (st && S.info.versionCode < st.versionCode && !Object.keys(S.busy).length) install(st.pkg);
}

// events from the Android app
window.brochEvent = (e) => {
  if (typeof e === 'string') e = JSON.parse(e);
  const a = S.catalog?.apps.find((x) => x.pkg === e.pkg);
  if (e.type === 'progress') S.busy[e.pkg] = { phase: 'download', percent: e.percent };
  else if (e.type === 'installing') S.busy[e.pkg] = { phase: 'install', percent: 100 };
  else if (e.type === 'waiting') S.busy[e.pkg] = { phase: 'wait', percent: 100 };
  else if (e.type === 'done') { delete S.busy[e.pkg]; readPhone(); if (a) toast(`${a.name} ist jetzt auf dem neuesten Stand`); }
  else if (e.type === 'failed') { delete S.busy[e.pkg]; readPhone(); if (e.message !== 'abgebrochen') toast(e.message || 'Hat nicht geklappt. Versuch es nochmal.'); }
  else if (e.type === 'resume') { load().then(() => { render(); autoUpdateNow(); }); return; }
  render();
};

// ---------- screens ----------
const routes = [
  [/^\/$/, home],
  [/^\/app\/([\w.]+)$/, appPage],
  [/^\/einstellungen$/, settings],
];

function go(path) { history.pushState({}, '', path); render(true); }

function render(scrollTop = false) {
  const p = location.pathname;
  for (const [re, fn] of routes) { const m = re.exec(p); if (m) { fn(...m.slice(1)); if (scrollTop) scrollTo(0, 0); return; } }
  history.replaceState({}, '', '/'); home();
}

function topbar() {
  return `<header class="topbar"><div class="brand"><img src="/icons/logo.svg" alt="">BrochStore</div>
    ${inApp ? `<button class="iconbtn" data-go="/einstellungen" aria-label="Einstellungen">${I.gear}</button>` : ''}</header>`;
}

function home() {
  const c = S.catalog;
  let html = topbar();
  if (S.error && !c) { view.innerHTML = html + `<div class="card">${esc(S.error)}<div class="row" style="margin-top:12px"><button class="btn primary" data-act="reload">${I.refresh} Nochmal</button></div></div>`; return; }
  if (!c) { view.innerHTML = html + '<div class="skeleton"></div>'.repeat(4); return; }

  if (!inApp) html += getTheApp(c);
  if (inApp && S.info && !S.info.canInstall) {
    html += `<div class="card warn"><h2>${I.shield} Einmal erlauben</h2>
      <p class="muted">Damit BrochStore Apps installieren und von allein aktualisieren kann, musst du es <b>einmal</b> erlauben. Tippe unten, schalte den Schalter ein und komm zurück.</p>
      <div class="row" style="margin-top:12px"><button class="btn primary block" data-act="allow">Erlauben</button></div></div>`;
  }
  if (inApp && S.info?.canInstall && N.openPlayProtect && !localStorage.getItem('ppDone')) {
    html += `<div class="card warn"><h2>${I.shield} Einmal einrichten</h2>
      <p class="muted">Damit Google nicht bei jedem Update fragt: Tippe auf <b>Play Protect öffnen</b> und schalte <b>„Erkennung schädlicher Apps verbessern“</b> aus <span class="small">(englisch: „Improve harmful app detection“)</span>. Den Schalter darüber an lassen. Dann zurückkommen.</p>
      <div class="row" style="margin-top:12px;gap:10px"><button class="btn primary" data-act="pp">Play Protect öffnen</button><button class="btn" data-act="ppdone">Erledigt</button></div></div>`;
  }
  if (inApp) {
    const updates = c.apps.filter((a) => S.installed[a.pkg] && S.installed[a.pkg].code < a.versionCode);
    const storeUpd = c.store && S.info && S.info.versionCode < c.store.versionCode;
    if (updates.length || storeUpd) {
      html += `<div class="card"><h2>Updates</h2><p class="muted small">${S.info?.autoUpdate ? 'Laufen gleich von allein durch. Du musst nichts tun.' : 'Tippe auf „Aktualisieren“.'}</p>
        <div class="apps" style="margin-top:6px">${updates.map(row).join('')}${storeUpd ? row({ ...c.store, name: 'BrochStore', summary: 'Der Store selbst', icon: '/icons/logo.svg' }) : ''}</div></div>`;
    } else if (Object.keys(S.installed).length) {
      html += `<div class="card ok"><div class="tick">${I.check}</div><div><b>Alles ist aktuell</b><div class="muted small">Neue Versionen kommen von allein.</div></div></div>`;
    }
  }
  html += `<div class="sec"><h2>Apps</h2><span class="muted small">${c.apps.length}</span></div>`;
  html += c.apps.length ? `<div class="apps">${c.apps.map((a) => (a.shots?.length ? showcase(a) : row(a))).join('')}</div>` : '<div class="empty">Noch keine Apps im Store.</div>';
  view.innerHTML = html;
}

function row(a) {
  const to = a.pkg === S.catalog?.store?.pkg ? '/einstellungen' : `/app/${a.pkg}`;
  return `<div class="app" data-go="${esc(to)}">${icon(a)}<div class="meta"><div class="name">${esc(a.name)}</div><div class="sum">${esc(a.summary || a.category)}</div></div>${button(a)}</div>`;
}

/** Play Protect asks to upload every new version of an app Google has not seen; this one switch stops it. */
const PLAY_PROTECT = `Im <b>Play Store</b> oben rechts aufs <b>Profilbild</b> → <b>Play Protect</b> → <b>Zahnrad</b>. Dort <b>„Erkennung schädlicher Apps verbessern“</b> ausschalten <span class="muted">(englisch: „Improve harmful app detection“)</span>. Den Schalter darüber, „Apps mit Play Protect scannen“, <b>an</b> lassen.`;

/** An app with pictures: name, button and a strip of screenshots. Pictures say more than a summary. */
function showcase(a) {
  return `<div class="showcase" data-go="/app/${esc(a.pkg)}">
    <div class="app">${icon(a)}<div class="meta"><div class="name">${esc(a.name)}</div><div class="sum">${esc(a.category || '')}${a.rating?.count ? ` <span class="rate">${avgText(a.rating)}</span>` : ''}</div></div>${button(a)}</div>
    <div class="strip">${a.shots.map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div></div>`;
}

function getTheApp(c) {
  if (!isAndroid) {
    let qr = '';
    try { qr = window.qrSvg ? window.qrSvg(location.origin) : ''; } catch { qr = ''; }
    return `<div class="card hero qr-card"><div><h2>Für dein Android-Handy</h2><p class="muted">${qr ? 'Scanne den Code mit der Kamera deines Handys oder öffne' : 'Öffne'} <b>${esc(location.host)}</b> auf deinem Android-Handy und hol dir dort die BrochStore-App. Dann aktualisieren sich deine Apps von allein.</p></div>${qr}</div>`;
  }
  return `<div class="card hero"><h2>Hol dir die BrochStore-App</h2>
    <p class="muted">Mit der App installierst du alles mit einem Tipp, und Updates kommen <b>von allein</b>.</p>
    <ol class="steps">
      <li><span><b>Zuerst einmal:</b> ${PLAY_PROTECT} Sonst fragt Google bei jedem Update nach.</span></li>
      <li><span>Unten auf <b>App herunterladen</b> tippen.</span></li>
      <li><span>Die Datei öffnen. Fragt das Handy, ob es Apps aus dieser Quelle installieren darf: <b>Erlauben</b>.</span></li>
      <li><span><b>Installieren</b> tippen. Fertig. Ab jetzt nur noch die BrochStore-App benutzen.</span></li>
    </ol>
    ${c.store ? `<a class="btn primary big block" href="/brochstore.apk" download>${I.down} App herunterladen (${mb(c.store.size)})</a>` : '<p class="muted small">Die App ist noch nicht veröffentlicht.</p>'}</div>`;
}

async function appPage(pkg) {
  const brief = S.catalog?.apps.find((a) => a.pkg === pkg);
  const backbar = `<div class="back"><button class="iconbtn" data-act="back" aria-label="Zurück">${I.back}</button></div>`;
  if (!brief && S.catalog) { view.innerHTML = backbar + '<div class="empty">Diese App gibt es hier nicht (mehr).</div>'; return; }
  const a = { ...(brief ?? {}), ...(S.details[pkg] ?? {}) };
  if (!S.details[pkg]) {
    view.innerHTML = backbar + '<div class="skeleton" style="height:120px"></div><div class="skeleton"></div>';
    if (await details(pkg) && location.pathname === `/app/${pkg}`) render();
    return;
  }
  if (!S.reviews[pkg]) reviews(pkg).then(() => location.pathname === `/app/${pkg}` && render()).catch(() => {});
  const have = S.installed[pkg];
  const latest = a.history?.[0];
  view.innerHTML = backbar + `
    <div class="head">${icon(a, true)}<div><h1>${esc(a.name)}</h1><div class="sub">${esc(a.category || 'App')}${a.rating?.count ? ` <span class="rate">${avgText(a.rating)} (${a.rating.count})</span>` : ''}</div>
      ${have ? `<div class="muted small">Installiert: ${esc(have.name)}</div>` : ''}</div></div>
    ${button(a, true)}
    ${!inApp && isAndroid && S.catalog.store ? '<p class="muted small" style="text-align:center;margin-top:8px">Tipp: Mit der BrochStore-App kommen Updates von allein.</p>' : ''}
    ${a.screenshots?.length ? `<div class="shots">${a.screenshots.map((s, i) => `<img src="${esc(s)}" alt="Bild ${i + 1}" data-shot="${i}" loading="lazy">`).join('')}</div>` : ''}
    ${a.summary ? `<p class="lead">${esc(a.summary)}</p>` : ''}
    ${latest ? `<div class="card new"><b>Neu in ${esc(a.versionName)}</b> <span class="when">· ${day(latest.date)}</span><div class="text">${md(latest.notes) || '<p class="muted">Kleine Verbesserungen.</p>'}</div></div>` : ''}
    ${ratingSection(a)}
    ${a.description ? `<details class="more"><summary>Mehr über die App</summary><div class="text">${md(a.description)}</div></details>` : ''}
    <details class="more"><summary>Infos</summary><dl class="info">
      <dt>Version</dt><dd>${esc(a.versionName)}</dd>
      <dt>Größe</dt><dd>${mb(a.size)}</dd>
      <dt>Aktualisiert</dt><dd>${day(a.updatedAt)}</dd>
      <dt>Braucht</dt><dd>${androidName(a.minSdk)} oder neuer</dd>
    </dl></details>
    ${inApp && have ? `<div style="text-align:center"><button class="linkbtn" data-act="uninstall" data-pkg="${esc(pkg)}">Deinstallieren</button></div>` : ''}`;
}

function settings() {
  if (!inApp) { history.replaceState({}, '', '/'); return home(); }
  const i = S.info ?? {};
  view.innerHTML = `<div class="back"><button class="iconbtn" data-act="back" aria-label="Zurück">${I.back}</button><h1>Einstellungen</h1></div>
    <div class="card"><label class="switch-row"><div><b>Apps von allein aktualisieren</b><div class="muted small">Neue Versionen werden im Hintergrund installiert, wie beim Play Store. Empfohlen.</div></div>
      <input type="checkbox" class="switch" data-act="auto" ${i.autoUpdate ? 'checked' : ''}></label></div>
    <div class="card"><h2>${I.shield} Kein Google-Fenster bei Updates</h2><p class="muted small" style="margin-top:6px">Fragt Google Play Protect bei einem Update, ob es die App „scannen“ soll? Das stellst du einmal ab: ${PLAY_PROTECT}</p>${N?.openPlayProtect ? `<button class="btn block" data-act="pp" style="margin-top:12px">Play Protect öffnen</button>` : ''}</div>
    <div class="card"><button class="btn block" data-act="check">${I.refresh} Jetzt nach Updates suchen</button></div>
    <div class="card"><dl class="info" style="margin:0">
      <dt>BrochStore</dt><dd>${esc(i.versionName ?? '')}</dd>
      <dt>Dein Handy</dt><dd>${androidName(i.sdk)}</dd>
      <dt>Darf installieren</dt><dd>${i.canInstall ? 'Ja' : '<button class="linkbtn" data-act="allow" style="padding:0">Nein, erlauben</button>'}</dd>
      <dt>Stille Updates</dt><dd>${i.sdk >= 31 ? 'Ja' : 'Nein (erst ab Android 12)'}</dd>
    </dl></div>`;
}

function viewer(list, start) {
  const v = document.createElement('div');
  v.className = 'viewer';
  v.innerHTML = list.map((s) => `<img src="${esc(s)}" alt="">`).join('') + `<button class="iconbtn" aria-label="Schließen">${I.close}</button>`;
  document.body.append(v);
  v.scrollLeft = start * v.clientWidth;
  const close = () => { v.remove(); window.removeEventListener('popstate', close); };
  history.pushState({ viewer: 1 }, '');
  window.addEventListener('popstate', close);
  v.addEventListener('click', (e) => { if (e.target.closest('.iconbtn') || e.target === v) history.back(); });
}

// typed rating text lives in S.draft, so a re-render (progress, resume) never loses it
view.addEventListener('input', (e) => {
  const f = e.target.dataset?.draft;
  if (!f) return;
  const pkg = location.pathname.split('/')[2];
  S.draft[pkg] = { ...(S.draft[pkg] ?? { stars: 0 }), [f]: e.target.value };
});

// ---------- clicks ----------
view.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act],[data-go],[data-shot],[data-stop]');
  if (!t) return;
  if (t.dataset.stop !== undefined) { e.stopPropagation(); return; }    // download link inside a row
  if (t.dataset.shot !== undefined) return viewer(S.details[location.pathname.split('/')[2]].screenshots, +t.dataset.shot);
  const act = t.dataset.act;
  if (!act) return go(t.dataset.go);
  e.stopPropagation();
  if (act === 'install') install(t.dataset.pkg);
  else if (act === 'open') N.open(t.dataset.pkg);
  else if (act === 'uninstall') N.uninstall(t.dataset.pkg);
  else if (act === 'pp') {
    const r = N.openPlayProtect();
    if (r === 'store') toast('Im Play Store: Profilbild → Play Protect → Zahnrad');
    else if (r === 'none') toast('Bitte im Play Store: Profilbild → Play Protect → Zahnrad');
  }
  else if (act === 'star') {
    const pkg = location.pathname.split('/')[2], n = +t.dataset.n;
    S.draft[pkg] = { ...(S.draft[pkg] ?? { name: localStorage.getItem('brochName') || '', text: '' }), stars: n };
    view.querySelectorAll('.pick button').forEach((b) => b.classList.toggle('on', +b.dataset.n <= n));
    view.querySelector('.more-fields')?.classList.remove('hide');
  }
  else if (act === 'rate') {
    const pkg = t.dataset.pkg, d = S.draft[pkg];
    if (!d?.stars) { toast('Tippe erst auf die Sterne'); return; }
    if (d.name) localStorage.setItem('brochName', d.name);
    t.disabled = true;
    reviews(pkg, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(() => { toast('Danke für deine Bewertung!'); render(); })
      .catch((err) => { toast(err.message); t.disabled = false; });
  }
  else if (act === 'unrate') {
    const pkg = t.dataset.pkg;
    reviews(pkg, { method: 'DELETE' }).then(() => { delete S.draft[pkg]; toast('Bewertung gelöscht'); render(); }).catch((err) => toast(err.message));
  }
  else if (act === 'ppdone') { localStorage.setItem('ppDone', '1'); render(); }
  else if (act === 'allow') allowInstalls();
  else if (act === 'back') history.length > 1 ? history.back() : go('/');
  else if (act === 'reload') load().then(render);
  else if (act === 'check') { N.checkUpdates(); toast('Suche nach Updates…'); load().then(() => { render(); autoUpdateNow(); }); }
});
view.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'auto') { N.setAutoUpdate(e.target.checked); readPhone(); toast(e.target.checked ? 'Updates kommen jetzt von allein' : 'Updates nur noch, wenn du tippst'); }
});
window.addEventListener('popstate', () => render());

render();
load().then(() => { render(); autoUpdateNow(); });
setInterval(() => { if (!document.hidden) load().then(render); }, 5 * 60_000);
