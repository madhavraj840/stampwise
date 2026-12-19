/* The stamp row shown on the Google Wallet pass (its "hero image"), drawn like the web card's spots (swCard in public/cards.js):
   dashed ring = empty, filled disc with the shop's stamp icon = stamped, gift icon = a reward spot.
   heroPng(bgHex, stamps, size, rewardSpots, stampIcon) → PNG Buffer. */
const {Resvg}=require('@resvg/resvg-js');
const {ic,glyph,STAMP_NAMES}=require('./public/icons.js');
const W=1032,H=336;
const ink=h=>{const n=parseInt(h,16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))>150?'#14140F':'#FFFDF6'};
function heroSvg(bg,stamps,size,spots=[],icon='star'){
  const B='#'+bg,F=ink(bg),cols=size<=15?Math.min(size,5):7,rows=Math.ceil(size/cols),cell=Math.min((W-64)/cols,(H-48)/rows),g=cell*.16,d=cell-g,R=d/2;
  const x0=(W-cols*cell+g)/2,y0=(H-rows*cell+g)/2,mark=STAMP_NAMES.includes(icon)?icon:'star';
  let out='';
  for(let i=0;i<size;i++){const cx=x0+(i%cols)*cell+R,cy=y0+Math.floor(i/cols)*cell+R,on=i<stamps,gift=spots.includes(i+1);
    out+=on?`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${F}"/>`:`<circle cx="${cx}" cy="${cy}" r="${R-1.5}" fill="none" stroke="${F}" stroke-opacity=".5" stroke-width="3" stroke-dasharray="7 6"/>`;
    const s=gift?d*.58:d*.62;
    if(on||gift)out+=`<g transform="translate(${cx-s/2},${cy-s/2})" color="${on?B:F}" opacity="${on?1:.8}">${(gift?ic('gift',s):glyph(mark,s)).replace(/ aria-hidden="true"| focusable="false"/g,'')}</g>`}
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${B}"/>${out}</svg>`;
}
const heroPng=(...a)=>new Resvg(heroSvg(...a)).render().asPng();
module.exports={heroPng,heroSvg};
// self-check: node wallet-hero.js [out.png] → a PNG of the right size
if(require.main===module){const p=heroPng('122d40',3,8,[8],'coffee'),a=require('assert');a.equal(p.slice(1,4).toString(),'PNG');a.equal(p.readUInt32BE(16),W);a.equal(p.readUInt32BE(20),H);
  require('fs').writeFileSync(process.argv[2]||'hero-check.png',p);console.log('wallet-hero ok')}
