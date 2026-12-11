import fs from 'node:fs';
const out = new URL('./logo-options/runde2/', import.meta.url).pathname;
const bird = fs.readFileSync(new URL('./bird.svg', import.meta.url),'utf8').replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
const noBeak = bird.replace(/<polygon points="82,31 92,35 82.5,37"[^>]*\/>/,'').replace(/<polygon points="80.5,29.5[^>]*\/>/,'');
const B = (x,y,s,b=bird) => `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
const BG='#12161d', OR='#F76707', OR2='#E2600A', OR3='#F97316', TEAL='#4caf98', PUR='#8065ab', PINK='#E9879A', GOLD='#F2A541', G1='#8c95a5', G2='#6c768b', G3='#4b5363', G4='#abb2be';
const tile = (body, bg=BG, id='t') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="${id}"><rect width="512" height="512" rx="112"/></clipPath></defs><g clip-path="url(#${id})"><rect width="512" height="512" fill="${bg}"/>${body}</g></svg>\n`;
const poly = (pts,c) => `<polygon points="${pts}" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>`;
const f = {};

// L: the beak IS the play button: big head on the left, an orange low-poly play triangle as beak
f['l-schnabel.svg'] = tile(B(-500,-40,9.2,noBeak) +
  poly('262,168 262,256 452,262',OR3) + poly('262,256 262,350 452,262',OR2) + poly('262,168 300,212 262,256',OR) );

// M: homing pigeon in flight (Brieftaube) – new low-poly drawing, carrying a parcel
const flying = [
  ['70,300 170,270 150,330',G3],            // tail
  ['150,330 170,270 250,300',G2],['150,330 250,300 270,350',G1], // body
  ['250,300 330,270 270,350',G4],['270,350 330,270 360,320',G2],
  ['330,270 380,235 360,320',TEAL],['380,235 395,300 360,320',PUR], // neck shimmer
  ['380,235 420,215 430,250',G1],['380,235 430,250 395,300',G2],   // head
  ['420,215 470,238 430,250',OR],                                    // beak
  ['170,270 250,300 210,90',G4],['250,300 300,280 210,90',G1],['210,90 300,280 270,120',G2], // front wing up
  ['250,300 330,270 330,150',G3],['330,270 380,235 330,150',G2],     // back wing
];
f['m-brieftaube.svg'] = tile(flying.map(([p,c])=>poly(p,c)).join('') +
  `<circle cx="408" cy="232" r="7" fill="${GOLD}"/><circle cx="409" cy="232" r="3.6" fill="#111"/>` +
  `<path d="M275 350 L270 395 M300 340 L312 392" stroke="${PINK}" stroke-width="7" stroke-linecap="round"/>` +
  poly('240,392 290,372 340,392 290,412',GOLD) + poly('240,392 290,412 290,462 240,442',OR) + poly('290,412 340,392 340,442 290,462',OR2));

// N: the letter B as a bird: low-poly B, gold eye in the upper bowl, orange beak
const Bpath = 'M150 96 H286 A84 84 0 0 1 340 246 A92 92 0 0 1 296 416 H150 Z M212 150 V226 H276 A38 38 0 0 0 276 150 Z M212 278 V362 H290 A42 42 0 0 0 290 278 Z';
const facets = [['0,0 330,0 200,240',G2],['330,0 512,0 512,200 200,240',G1],['0,0 200,240 0,300',G3],['200,240 512,200 512,330',TEAL],['200,240 512,330 400,512',PUR],['0,300 200,240 400,512 0,512',G2],['200,240 300,330 160,512',G4]];
f['n-monogramm.svg'] = tile(`<defs><clipPath id="b"><path d="${Bpath}" fill-rule="evenodd" clip-rule="evenodd"/></clipPath></defs><g clip-path="url(#b)">${facets.map(([p,c])=>poly(p,c)).join('')}</g>` +
  poly('336,150 410,182 340,206',OR) + `<circle cx="300" cy="166" r="13" fill="${GOLD}"/><circle cx="302" cy="166" r="6.5" fill="#111"/>`, BG, 'n');

// O: the core feature: two circling update arrows around the bird
const arc = (a0,a1,c) => { const r=200,cx=256,cy=256,p=a=>[cx+r*Math.cos(a*Math.PI/180), cy+r*Math.sin(a*Math.PI/180)];
  const [x0,y0]=p(a0),[x1,y1]=p(a1),[hx,hy]=p(a1+6);
  const t=a1*Math.PI/180, nx=Math.cos(t), ny=Math.sin(t);
  return `<path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" fill="none" stroke="${c}" stroke-width="28" stroke-linecap="round"/>` +
    `<polygon points="${x1+nx*34},${y1+ny*34} ${x1-nx*34},${y1-ny*34} ${hx+(-ny)*40},${hy+nx*40}" fill="${c}" stroke="${c}" stroke-width="8" stroke-linejoin="round"/>`; };
f['o-update.svg'] = tile(arc(200,330,OR) + arc(20,150,TEAL) + B(118,58,2.85));

// P: flat & friendly: big simple shapes, white tile, like Play-store icons
f['p-flach.svg'] = tile(`<ellipse cx="236" cy="318" rx="150" ry="104" fill="${G2}"/><path d="M110 300 Q60 330 40 290 Q90 280 120 270Z" fill="${G3}"/>
<path d="M170 270 Q236 170 330 250 Q250 300 170 270Z" fill="${G1}"/>
<circle cx="350" cy="210" r="70" fill="${G2}"/><path d="M300 250 Q350 300 400 240 L405 280 Q350 330 300 290Z" fill="${TEAL}"/><path d="M300 290 Q350 330 405 280 L395 310 Q345 350 300 320Z" fill="${PUR}"/>
<polygon points="410,190 478,214 410,232" fill="${OR}" stroke="${OR}" stroke-width="10" stroke-linejoin="round"/>
<circle cx="370" cy="196" r="17" fill="${GOLD}"/><circle cx="373" cy="196" r="9" fill="#111"/>
<path d="M200 412 v40 M250 416 v40" stroke="${PINK}" stroke-width="14" stroke-linecap="round"/>`, '#ffffff', 'p');
for (const [n,v] of Object.entries(f)) fs.writeFileSync(out+n, v);
