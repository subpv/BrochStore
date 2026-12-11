import fs from 'node:fs';
const out = new URL('./logo-options/runde1/', import.meta.url).pathname;
const src = fs.readFileSync(new URL('./bird.svg', import.meta.url),'utf8');
const bird = src.replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
// bird in its own coordinates: viewBox -3 8.5 98 98
const B = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})">${bird}</g>`;
const BG = '#12161d', OR='#F76707', OR2='#E2600A', OR3='#F97316', TEAL='#4caf98', PUR='#8065ab', PINK='#E9879A', GOLD='#F2A541';
const wrap = (body, bg=BG) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/>${body}</svg>\n`;
const arrow = (cx,cy,s,c='#fff') => `<path d="M${cx} ${cy-30*s}v${52*s}M${cx-22*s} ${cy+2*s}l${22*s} ${22*s} ${22*s}-${22*s}" fill="none" stroke="${c}" stroke-width="${12*s}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bag = (x,y,w,h,inside) => {
  // low-poly shopping bag: body made of facets + handle
  const r=x+w, b=y+h, m=x+w/2;
  return `<g stroke-linejoin="round" stroke-width="6">
<polygon points="${x},${y} ${m},${y} ${x+w*0.06},${b}" fill="${OR}" stroke="${OR}"/>
<polygon points="${m},${y} ${r},${y} ${r-w*0.06},${b}" fill="${OR3}" stroke="${OR3}"/>
<polygon points="${m},${y} ${r-w*0.06},${b} ${x+w*0.06},${b}" fill="${OR2}" stroke="${OR2}"/>
</g>${inside}`;
};
const handle=(x,y,w,h)=>{const m=x+w/2;return `<path d="M${m-w*0.26} ${y+4}v-${h*0.62}a${w*0.26} ${w*0.26} 0 0 1 ${w*0.52} 0v${h*0.62}" fill="none" stroke="${OR2}" stroke-width="${w*0.055}" stroke-linecap="round"/>`};
const files = {};
// A: bird perched on a shopping bag
const tuete = handle(110,285,292,175) + B(128,92,2.75) + bag(110,285,292,175, arrow(256,378,1.5));
files['a-tuete.svg'] = wrap(tuete);
// B: low-poly play triangle in the bird's colours, bird on top
const T = [[130,190],[130,450],[400,320]], c=[200,320];
const tri = (p,q,col)=>`<polygon points="${p} ${q} ${c}" fill="${col}" stroke="${col}" stroke-width="14" stroke-linejoin="round"/>`;
files['b-play.svg'] = wrap(`<g>${tri(T[0],T[1],PUR)}${tri(T[0],T[2],TEAL)}${tri(T[1],T[2],OR)}<polygon points="${c} 300,320 ${T[2]}" fill="${OR3}"/><polygon points="${c} 300,320 ${T[0]}" fill="#3b8876"/></g>` + B(70,44,2.05));
// C: big bird + download badge
files['c-badge.svg'] = wrap(B(28,10,4.0) + `<circle cx="392" cy="392" r="86" fill="${BG}"/><circle cx="392" cy="392" r="70" fill="${OR}"/>` + arrow(392,386,1.35));
// D: stork-style bird delivering a parcel from its beak
const bx=318,by=318,s=118;
const box = `<g stroke-linejoin="round" stroke-width="4">
<polygon points="${bx},${by+s*0.22} ${bx+s/2},${by} ${bx+s},${by+s*0.22} ${bx+s/2},${by+s*0.44}" fill="${GOLD}" stroke="${GOLD}"/>
<polygon points="${bx},${by+s*0.22} ${bx+s/2},${by+s*0.44} ${bx+s/2},${by+s*1.1} ${bx},${by+s*0.88}" fill="${OR}" stroke="${OR}"/>
<polygon points="${bx+s/2},${by+s*0.44} ${bx+s},${by+s*0.22} ${bx+s},${by+s*0.88} ${bx+s/2},${by+s*1.1}" fill="${OR2}" stroke="${OR2}"/></g>
<path d="M${bx+s*0.25} ${by+s*0.33} L${bx+s*0.75} ${by+s*0.11}" stroke="#fff" stroke-width="7" stroke-opacity=".85"/>
${arrow(bx+s*0.25,by+s*0.68,0.7)}`;
files['d-paket.svg'] = wrap(B(20,40,3.15) + `<path d="M${20+86*3.15} ${40+36*3.15} L${bx+s/2} ${by}" stroke="#cfd5df" stroke-width="5" stroke-linecap="round"/>` + box);
// E: light Play-like tile: bird on bag on white
files['e-hell.svg'] = wrap(tuete, '#ffffff');
for (const [n,v] of Object.entries(files)) fs.writeFileSync(out+n, v);
console.log(Object.keys(files));
const more = {};
// F: close-up of the head, cropped by the tile, with a small arrow badge
more['f-kopf.svg'] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs><g clip-path="url(#r)"><rect width="512" height="512" fill="${BG}"/>${B(-430,-110,8.2)}</g><circle cx="120" cy="392" r="74" fill="${BG}"/><circle cx="120" cy="392" r="60" fill="${OR}"/>${arrow(120,388,1.15)}</svg>\n`;
// G: 2x2 app grid in the bird's colours, bird perched on top
const tile=(x,y,c)=>`<rect x="${x}" y="${y}" width="118" height="118" rx="30" fill="${c}"/>`;
more['g-raster.svg'] = wrap(tile(128,248,TEAL)+tile(266,248,PUR)+tile(128,386-10,PINK)+tile(266,376,OR)+arrow(325,435,1.0)+B(120,12,2.45));
// H: bird riding a big low-poly download arrow
more['h-pfeil.svg'] = wrap(`<g stroke-linejoin="round" stroke-width="8"><polygon points="196,230 316,230 316,330 196,330" fill="${OR}" stroke="${OR}"/><polygon points="130,320 382,320 256,452" fill="${OR2}" stroke="${OR2}"/><polygon points="256,320 382,320 256,452" fill="${OR3}" stroke="${OR3}"/><polygon points="256,230 316,230 316,320 256,320" fill="${OR3}" stroke="${OR3}"/></g>` + B(112,10,2.45));
// I: bag with the bird as a white silhouette printed on it (flat, works tiny)
const silo = bird.replace(/fill="#[0-9A-Fa-f]{3,6}"/g,'fill="#fff"').replace(/stroke="#[0-9A-Fa-f]{3,6}"/g,'stroke="#fff"').replace(/<circle[^>]*r="1.15"[^>]*\/>/,`<circle cx="75.7" cy="30" r="1.6" fill="${OR2}"/>`);
more['i-silhouette.svg'] = wrap(handle(96,200,320,250).replace(/v-[\d.]+a/,'v-40a').replace(/v[\d.]+"/,'v40"') + bag(96,200,320,250,'') + `<g transform="translate(150 238) scale(2.2)">${silo}</g>`);
// J: round badge: bird in a ring of the bird's colours (like a seal / stamp)
more['j-ring.svg'] = wrap(`<circle cx="256" cy="256" r="196" fill="none" stroke="${TEAL}" stroke-width="30" stroke-dasharray="300 1300" transform="rotate(-90 256 256)"/><circle cx="256" cy="256" r="196" fill="none" stroke="${PUR}" stroke-width="30" stroke-dasharray="0 310 300 1300" transform="rotate(-90 256 256)"/><circle cx="256" cy="256" r="196" fill="none" stroke="${OR}" stroke-width="30" stroke-dasharray="0 620 300 1300" transform="rotate(-90 256 256)"/><circle cx="256" cy="256" r="196" fill="none" stroke="${PINK}" stroke-width="30" stroke-dasharray="0 930 300 1300" transform="rotate(-90 256 256)"/>` + B(128,54,2.75));
// K: orange tile (Play-like bright), bird on a white play triangle
more['k-orange.svg'] = wrap(`<path d="M170 210 L170 420 L360 315 Z" fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round"/>` + B(78,40,2.2), OR);
for (const [n,v] of Object.entries(more)) fs.writeFileSync(out+n, v);
