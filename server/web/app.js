// BrochStore web page. In a normal browser it is the catalog with download links and the "get the app" guide.
// Inside the BrochStore Android app, window.BrochNative is there and the buttons install, update and open apps.
'use strict';

const N = window.BrochNative || null;               // the Android app's bridge (null in a browser)
const inApp = !!N;
const isAndroid = /Android/i.test(navigator.userAgent);
// iPhones and iPads get the web versions of the apps instead of APKs (iPadOS says "Macintosh" but has a touch screen).
const isIOS = !inApp && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
// "Add to Home Screen" is easiest in Safari; other browsers and in-app browsers (Instagram, Facebook …) hide or lack it.
const iosNotSafari = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Instagram|FBAN|FBAV|Line\/|Snapchat|musical_ly|TikTok/.test(navigator.userAgent);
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

// ---------- language: German or English, automatic or chosen in the settings ----------
const T = {
  de: {
    offline: 'Der Store ist gerade nicht erreichbar. Bist du online?', retry: 'Nochmal', failed: 'Das hat nicht geklappt',
    of5: (n) => `${n} von 5 Sternen`, ratings: 'Bewertungen', rating1: 'Bewertung', noRatings: 'Noch keine Bewertungen. Sei die oder der Erste!',
    yourRating: 'Deine Bewertung', howIsIt: 'Wie findest du die App?', nStars: (n) => `${n} Sterne`,
    yourName: 'Dein Name (optional)', yourText: 'Was gefällt dir, was nicht? (optional)', change: 'Ändern', send: 'Senden', remove: 'Löschen', someone: 'Jemand',
    loading: 'Lädt…', waiting: 'Wartet…', installing: 'Installiert…', downloadSize: (s) => `Herunterladen (${s})`, get: 'Laden', cant: 'Geht nicht',
    install: 'Installieren', update: 'Aktualisieren', open: 'Öffnen',
    upToDate: (n) => `${n} ist jetzt auf dem neuesten Stand`, tryAgain: 'Hat nicht geklappt. Versuch es nochmal.',
    settings: 'Einstellungen', back: 'Zurück', close: 'Schließen',
    allowOnce: 'Einmal erlauben', allowText: 'Damit BrochStore Apps installieren und von allein aktualisieren kann, musst du es <b>einmal</b> erlauben. Tippe unten, schalte den Schalter ein und komm zurück.', allow: 'Erlauben',
    setupOnce: 'Einmal einrichten',
    setupText: 'Damit Google nicht bei jedem Update fragt: Tippe auf <b>Play Protect öffnen</b> und schalte <b>„Erkennung schädlicher Apps verbessern“</b> aus <span class="small">(englisch: „Improve harmful app detection“)</span>. Den Schalter darüber an lassen. Dann zurückkommen.',
    openPP: 'Play Protect öffnen', done: 'Erledigt',
    updates: 'Updates', updatesAuto: 'Laufen gleich von allein durch. Du musst nichts tun.', updatesTap: 'Tippe auf „Aktualisieren“.', storeItself: 'Der Store selbst',
    allFine: 'Alles ist aktuell', allFineSub: 'Neue Versionen kommen von allein.', apps: 'Apps', noApps: 'Noch keine Apps im Store.',
    pp: 'Im <b>Play Store</b> oben rechts aufs <b>Profilbild</b> → <b>Play Protect</b> → <b>Zahnrad</b>. Dort <b>„Erkennung schädlicher Apps verbessern“</b> ausschalten <span class="muted">(englisch: „Improve harmful app detection“)</span>. Den Schalter darüber, „Apps mit Play Protect scannen“, <b>an</b> lassen.',
    forPhone: 'Für dein Handy', scanOr: 'Scanne den Code mit der Kamera deines Handys oder öffne', openOn: 'Öffne',
    forPhoneText: 'auf deinem Handy. Auf Android holst du dir dort die BrochStore-App, auf dem iPhone kommen die Apps als Icon auf den Home-Bildschirm. Updates kommen von allein.',
    iphone: 'Auf dem iPhone', iphoneText: 'Unsere Apps laufen auf dem iPhone ohne App Store. Tippe bei einer App auf <b>Holen</b>, dann zeigen wir dir Schritt für Schritt, wie sie als Icon auf deinen Home-Bildschirm kommt. Updates kommen von allein.',
    webGet: 'Holen', webGetBig: 'Aufs iPhone holen', androidOnly: 'Nur Android', androidOnlyText: 'Diese App gibt es bisher nur für Android-Handys.',
    howTitle: (n) => `So kommt ${n} auf dein iPhone`, howIntro: 'Dauert eine halbe Minute. Danach hast du ein Icon wie bei jeder anderen App.',
    how1: (n) => `Unten auf <b>${n} öffnen</b> tippen. Die App öffnet sich in Safari.`,
    how2: (share, dots) => `Auf ${share} <b>Teilen</b> tippen. Siehst du es nicht, zuerst auf ${dots} tippen.`,
    how3: (plus) => `Nach unten wischen und ${plus} <b>Zum Home-Bildschirm</b> tippen. Steht es nicht da: zuerst auf <b>Mehr</b>.`,
    how4: 'Oben rechts <b>Hinzufügen</b> tippen. Fertig! Ab jetzt startest du die App über das neue Icon.',
    openWeb: (n) => `${n} öffnen`, safariFirst: 'Das klappt am besten in <b>Safari</b>, dem Browser mit dem Kompass. Öffne diese Seite bitte dort.',
    webAlways: 'Diese Apps sind immer auf dem neuesten Stand. Updates musst du nie machen.', runsOn: 'Läuft auf', runsOnWeb: 'iPhone und Android',
    getApp: 'Hol dir die BrochStore-App', getAppText: 'Mit der App installierst du alles mit einem Tipp, und Updates kommen <b>von allein</b>.',
    step0: (pp) => `<b>Zuerst einmal:</b> ${pp} Sonst fragt Google bei jedem Update nach.`,
    step1: 'Unten auf <b>App herunterladen</b> tippen.', step2: 'Die Datei öffnen. Fragt das Handy, ob es Apps aus dieser Quelle installieren darf: <b>Erlauben</b>.',
    step3: '<b>Installieren</b> tippen. Fertig. Ab jetzt nur noch die BrochStore-App benutzen.',
    downloadApp: (s) => `App herunterladen (${s})`, notPublished: 'Die App ist noch nicht veröffentlicht.',
    gone: 'Diese App gibt es hier nicht (mehr).', installed: (v) => `Installiert: ${v}`, tipApp: 'Tipp: Mit der BrochStore-App kommen Updates von allein.',
    picture: (n) => `Bild ${n}`, newIn: (v) => `Neu in ${v}`, smallFixes: 'Kleine Verbesserungen.', moreAbout: 'Mehr über die App', infos: 'Infos',
    version: 'Version', size: 'Größe', updated: 'Aktualisiert', needs: 'Braucht', orNewer: (x) => `${x} oder neuer`, uninstall: 'Deinstallieren',
    autoTitle: 'Apps von allein aktualisieren', autoText: 'Neue Versionen werden im Hintergrund installiert, wie beim Play Store. Empfohlen.',
    noGoogle: 'Kein Google-Fenster bei Updates', noGoogleText: (pp) => `Fragt Google Play Protect bei einem Update, ob es die App „scannen“ soll? Das stellst du einmal ab: ${pp}`,
    checkNow: 'Jetzt nach Updates suchen', yourPhone: 'Dein Handy', mayInstall: 'Darf installieren', yes: 'Ja', noAllow: 'Nein, erlauben',
    quiet: 'Stille Updates', quietNo: 'Nein (erst ab Android 12)',
    language: 'Sprache', langAuto: 'Automatisch',
    ppStore: 'Im Play Store: Profilbild → Play Protect → Zahnrad', ppNone: 'Bitte im Play Store: Profilbild → Play Protect → Zahnrad',
    starsFirst: 'Tippe erst auf die Sterne', thanks: 'Danke für deine Bewertung!', removed: 'Bewertung gelöscht', tooMany: 'Zu viele Bewertungen auf einmal. Bitte später nochmal.',
    checking: 'Suche nach Updates…', autoOn: 'Updates kommen jetzt von allein', autoOff: 'Updates nur noch, wenn du tippst',
  },
  en: {
    offline: "The store can't be reached right now. Are you online?", retry: 'Try again', failed: "That didn't work",
    of5: (n) => `${n} out of 5 stars`, ratings: 'Ratings', rating1: 'rating', noRatings: 'No ratings yet. Be the first!',
    yourRating: 'Your rating', howIsIt: 'How do you like the app?', nStars: (n) => `${n} stars`,
    yourName: 'Your name (optional)', yourText: 'What do you like, what not? (optional)', change: 'Change', send: 'Send', remove: 'Delete', someone: 'Someone',
    loading: 'Loading…', waiting: 'Waiting…', installing: 'Installing…', downloadSize: (s) => `Download (${s})`, get: 'Get', cant: 'Not possible',
    install: 'Install', update: 'Update', open: 'Open',
    upToDate: (n) => `${n} is now up to date`, tryAgain: "That didn't work. Please try again.",
    settings: 'Settings', back: 'Back', close: 'Close',
    allowOnce: 'Allow once', allowText: 'So BrochStore can install apps and update them by itself, you need to allow it <b>once</b>. Tap below, turn on the switch and come back.', allow: 'Allow',
    setupOnce: 'Set up once',
    setupText: 'So Google doesn’t ask on every update: tap <b>Open Play Protect</b> and turn off <b>“Improve harmful app detection”</b>. Leave the switch above it on. Then come back.',
    openPP: 'Open Play Protect', done: 'Done',
    updates: 'Updates', updatesAuto: 'They run by themselves in a moment. Nothing to do.', updatesTap: 'Tap “Update”.', storeItself: 'The store itself',
    allFine: 'Everything is up to date', allFineSub: 'New versions arrive by themselves.', apps: 'Apps', noApps: 'No apps in the store yet.',
    pp: 'In the <b>Play Store</b>, tap your <b>profile picture</b> (top right) → <b>Play Protect</b> → <b>gear icon</b>. Turn off <b>“Improve harmful app detection”</b>. Leave “Scan apps with Play Protect” <b>on</b>.',
    forPhone: 'For your phone', scanOr: "Scan the code with your phone's camera or open", openOn: 'Open',
    forPhoneText: 'on your phone. On Android you get the BrochStore app there, on an iPhone the apps go onto your Home Screen as icons. Updates arrive by themselves.',
    iphone: 'On your iPhone', iphoneText: 'Our apps run on the iPhone without the App Store. Tap <b>Get</b> on an app and we show you step by step how it lands on your Home Screen as an icon. Updates arrive by themselves.',
    webGet: 'Get', webGetBig: 'Get it on your iPhone', androidOnly: 'Android only', androidOnlyText: 'This app is only available for Android phones so far.',
    howTitle: (n) => `How to get ${n} on your iPhone`, howIntro: 'Takes half a minute. Afterwards you have an icon like any other app.',
    how1: (n) => `Tap <b>Open ${n}</b> below. The app opens in Safari.`,
    how2: (share, dots) => `Tap ${share} <b>Share</b>. If you can't see it, tap ${dots} first.`,
    how3: (plus) => `Swipe down and tap ${plus} <b>Add to Home Screen</b>. Not there? Tap <b>More</b> first.`,
    how4: 'Tap <b>Add</b> at the top right. Done! From now on start the app from its new icon.',
    openWeb: (n) => `Open ${n}`, safariFirst: 'This works best in <b>Safari</b>, the browser with the compass. Please open this page there.',
    webAlways: 'These apps are always up to date. You never have to update them.', runsOn: 'Runs on', runsOnWeb: 'iPhone and Android',
    getApp: 'Get the BrochStore app', getAppText: 'With the app you install everything with one tap, and updates arrive <b>by themselves</b>.',
    step0: (pp) => `<b>First, once:</b> ${pp} Otherwise Google asks on every update.`,
    step1: 'Tap <b>Download app</b> below.', step2: 'Open the file. If the phone asks whether it may install apps from this source: <b>Allow</b>.',
    step3: 'Tap <b>Install</b>. Done. From now on just use the BrochStore app.',
    downloadApp: (s) => `Download app (${s})`, notPublished: 'The app has not been published yet.',
    gone: "This app isn't here (anymore).", installed: (v) => `Installed: ${v}`, tipApp: 'Tip: with the BrochStore app, updates arrive by themselves.',
    picture: (n) => `Picture ${n}`, newIn: (v) => `New in ${v}`, smallFixes: 'Small improvements.', moreAbout: 'More about the app', infos: 'Info',
    version: 'Version', size: 'Size', updated: 'Updated', needs: 'Requires', orNewer: (x) => `${x} or newer`, uninstall: 'Uninstall',
    autoTitle: 'Update apps automatically', autoText: 'New versions are installed in the background, like in the Play Store. Recommended.',
    noGoogle: 'No Google window on updates', noGoogleText: (pp) => `Does Google Play Protect ask to “scan” the app on an update? Turn that off once: ${pp}`,
    checkNow: 'Check for updates now', yourPhone: 'Your phone', mayInstall: 'May install', yes: 'Yes', noAllow: 'No, allow',
    quiet: 'Silent updates', quietNo: 'No (Android 12 or newer)',
    language: 'Language', langAuto: 'Automatic',
    ppStore: 'In the Play Store: profile picture → Play Protect → gear icon', ppNone: 'Please open the Play Store: profile picture → Play Protect → gear icon',
    starsFirst: 'Tap the stars first', thanks: 'Thanks for your rating!', removed: 'Rating deleted', tooMany: 'Too many ratings at once. Please try again later.',
    checking: 'Checking for updates…', autoOn: 'Updates now arrive by themselves', autoOff: 'Updates only when you tap',
  },
};
const langPref = () => localStorage.getItem('brochLang') || 'auto';
/** Automatic: the first language of the phone or browser; German → German, anything else → English. */
const detectLang = () => ((navigator.languages?.[0] || navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en');
let L = langPref() === 'auto' ? detectLang() : langPref();
document.documentElement.lang = L;
const t = (k, ...a) => { const v = T[L][k] ?? T.de[k]; return typeof v === 'function' ? v(...a) : v; };
const LOC = () => (L === 'de' ? 'de-DE' : 'en-GB');
/** An app's text in the chosen language: English from store/ if there is one, else the German one. */
const tx = (a, k) => (L === 'en' && a?.en?.[k]) || a?.[k];
function setLang(v) {
  if (v === 'auto') localStorage.removeItem('brochLang'); else localStorage.setItem('brochLang', v);
  L = v === 'auto' ? detectLang() : v;
  document.documentElement.lang = L;
  if (N?.setLanguage) N.setLanguage(v === 'auto' ? '' : v);
  render();
}
/** Release notes may carry an English part after a line "English:" (or "EN:"); each language shows its own part. */
function notes(text) {
  const m = /^[ \t]*(?:-{3,}[ \t]*)?(?:english|en)[ \t]*:?[ \t]*(?:-{3,})?[ \t]*$/im.exec(text ?? '');
  if (!m) return text ?? '';
  const de = text.slice(0, m.index).trim(), en = text.slice(m.index + m[0].length).trim();
  return (L === 'en' ? en : de) || de || en;
}
const num = (x) => String(x).replace('.', L === 'de' ? ',' : '.');

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mb = (n) => (n / 1048576).toLocaleString(LOC(), { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' MB';
const day = (d) => (d ? new Date(d).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const ANDROID = { 21: '5', 22: '5.1', 23: '6', 24: '7', 25: '7.1', 26: '8', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
const androidName = (sdk) => 'Android ' + (ANDROID[sdk] ?? `(API ${sdk})`);
const I = {
  gear: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg class="i" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  check: '<svg class="i" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>',
  down: '<svg class="i" viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M5 20h14"/></svg>',
  close: '<svg class="i" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  shield: '<svg class="i" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  share: '<svg class="i" viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M7 10H5v11h14V10h-2"/></svg>',
  dots: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7.5 12h.01M12 12h.01M16.5 12h.01" stroke-width="3"/></svg>',
  plus: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
  refresh: '<svg class="i" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg>',
};

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const box = document.createElement('div');
  box.className = 'toast'; box.textContent = msg;
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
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
  } catch { S.error = 'offline'; }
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
  if (!r.ok) throw new Error(r.status === 429 ? t('tooMany') : t('failed'));
  S.reviews[pkg] = body;
  const d = S.draft[pkg];
  if (body.mine && !d) S.draft[pkg] = { stars: body.mine.stars, name: body.mine.name, text: body.mine.text };
  return body;
}

const stars = (n, cls = '') => `<span class="stars ${cls}" aria-label="${t('of5', n)}">${[1, 2, 3, 4, 5].map((i) => `<i class="${n >= i - 0.25 ? 'on' : n >= i - 0.75 ? 'half' : ''}">★</i>`).join('')}</span>`;
const avgText = (r) => (r?.count ? `★ ${num(r.avg)}` : '');

function ratingSection(a) {
  const r = S.reviews[a.pkg];
  if (!r) return `<div class="sec"><h2>${t('ratings')}</h2></div><div class="skeleton" style="height:90px"></div>`;
  const d = S.draft[a.pkg] ?? { stars: 0, name: localStorage.getItem('brochName') || '', text: '' };
  const max = Math.max(1, ...r.dist);
  const summary = r.count
    ? `<div class="card rating"><div class="big"><b>${num(r.avg)}</b>${stars(r.avg)}<span class="muted small">${r.count} ${r.count === 1 ? t('rating1') : t('ratings')}</span></div>
        <div class="bars">${[5, 4, 3, 2, 1].map((n) => `<div><span>${n}</span><i style="width:${(r.dist[n - 1] / max) * 100}%"></i></div>`).join('')}</div></div>`
    : `<p class="muted">${t('noRatings')}</p>`;
  const form = `<div class="card mine"><b>${r.mine ? t('yourRating') : t('howIsIt')}</b>
      <div class="pick" role="radiogroup">${[1, 2, 3, 4, 5].map((i) => `<button class="${i <= d.stars ? 'on' : ''}" data-act="star" data-n="${i}" aria-label="${t('nStars', i)}">★</button>`).join('')}</div>
      <div class="more-fields${d.stars ? '' : ' hide'}">
        <input class="field" data-draft="name" maxlength="40" placeholder="${t('yourName')}" value="${esc(d.name || '')}">
        <textarea class="field" data-draft="text" maxlength="1000" rows="3" placeholder="${t('yourText')}">${esc(d.text || '')}</textarea>
        <div class="row" style="gap:10px"><button class="btn primary" data-act="rate" data-pkg="${esc(a.pkg)}">${r.mine ? t('change') : t('send')}</button>
        ${r.mine ? `<button class="linkbtn" data-act="unrate" data-pkg="${esc(a.pkg)}">${t('remove')}</button>` : ''}</div>
      </div></div>`;
  const list = r.reviews.map((x) => `<div class="review"><div class="who"><b>${esc(x.name || t('someone'))}</b>${stars(x.stars, 'small')}<span class="muted small">${day(x.edited || x.date)}</span></div><p>${esc(x.text)}</p></div>`).join('');
  return `<div class="sec"><h2>${t('ratings')}</h2></div>${summary}${form}${list}`;
}

/** What the button for an app should say and do. */
function stateOf(a) {
  if (S.busy[a.pkg]) return 'busy';
  if (isIOS) return a.web ? 'web' : 'androidOnly';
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
    const label = b.phase === 'download' ? (b.percent >= 0 ? `${b.percent} %` : t('loading')) : b.phase === 'wait' ? t('waiting') : t('installing');
    return `<button class="${cls}busy" disabled><span class="bar" style="width:${b.phase === 'download' ? Math.max(4, b.percent) : 100}%"></span><span class="lbl">${label}</span></button>`;
  }
  if (st === 'download') return `<a class="${cls}${big ? 'primary' : ''}" href="${esc(a.apk)}" download data-stop>${I.down}<span>${big ? t('downloadSize', mb(a.size)) : t('get')}</span></a>`;
  if (st === 'web') return `<button class="${cls}primary" data-act="web" data-pkg="${esc(a.pkg)}">${big ? `${I.plus} ${t('webGetBig')}` : t('webGet')}</button>`;
  if (st === 'androidOnly') return `<button class="${cls}" disabled>${t('androidOnly')}</button>`;
  if (st === 'tooOld') return `<button class="${cls}" disabled>${t('cant')}</button>`;
  if (st === 'install') return `<button class="${cls}primary" data-act="install" data-pkg="${esc(a.pkg)}">${t('install')}</button>`;
  if (st === 'update') return `<button class="${cls}primary" data-act="install" data-pkg="${esc(a.pkg)}">${t('update')}</button>`;
  return `<button class="${cls}${big ? 'teal' : ''}" data-act="open" data-pkg="${esc(a.pkg)}">${t('open')}</button>`;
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
  else if (e.type === 'done') { delete S.busy[e.pkg]; readPhone(); if (a) toast(t('upToDate', tx(a, 'name'))); }
  else if (e.type === 'failed') { delete S.busy[e.pkg]; readPhone(); if (!e.aborted && e.message !== 'abgebrochen') toast(e.message || t('tryAgain')); }
  else if (e.type === 'resume') { load().then(() => { render(); autoUpdateNow(); }); return; }
  render();
};

// ---------- screens ----------
const routes = [
  [/^\/$/, home],
  [/^\/app\/([\w.]+)$/, appPage],
  [/^\/app\/([\w.]+)\/iphone$/, iphoneGuide],
  [/^\/(einstellungen|settings)$/, settings],
];

function go(path) { history.pushState({}, '', path); render(true); }

function render(scrollTop = false) {
  const p = location.pathname;
  for (const [re, fn] of routes) { const m = re.exec(p); if (m) { fn(...m.slice(1)); if (scrollTop) scrollTo(0, 0); return; } }
  history.replaceState({}, '', '/'); home();
}

function topbar() {
  return `<header class="topbar"><div class="brand"><img src="/icons/logo.svg" alt="">BrochStore</div>
    ${inApp ? `<button class="iconbtn" data-go="/einstellungen" aria-label="${t('settings')}">${I.gear}</button>` : ''}</header>`;
}

function home() {
  const c = S.catalog;
  let html = topbar();
  if (S.error && !c) { view.innerHTML = html + `<div class="card">${esc(t(S.error))}<div class="row" style="margin-top:12px"><button class="btn primary" data-act="reload">${I.refresh} ${t('retry')}</button></div></div>`; return; }
  if (!c) { view.innerHTML = html + '<div class="skeleton"></div>'.repeat(4); return; }

  if (!inApp) html += getTheApp(c);
  if (inApp && S.info && !S.info.canInstall) {
    html += `<div class="card warn"><h2>${I.shield} ${t('allowOnce')}</h2>
      <p class="muted">${t('allowText')}</p>
      <div class="row" style="margin-top:12px"><button class="btn primary block" data-act="allow">${t('allow')}</button></div></div>`;
  }
  if (inApp && S.info?.canInstall && N.openPlayProtect && !localStorage.getItem('ppDone')) {
    html += `<div class="card warn"><h2>${I.shield} ${t('setupOnce')}</h2>
      <p class="muted">${t('setupText')}</p>
      <div class="row" style="margin-top:12px;gap:10px"><button class="btn primary" data-act="pp">${t('openPP')}</button><button class="btn" data-act="ppdone">${t('done')}</button></div></div>`;
  }
  if (inApp) {
    const updates = c.apps.filter((a) => S.installed[a.pkg] && S.installed[a.pkg].code < a.versionCode);
    const storeUpd = c.store && S.info && S.info.versionCode < c.store.versionCode;
    if (updates.length || storeUpd) {
      html += `<div class="card"><h2>${t('updates')}</h2><p class="muted small">${S.info?.autoUpdate ? t('updatesAuto') : t('updatesTap')}</p>
        <div class="apps" style="margin-top:6px">${updates.map(row).join('')}${storeUpd ? row({ ...c.store, name: 'BrochStore', summary: t('storeItself'), en: undefined, icon: '/icons/logo.svg' }) : ''}</div></div>`;
    } else if (Object.keys(S.installed).length) {
      html += `<div class="card ok"><div class="tick">${I.check}</div><div><b>${t('allFine')}</b><div class="muted small">${t('allFineSub')}</div></div></div>`;
    }
  }
  html += `<div class="sec"><h2>${t('apps')}</h2><span class="muted small">${c.apps.length}</span></div>`;
  // on an iPhone the apps it can use come first
  const apps = isIOS ? [...c.apps.filter((a) => a.web), ...c.apps.filter((a) => !a.web)] : c.apps;
  html += c.apps.length ? `<div class="apps">${apps.map((a) => (a.shots?.length ? showcase(a) : row(a))).join('')}</div>` : `<div class="empty">${t('noApps')}</div>`;
  if (!inApp) html += `<footer class="foot">${langSwitch()}</footer>`;
  view.innerHTML = html;
}

function row(a) {
  const to = a.pkg === S.catalog?.store?.pkg ? '/einstellungen' : `/app/${a.pkg}`;
  return `<div class="app" data-go="${esc(to)}">${icon(a)}<div class="meta"><div class="name">${esc(tx(a, 'name'))}</div><div class="sum">${esc(tx(a, 'summary') || tx(a, 'category'))}</div></div>${button(a)}</div>`;
}

/** Play Protect asks to upload every new version of an app Google has not seen; this one switch stops it. */
const PLAY_PROTECT = () => t('pp');

/** Automatisch · Deutsch · English */
function langSwitch() {
  const p = langPref();
  return `<div class="seg" role="radiogroup" aria-label="${t('language')}">${[['auto', t('langAuto')], ['de', 'Deutsch'], ['en', 'English']]
    .map(([v, label]) => `<button class="${p === v ? 'on' : ''}" data-act="lang" data-v="${v}" role="radio" aria-checked="${p === v}">${label}</button>`).join('')}</div>`;
}

/** An app with pictures: name, button and a strip of screenshots. Pictures say more than a summary. */
function showcase(a) {
  return `<div class="showcase" data-go="/app/${esc(a.pkg)}">
    <div class="app">${icon(a)}<div class="meta"><div class="name">${esc(tx(a, 'name'))}</div><div class="sum">${esc(tx(a, 'category') || '')}${a.rating?.count ? ` <span class="rate">${avgText(a.rating)}</span>` : ''}</div></div>${button(a)}</div>
    <div class="strip">${a.shots.map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div></div>`;
}

function getTheApp(c) {
  if (isIOS) {
    return `<div class="card hero"><h2>${t('iphone')}</h2><p class="muted">${t('iphoneText')}</p>
      ${iosNotSafari ? `<p class="note">${t('safariFirst')}</p>` : ''}</div>`;
  }
  if (!isAndroid) {
    let qr = '';
    try { qr = window.qrSvg ? window.qrSvg(location.origin) : ''; } catch { qr = ''; }
    return `<div class="card hero qr-card"><div><h2>${t('forPhone')}</h2><p class="muted">${qr ? t('scanOr') : t('openOn')} <b>${esc(location.host)}</b> ${t('forPhoneText')}</p></div>${qr}</div>`;
  }
  return `<div class="card hero"><h2>${t('getApp')}</h2>
    <p class="muted">${t('getAppText')}</p>
    <ol class="steps">
      <li><span>${t('step0', PLAY_PROTECT())}</span></li>
      <li><span>${t('step1')}</span></li>
      <li><span>${t('step2')}</span></li>
      <li><span>${t('step3')}</span></li>
    </ol>
    ${c.store ? `<a class="btn primary big block" href="/brochstore.apk" download>${I.down} ${t('downloadApp', mb(c.store.size))}</a>` : `<p class="muted small">${t('notPublished')}</p>`}</div>`;
}

async function appPage(pkg) {
  const brief = S.catalog?.apps.find((a) => a.pkg === pkg);
  const backbar = `<div class="back"><button class="iconbtn" data-act="back" aria-label="${t('back')}">${I.back}</button></div>`;
  if (!brief && S.catalog) { view.innerHTML = backbar + `<div class="empty">${t('gone')}</div>`; return; }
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
    <div class="head">${icon(a, true)}<div><h1>${esc(tx(a, 'name'))}</h1><div class="sub">${esc(tx(a, 'category') || 'App')}${a.rating?.count ? ` <span class="rate">${avgText(a.rating)} (${a.rating.count})</span>` : ''}</div>
      ${have ? `<div class="muted small">${esc(t('installed', have.name))}</div>` : ''}</div></div>
    ${button(a, true)}
    ${isIOS && !a.web ? `<p class="muted small" style="text-align:center;margin-top:8px">${t('androidOnlyText')}</p>` : ''}
    ${!inApp && isAndroid && S.catalog.store ? `<p class="muted small" style="text-align:center;margin-top:8px">${t('tipApp')}</p>` : ''}
    ${a.screenshots?.length ? `<div class="shots">${a.screenshots.map((s, i) => `<img src="${esc(s)}" alt="${t('picture', i + 1)}" data-shot="${i}" loading="lazy">`).join('')}</div>` : ''}
    ${tx(a, 'summary') ? `<p class="lead">${esc(tx(a, 'summary'))}</p>` : ''}
    ${latest ? `<div class="card new"><b>${esc(t('newIn', a.versionName))}</b> <span class="when">· ${day(latest.date)}</span><div class="text">${md(notes(latest.notes)) || `<p class="muted">${t('smallFixes')}</p>`}</div></div>` : ''}
    ${ratingSection(a)}
    ${tx(a, 'description') ? `<details class="more"><summary>${t('moreAbout')}</summary><div class="text">${md(tx(a, 'description'))}</div></details>` : ''}
    <details class="more"><summary>${t('infos')}</summary><dl class="info">
      <dt>${t('version')}</dt><dd>${esc(a.versionName)}</dd>
      ${isIOS ? '' : `<dt>${t('size')}</dt><dd>${mb(a.size)}</dd>`}
      <dt>${t('updated')}</dt><dd>${day(a.updatedAt)}</dd>
      ${isIOS && a.web ? `<dt>${t('runsOn')}</dt><dd>${t('runsOnWeb')}</dd>` : `<dt>${t('needs')}</dt><dd>${t('orNewer', androidName(a.minSdk))}</dd>`}
    </dl></details>
    ${inApp && have ? `<div style="text-align:center"><button class="linkbtn" data-act="uninstall" data-pkg="${esc(pkg)}">${t('uninstall')}</button></div>` : ''}`;
}

/** The app's web version shows its own "Add to Home Screen" hint at once when it sees where the visitor comes from. */
function fromStore(url) {
  try { const u = new URL(url); u.searchParams.set('from', 'brochstore'); return u.href; } catch { return url; }
}

/** iPhone: how to put the web version of an app on the Home Screen, with the same symbols Safari shows. */
function iphoneGuide(pkg) {
  const a = S.catalog?.apps.find((x) => x.pkg === pkg);
  const backbar = `<div class="back"><button class="iconbtn" data-act="back" aria-label="${t('back')}">${I.back}</button></div>`;
  if (!S.catalog) { view.innerHTML = backbar + '<div class="skeleton" style="height:120px"></div>'; return; }
  if (!a?.web) { history.replaceState({}, '', `/app/${pkg}`); render(); return; }
  const name = esc(tx(a, 'name'));
  const sym = (svg) => `<span class="ios-sym">${svg}</span>`;
  view.innerHTML = backbar + `
    <div class="head">${icon(a, true)}<div><h1>${t('howTitle', name)}</h1><div class="muted small">${t('howIntro')}</div></div></div>
    ${iosNotSafari ? `<div class="card warn"><p class="note" style="margin:0">${t('safariFirst')}</p></div>` : ''}
    <div class="card"><ol class="steps big">
      <li><span>${t('how1', name)}</span></li>
      <li><span>${t('how2', sym(I.share), sym(I.dots))}</span></li>
      <li><span>${t('how3', sym(I.plus))}</span></li>
      <li><span>${t('how4')}</span></li>
    </ol></div>
    <a class="btn primary big block" href="${esc(fromStore(a.web))}">${t('openWeb', name)}</a>
    <p class="muted small" style="text-align:center;margin-top:10px">${t('webAlways')}</p>`;
}

function settings() {
  if (!inApp) { history.replaceState({}, '', '/'); return home(); }
  const i = S.info ?? {};
  view.innerHTML = `<div class="back"><button class="iconbtn" data-act="back" aria-label="${t('back')}">${I.back}</button><h1>${t('settings')}</h1></div>
    <div class="card"><label class="switch-row"><div><b>${t('autoTitle')}</b><div class="muted small">${t('autoText')}</div></div>
      <input type="checkbox" class="switch" data-act="auto" ${i.autoUpdate ? 'checked' : ''}></label></div>
    <div class="card"><h2>${t('language')}</h2><div style="margin-top:10px">${langSwitch()}</div></div>
    <div class="card"><h2>${I.shield} ${t('noGoogle')}</h2><p class="muted small" style="margin-top:6px">${t('noGoogleText', PLAY_PROTECT())}</p>${N?.openPlayProtect ? `<button class="btn block" data-act="pp" style="margin-top:12px">${t('openPP')}</button>` : ''}</div>
    <div class="card"><button class="btn block" data-act="check">${I.refresh} ${t('checkNow')}</button></div>
    <div class="card"><dl class="info" style="margin:0">
      <dt>BrochStore</dt><dd>${esc(i.versionName ?? '')}</dd>
      <dt>${t('yourPhone')}</dt><dd>${androidName(i.sdk)}</dd>
      <dt>${t('mayInstall')}</dt><dd>${i.canInstall ? t('yes') : `<button class="linkbtn" data-act="allow" style="padding:0">${t('noAllow')}</button>`}</dd>
      <dt>${t('quiet')}</dt><dd>${i.sdk >= 31 ? t('yes') : t('quietNo')}</dd>
    </dl></div>`;
}

function viewer(list, start) {
  const v = document.createElement('div');
  v.className = 'viewer';
  v.innerHTML = list.map((s) => `<img src="${esc(s)}" alt="">`).join('') + `<button class="iconbtn" aria-label="${t('close')}">${I.close}</button>`;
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
  const el = e.target.closest('[data-act],[data-go],[data-shot],[data-stop]');
  if (!el) return;
  if (el.dataset.stop !== undefined) { e.stopPropagation(); return; }    // download link inside a row
  if (el.dataset.shot !== undefined) return viewer(S.details[location.pathname.split('/')[2]].screenshots, +el.dataset.shot);
  const act = el.dataset.act;
  if (!act) return go(el.dataset.go);
  e.stopPropagation();
  if (act === 'install') install(el.dataset.pkg);
  else if (act === 'web') go(`/app/${el.dataset.pkg}/iphone`);
  else if (act === 'open') N.open(el.dataset.pkg);
  else if (act === 'uninstall') N.uninstall(el.dataset.pkg);
  else if (act === 'pp') {
    const r = N.openPlayProtect();
    if (r === 'store') toast(t('ppStore'));
    else if (r === 'none') toast(t('ppNone'));
  }
  else if (act === 'star') {
    const pkg = location.pathname.split('/')[2], n = +el.dataset.n;
    S.draft[pkg] = { ...(S.draft[pkg] ?? { name: localStorage.getItem('brochName') || '', text: '' }), stars: n };
    view.querySelectorAll('.pick button').forEach((b) => b.classList.toggle('on', +b.dataset.n <= n));
    view.querySelector('.more-fields')?.classList.remove('hide');
  }
  else if (act === 'rate') {
    const pkg = el.dataset.pkg, d = S.draft[pkg];
    if (!d?.stars) { toast(t('starsFirst')); return; }
    if (d.name) localStorage.setItem('brochName', d.name);
    el.disabled = true;
    reviews(pkg, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(() => { toast(t('thanks')); render(); })
      .catch((err) => { toast(err.message); el.disabled = false; });
  }
  else if (act === 'unrate') {
    const pkg = el.dataset.pkg;
    reviews(pkg, { method: 'DELETE' }).then(() => { delete S.draft[pkg]; toast(t('removed')); render(); }).catch((err) => toast(err.message));
  }
  else if (act === 'lang') setLang(el.dataset.v);
  else if (act === 'ppdone') { localStorage.setItem('ppDone', '1'); render(); }
  else if (act === 'allow') allowInstalls();
  else if (act === 'back') history.length > 1 ? history.back() : go('/');
  else if (act === 'reload') load().then(render);
  else if (act === 'check') { N.checkUpdates(); toast(t('checking')); load().then(() => { render(); autoUpdateNow(); }); }
});
view.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'auto') { N.setAutoUpdate(e.target.checked); readPhone(); toast(e.target.checked ? t('autoOn') : t('autoOff')); }
});
window.addEventListener('popstate', () => render());

if (N?.setLanguage) N.setLanguage(langPref() === 'auto' ? '' : langPref());
render();
load().then(() => { render(); autoUpdateNow(); });
setInterval(() => { if (!document.hidden) load().then(render); }, 5 * 60_000);
