// Builds every icon from branding/logo.svg: Android launcher icons (adaptive + legacy), web icons.
// Run: node branding/build-icons.cjs   (needs Playwright, which is preinstalled in the dev container)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const logo = fs.readFileSync(path.join(__dirname, 'logo.svg'), 'utf8');
const BG = '#12161d';
const inner = logo.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect width="512" height="512" rx="112" fill="[^"]+"\/>/, '');
// Adaptive icon foreground: the visible part is the middle 72 of 108 dp, so the picture is scaled to 2/3.
const foreground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 256) scale(0.6667) translate(-256 -256)">${inner}</g></svg>`;
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/>${inner}</svg>`;
const round = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="256" fill="${BG}"/>${inner}</svg>`;
const res = path.join(root, 'android/app/src/main/res');
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  async function png(svg, size, file) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>html,body{margin:0;background:transparent}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}">`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  for (const [d, k] of Object.entries(dens)) {
    await png(foreground, Math.round(108 * k), `${res}/mipmap-${d}/ic_launcher_foreground.png`);
    await png(logo, Math.round(48 * k), `${res}/mipmap-${d}/ic_launcher.png`);
    await png(round, Math.round(48 * k), `${res}/mipmap-${d}/ic_launcher_round.png`);
    await png(foreground.replace(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#ffffff"').replace(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="#ffffff"'), Math.round(24 * k), `${res}/drawable-${d}/ic_notify.png`);
  }
  const web = path.join(root, 'server/web/icons');
  await png(square, 192, `${web}/icon-192.png`);
  await png(square, 512, `${web}/icon-512.png`);
  await png(logo, 180, `${web}/apple-touch-icon.png`);
  fs.writeFileSync(`${web}/logo.svg`, logo);
  await b.close();
})();
