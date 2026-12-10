/* TEMPORARY palette picker (remove later: delete this file and the lines marked "TEMP palette").
   Open any page with ?palette (e.g. /?palette or /shop?palette) to show it; ?palette=off hides it again.
   Same rule as scripts/palette.js: accent = hue-137.5 at 95% brightness · light = saturation x0.382 at 81% · dark = brightness x0.382 */
(()=>{
const q=new URLSearchParams(location.search);
if(q.has('palette'))localStorage.setItem('palette-dev',q.get('palette')==='off'?'':'on');
if(!localStorage.getItem('palette-dev'))return;

const hsv2hex=(h,s,v)=>{h=((h%360)+360)%360;const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};
  return '#'+[5,3,1].map(n=>Math.round(f(n)*255).toString(16).padStart(2,'0')).join('').toUpperCase()};
const hex2hsv=hex=>{const[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),v=Math.max(r,g,b),d=v-Math.min(r,g,b);
  return[((d?v===r?((g-b)/d)%6:v===g?(b-r)/d+2:(r-g)/d+4:0)*60+360)%360,v?d/v:0,v]};
const lum=c=>[1,3,5].map(i=>{const x=parseInt(c.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((t,x,i)=>t+x*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
const tint=c=>'#'+[1,3,5].map(i=>Math.round(255-.1*(255-parseInt(c.slice(i,i+2),16))).toString(16).padStart(2,'0')).join('').toUpperCase();

let[h,s,v]=hex2hsv(localStorage.getItem('palette-main')||getComputedStyle(document.documentElement).getPropertyValue('--p-brand').trim()||'#2E62E6');
const box=document.createElement('div');box.id='pdev';
box.innerHTML=`<style>
#pdev{position:fixed;right:12px;bottom:12px;z-index:99999;width:min(300px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#fff;color:#111;border-radius:16px;box-shadow:0 12px 40px rgb(0 0 0/.28);font:13px/1.4 system-ui,sans-serif;padding:14px}
#pdev.min>*:not(.hd){display:none}#pdev .hd{display:flex;align-items:center;gap:8px;font-weight:700}#pdev .hd span{flex:1}
#pdev button{font:600 12px system-ui;border:1px solid #ccc;background:#f6f6f6;border-radius:8px;padding:5px 9px;cursor:pointer;color:#111}
#pdev label{display:block;margin-top:10px;font-weight:600}#pdev input[type=range]{width:100%;margin:4px 0 0;accent-color:#111}
#pdev .hue{-webkit-appearance:none;appearance:none;height:14px;border-radius:7px;background:linear-gradient(90deg,red,#ff0,lime,cyan,blue,#f0f,red)}
#pdev .row{display:flex;gap:6px;align-items:center;margin-top:10px}#pdev input[type=color]{width:44px;height:32px;border:0;padding:0;background:none}
#pdev .hex{font:600 13px ui-monospace,monospace;width:90px;border:1px solid #ccc;border-radius:8px;padding:6px}
#pdev .sw{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:12px}#pdev .sw div{text-align:center;font-size:10px}
#pdev .sw i{display:block;height:34px;border-radius:8px;border:1px solid rgb(0 0 0/.12);margin-bottom:3px}
#pdev .pre{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}#pdev .pre b{width:22px;height:22px;border-radius:50%;cursor:pointer;border:2px solid #fff;box-shadow:0 0 0 1px #bbb}
#pdev .ok{color:#1a7f37}#pdev .bad{color:#b42318}#pdev code{display:block;margin-top:10px;background:#f3f3f3;border-radius:8px;padding:7px;font-size:11px;word-break:break-all}
</style>
<div class="hd"><span>Palette (temporary)</span><button data-a="min">–</button><button data-a="off" title="Hide (open a page with ?palette to bring it back)">×</button></div>
<div class="row"><input type="color" id="pdc"><input class="hex" id="pdx" maxlength="7"><button data-a="reset">Reset</button></div>
<label>Hue <span id="pdhv"></span></label><input type="range" class="hue" id="pdh" min="0" max="359">
<label>Saturation <span id="pdsv"></span></label><input type="range" id="pds" min="0" max="100">
<label>Brightness <span id="pdbv"></span></label><input type="range" id="pdb" min="5" max="100">
<div class="sw" id="pdsw"></div><div id="pdct" style="margin-top:8px"></div>
<div class="pre" id="pdpre"></div>
<code id="pdcmd"></code><button data-a="copy" style="margin-top:6px">Copy command</button>`;
document.body.appendChild(box);if(innerWidth<600)box.classList.add('min');
const $=i=>box.querySelector('#'+i),root=document.documentElement.style,orig=getComputedStyle(document.documentElement).getPropertyValue('--p-brand').trim();
const tried=['#0F61FF','#2E62E6','#8A1D3D','#B76E79','#DBB55B','#122D40','#2C5E42'];
$('pdpre').innerHTML=tried.map(c=>`<b title="${c}" data-c="${c}" style="background:${c}"></b>`).join('');

function apply(){
  const P={brand:hsv2hex(h,s,v),pop:hsv2hex(h-137.5,s,.95),sand:hsv2hex(h,s*.382,.81),deep:hsv2hex(h,s,v*.382)};P.paper=tint(P.sand);
  for(const k in P)root.setProperty('--p-'+k,P[k]);
  const white=ratio(P.brand,'#FFFFFF'),dark=ratio(P.brand,P.deep),onAcc=white>=dark?'#fff':P.deep;root.setProperty('--on-acc',onAcc);
  const link=ratio(P.brand,P.paper);
  $('pdc').value=P.brand.toLowerCase();if(document.activeElement!==$('pdx'))$('pdx').value=P.brand;
  $('pdh').value=Math.round(h);$('pds').value=Math.round(s*100);$('pdb').value=Math.round(v*100);
  $('pdhv').textContent=Math.round(h)+'°';$('pdsv').textContent=Math.round(s*100)+'%';$('pdbv').textContent=Math.round(v*100)+'%';
  $('pdsw').innerHTML=[['Main',P.brand],['Accent',P.pop],['Light',P.sand],['Dark',P.deep],['Page',P.paper]].map(([n,c])=>`<div><i style="background:${c}"></i>${n}<br>${c}</div>`).join('');
  const t=(r,what)=>`<div class="${r>=4.5?'ok':'bad'}">${r>=4.5?'✓':'✗'} ${what}: ${r.toFixed(1)}:1 ${r>=4.5?'':'(hard to read, aim for 4.5)'}</div>`;
  $('pdct').innerHTML=t(Math.max(white,dark),'Button text')+t(link,'Links on the page');
  $('pdcmd').textContent=`node scripts/palette.js "${P.brand}" --write`;
  localStorage.setItem('palette-main',P.brand);
}
$('pdh').oninput=e=>{h=+e.target.value;apply()};$('pds').oninput=e=>{s=e.target.value/100;apply()};$('pdb').oninput=e=>{v=e.target.value/100;apply()};
$('pdc').oninput=e=>{[h,s,v]=hex2hsv(e.target.value.toUpperCase());apply()};
$('pdx').oninput=e=>{const x=e.target.value.trim();if(/^#[0-9a-f]{6}$/i.test(x)){[h,s,v]=hex2hsv(x.toUpperCase());apply()}};
box.addEventListener('click',e=>{const c=e.target.dataset.c,a=e.target.dataset.a;
  if(c){[h,s,v]=hex2hsv(c);apply()}
  if(a==='min')box.classList.toggle('min');
  if(a==='off'){localStorage.setItem('palette-dev','');localStorage.removeItem('palette-main');location.reload()}
  if(a==='reset'){localStorage.removeItem('palette-main');[h,s,v]=hex2hsv(orig||'#2E62E6');apply()}
  if(a==='copy')navigator.clipboard?.writeText($('pdcmd').textContent).then(()=>e.target.textContent='Copied',()=>{})});
apply();
})();
