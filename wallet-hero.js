/* The stamp row shown on the Google Wallet pass (its "hero image"): a PNG drawn here with zlib only, no image library.
   heroPng(bg, stamps, size, rewardSpots) → Buffer. Filled spot = stamp with a tick, ring = empty, double ring = a reward spot. */
const zlib=require('zlib');
const W=1032,H=336;
const crcT=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0});
const crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return ~c>>>0};
const chunk=(t,d)=>{const l=Buffer.alloc(4),k=Buffer.alloc(4),td=Buffer.concat([Buffer.from(t),d]);l.writeUInt32BE(d.length);k.writeUInt32BE(crc(td));return Buffer.concat([l,td,k])};
const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
const segD=(px,py,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));return Math.hypot(px-ax-t*dx,py-ay-t*dy)};
function heroPng(bg,stamps,size,spots=[]){
  const B=rgb(bg),L=(.299*B[0]+.587*B[1]+.114*B[2])>150,F=L?[20,20,15]:[255,253,246];
  const cols=Math.min(size,10),rows=Math.ceil(size/cols),cell=Math.min((W-64)/cols,(H-48)/rows),R=cell*.4,x0=(W-cols*cell)/2,y0=(H-rows*cell)/2;
  const raw=Buffer.alloc((W*3+1)*H);
  for(let y=0;y<H;y++){raw[y*(W*3+1)]=0;for(let x=0;x<W;x++){
    let a=0;const c=Math.floor((x-x0)/cell),r=Math.floor((y-y0)/cell),i=r*cols+c;
    if(c>=0&&c<cols&&r>=0&&i<size){const cx=x0+(c+.5)*cell,cy=y0+(r+.5)*cell,d=Math.hypot(x+.5-cx,y+.5-cy),cov=e=>Math.max(0,Math.min(1,.5-e));
      if(i<stamps){const fill=cov(d-R),s=R*.42,tick=Math.min(segD(x+.5,y+.5,cx-s,cy,cx-s*.3,cy+s*.7),segD(x+.5,y+.5,cx-s*.3,cy+s*.7,cx+s,cy-s*.6));a=fill*(1-cov(tick-R*.09))}
      else{a=cov(Math.abs(d-R)-2.5)*.6;if(spots.includes(i+1))a=Math.max(a,cov(Math.abs(d-R*.62)-2.5)*.6)}}
    const o=y*(W*3+1)+1+x*3;for(let k=0;k<3;k++)raw[o+k]=Math.round(B[k]+(F[k]-B[k])*a)}}
  const ih=Buffer.alloc(13);ih.writeUInt32BE(W);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={heroPng};
// self-check: node wallet-hero.js → valid PNG header, the filled spot is the text colour, an empty spot's centre is the card colour
if(require.main===module){const p=heroPng('122d40',3,8,[8]),a=require('assert');a.equal(p.slice(1,4).toString(),'PNG');
  const raw=zlib.inflateSync(p.slice(41,41+p.readUInt32BE(33))),px=(x,y)=>[...raw.slice(y*(W*3+1)+1+x*3,y*(W*3+1)+4+x*3)];
  const cell=Math.min((W-64)/8,H-48),x0=(W-8*cell)/2,cy=Math.round(H/2);
  a.deepEqual(px(Math.round(x0+cell*.5-cell*.25),cy),[255,253,246]);a.deepEqual(px(Math.round(x0+cell*5.5),cy),[18,45,64]);
  require('fs').writeFileSync(process.argv[2]||'hero-check.png',p);console.log('wallet-hero ok')}
