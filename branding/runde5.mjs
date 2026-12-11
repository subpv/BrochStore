import fs from 'node:fs';
const out = new URL('./logo-options/', import.meta.url).pathname;
const bird = fs.readFileSync(new URL('./bird.svg', import.meta.url),'utf8').replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
// original pigeon, unchanged. beak tip in own units ≈ (92,35)
const B = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})">${bird}</g>`;
const Bc = (cx,cy,s) => B(cx-45.5*s, cy-57.5*s, s);
const BG='#12161d', OR='#F76707', OR2='#E2600A', OR3='#F97316', GOLD='#F2A541', CREAM='#F4F1EA';
const tile = (body, bg=BG, z=1.17) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/><g transform="translate(256 256) scale(${z}) translate(-244 -236)">${body}</g></svg>\n`;
const play = (cx,cy,r,c='#fff') => `<polygon points="${cx-r*0.55},${cy-r*0.75} ${cx-r*0.55},${cy+r*0.75} ${cx+r*0.8},${cy}" fill="${c}" stroke="${c}" stroke-width="${r*0.25}" stroke-linejoin="round"/>`;
const arrow = (cx,cy,s,c='#fff') => `<path d="M${cx} ${cy-30*s}v${52*s}M${cx-22*s} ${cy+2*s}l${22*s} ${22*s} ${22*s}-${22*s}" fill="none" stroke="${c}" stroke-width="${12*s}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bagBody = (x,y,w,h) => { const r=x+w,b=y+h,m=x+w/2; return `<g stroke-linejoin="round" stroke-width="5">
<polygon points="${x},${y} ${m},${y} ${x+w*0.07},${b}" fill="${OR}" stroke="${OR}"/><polygon points="${m},${y} ${r},${y} ${r-w*0.07},${b}" fill="${OR3}" stroke="${OR3}"/>
<polygon points="${m},${y} ${r-w*0.07},${b} ${x+w*0.07},${b}" fill="${OR2}" stroke="${OR2}"/></g>`; };
const appTile = (w,c=OR) => `<rect x="${-w/2}" y="${-w/2}" width="${w}" height="${w}" rx="${w*0.26}" fill="${c}"/><rect x="${-w/2}" y="${-w/2}" width="${w}" height="${w*0.5}" rx="${w*0.26}" fill="${OR3}"/><rect x="${-w/2}" y="${-w*0.1}" width="${w}" height="${w*0.2}" fill="${OR3}"/>`;
const f = {};
const s=2.45, tx=88, ty=100, bx=tx+92*s, by=ty+35*s;   // beak tip ≈ (313,186)

// AC: carries a shopping bag in its beak (the handle hangs over the beak)
f['ac-tuete-im-schnabel.svg'] = tile(
  `<path d="M${bx-22} ${by+48} Q${bx-14} ${by-14} ${bx+2} ${by-6} Q${bx+30} ${by} ${bx+46} ${by+48}" fill="none" stroke="${OR2}" stroke-width="10" stroke-linecap="round"/>` +
  B(tx,ty,s) + bagBody(bx-42,by+44,108,112) + play(bx+12,by+102,26));
// AD: an app icon in its beak
f['ad-app-im-schnabel.svg'] = tile(B(tx,ty,s) + `<g transform="translate(${bx+30} ${by+50}) rotate(12)">${appTile(96)}${arrow(0,-4,0.95)}</g>`);
// AE: same with a play sign, on white
f['ae-app-hell.svg'] = tile(B(tx,ty,s) + `<g transform="translate(${bx+30} ${by+50}) rotate(12)">${appTile(96)}${play(4,0,28)}</g>`, '#ffffff');
// AF: perched on a big app icon with a play sign
f['af-auf-app.svg'] = tile(`<g transform="translate(256 330)">${appTile(190)}${play(8,6,50)}</g>` + Bc(250,170,2.2), BG, 1.08);
// AG: parcel with a play sign hanging on a string from the beak
{ const px=bx+10, py=by+70, q=96;
  f['ag-paket.svg'] = tile(B(tx-10,ty,s) + `<path d="M${bx-24} ${by} L${px+q/2-24} ${py}" stroke="#cfd5df" stroke-width="4" stroke-linecap="round"/>` +
  `<g stroke-linejoin="round" stroke-width="4" transform="translate(-24 0)"><polygon points="${px},${py+q*0.22} ${px+q/2},${py} ${px+q},${py+q*0.22} ${px+q/2},${py+q*0.44}" fill="${GOLD}" stroke="${GOLD}"/>
<polygon points="${px},${py+q*0.22} ${px+q/2},${py+q*0.44} ${px+q/2},${py+q*1.06} ${px},${py+q*0.84}" fill="${OR}" stroke="${OR}"/>
<polygon points="${px+q/2},${py+q*0.44} ${px+q},${py+q*0.22} ${px+q},${py+q*0.84} ${px+q/2},${py+q*1.06}" fill="${OR2}" stroke="${OR2}"/>
<polygon points="${px+q*0.14},${py+q*0.5} ${px+q*0.14},${py+q*0.86} ${px+q*0.4},${py+q*0.74}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></g>`); }
for (const [n,v] of Object.entries(f)) fs.writeFileSync(out+n, v);
