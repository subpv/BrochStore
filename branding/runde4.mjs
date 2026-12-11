import fs from 'node:fs';
const out = new URL('./logo-options/runde4/', import.meta.url).pathname;
const bird = fs.readFileSync(new URL('./bird.svg', import.meta.url),'utf8').replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
// original pigeon, unchanged. Its box in own units: x -2..93, y 20..95, centre (45.5, 57.5)
const B = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})">${bird}</g>`;
const Bc = (cx,cy,s) => B(cx-45.5*s, cy-57.5*s, s);           // place by centre
const BG='#12161d', OR='#F76707', OR2='#E2600A', OR3='#F97316', CREAM='#F4F1EA', CREAM2='#E6E0D3';
// everything important stays inside the circle r≈215 around the centre (Android crops icons)
const tile = (body, bg=BG) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/>${body}</svg>\n`;
const env = (x,y,w,h,flap=true) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h*0.1}" fill="${OR}"/>` +
  (flap ? `<path d="M${x+w*0.05} ${y+h*0.1} L${x+w/2} ${y+h*0.56} L${x+w*0.95} ${y+h*0.1}" fill="none" stroke="${CREAM}" stroke-width="${h*0.075}" stroke-linecap="round" stroke-linejoin="round"/>` : '');
const f = {};

// W: postage stamp (Briefmarke) with the pigeon on it
{ const w=286,h=318,x=256-w/2,y=256-h/2,r=13; let holes='';
  for (let i=0;i<=10;i++){ const px=x+i*w/10; holes+=`<circle cx="${px}" cy="${y}" r="${r}"/><circle cx="${px}" cy="${y+h}" r="${r}"/>`; }
  for (let i=1;i<11;i++){ const py=y+i*h/11; holes+=`<circle cx="${x}" cy="${py}" r="${r}"/><circle cx="${x+w}" cy="${py}" r="${r}"/>`; }
  f['w-briefmarke.svg'] = tile(`<g transform="rotate(-6 256 256)"><mask id="m"><rect width="512" height="512" fill="#fff"/><g fill="#000">${holes}</g></mask>
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${OR}" mask="url(#m)"/><rect x="${x+26}" y="${y+26}" width="${w-52}" height="${h-52}" rx="10" fill="${CREAM}"/>
${Bc(256,262,2.3)}</g>`); }

// X: the pigeon stands on a big letter
f['x-auf-brief.svg'] = tile(env(126,268,260,160) + Bc(250,180,2.3));

// Y: the pigeon really holds the letter: the letter hangs from the beak, the beak lies over it
{ const s=2.45, tx=70, ty=256-57.5*s-10, bx=tx+92*s, by=ty+35*s;   // beak tip
  f['y-im-schnabel.svg'] = tile(`<g transform="translate(${bx-14} ${by-10}) rotate(24)">${env(0,0,112,78)}</g>` + B(tx,ty,s)); }

// Z: postmark: cream disc, orange ring, wavy cancel lines behind the pigeon
{ const waves=[0,1,2,3].map(i=>`<path d="M318 ${236+i*30} q18 -12 36 0 t36 0 t36 0" fill="none" stroke="${OR}" stroke-width="10" stroke-linecap="round" opacity=".9"/>`).join('');
  f['z-poststempel.svg'] = tile(`<circle cx="256" cy="256" r="196" fill="${CREAM}"/><circle cx="256" cy="256" r="196" fill="none" stroke="${OR}" stroke-width="22"/><circle cx="256" cy="256" r="166" fill="none" stroke="${OR}" stroke-width="5" stroke-dasharray="14 12"/>${waves}` + Bc(236,262,2.45)); }

// AA: window envelope (Fensterumschlag): the pigeon looks out of the window
f['aa-fenster.svg'] = tile(`<rect x="76" y="136" width="360" height="240" rx="26" fill="${OR}"/><path d="M96 150 L256 250 L416 150" fill="none" stroke="${OR3}" stroke-width="10" stroke-linejoin="round"/><rect x="100" y="166" width="256" height="186" rx="16" fill="${CREAM}"/><rect x="372" y="170" width="42" height="50" rx="6" fill="${CREAM2}"/>` + Bc(228,262,2.2));

// AB: like Y but on white (Play-store-like bright)
f['ab-im-schnabel-hell.svg'] = f['y-im-schnabel.svg'].replace(`fill="${BG}"`,'fill="#ffffff"');
for (const [n,v] of Object.entries(f)) fs.writeFileSync(out+n, v);
