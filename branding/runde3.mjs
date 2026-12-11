import fs from 'node:fs';
const out = new URL('./logo-options/runde3/', import.meta.url).pathname;
const bird = fs.readFileSync(new URL('./bird.svg', import.meta.url),'utf8').replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
// the original pigeon, unchanged; only moved and scaled
const B = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})">${bird}</g>`;
const BG='#12161d', OR='#F76707', OR2='#E2600A', OR3='#F97316', GOLD='#F2A541', CREAM='#F4F1EA';
const tile = (body, bg=BG) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/>${body}</svg>\n`;
const arrow = (cx,cy,s,c='#fff') => `<path d="M${cx} ${cy-30*s}v${52*s}M${cx-22*s} ${cy+2*s}l${22*s} ${22*s} ${22*s}-${22*s}" fill="none" stroke="${c}" stroke-width="${12*s}" stroke-linecap="round" stroke-linejoin="round"/>`;
const envelope = (w,h,c=OR) => `<rect x="0" y="0" width="${w}" height="${h}" rx="${h*0.12}" fill="${c}"/>
<polygon points="0,${h*0.1} ${w/2},${h*0.58} ${w},${h*0.1} ${w},0 0,0" fill="${OR3}"/>
<path d="M${w*0.06} ${h*0.12} L${w/2} ${h*0.55} L${w*0.94} ${h*0.12}" fill="none" stroke="${CREAM}" stroke-width="${h*0.07}" stroke-linejoin="round" stroke-linecap="round"/>`;
const speed = (x,y,c='#5b6476') => [0,1,2].map(i=>`<path d="M${x-i*8} ${y+i*34} h-${70-i*18}" stroke="${c}" stroke-width="12" stroke-linecap="round"/>`).join('');
const f = {};
const s=3.55, tx=6, ty=62;   // beak tip ≈ (92,35) → (333,130); feet ≈ y 80–95 → 290–343
// Q: letter in the beak – the envelope hangs from the beak tip
f['q-brief.svg'] = tile(B(tx,ty,s) + `<g transform="translate(318 188) rotate(14)">${envelope(150,104)}</g>`);
// R: classic message capsule on the leg + speed lines (just landed)
f['r-kapsel.svg'] = tile(speed(150,170) + B(tx+40,ty,s) + `<g transform="translate(232 352) rotate(28) scale(.62)"><rect x="0" y="0" width="118" height="50" rx="25" fill="${OR}"/><rect x="0" y="0" width="118" height="22" rx="11" fill="${OR3}"/><rect x="50" y="-4" width="14" height="58" rx="5" fill="${CREAM}"/></g>`);
// S: parcel strapped on its back
const bx=150,by=96,q=110;
f['s-rucksack.svg'] = tile(B(tx+20,ty+40,s) + `<g stroke-linejoin="round" stroke-width="4">
<polygon points="${bx},${by+q*0.22} ${bx+q/2},${by} ${bx+q},${by+q*0.22} ${bx+q/2},${by+q*0.44}" fill="${GOLD}" stroke="${GOLD}"/>
<polygon points="${bx},${by+q*0.22} ${bx+q/2},${by+q*0.44} ${bx+q/2},${by+q*1.06} ${bx},${by+q*0.84}" fill="${OR}" stroke="${OR}"/>
<polygon points="${bx+q/2},${by+q*0.44} ${bx+q},${by+q*0.22} ${bx+q},${by+q*0.84} ${bx+q/2},${by+q*1.06}" fill="${OR2}" stroke="${OR2}"/></g>
${arrow(bx+q*0.25,by+q*0.7,0.6)}` + `<path d="M170 222 Q205 300 262 218" fill="none" stroke="${OR2}" stroke-width="12" stroke-linecap="round"/>`);
// T: a big open envelope as the background, the pigeon stands in front of it
f['t-umschlag.svg'] = tile(`<polygon points="70,210 256,90 442,210" fill="${OR3}" stroke="${OR3}" stroke-width="40" stroke-linejoin="round"/><rect x="70" y="200" width="372" height="250" rx="30" fill="${OR}"/><polygon points="70,440 256,310 442,440" fill="${OR2}" stroke="${OR2}" stroke-width="20" stroke-linejoin="round"/>` + B(52,70,3.4));
// U: Q on a light tile
f['u-brief-hell.svg'] = f['q-brief.svg'].replace(`fill="${BG}"`, 'fill="#ffffff"');
for (const [n,v] of Object.entries(f)) fs.writeFileSync(out+n, v);
