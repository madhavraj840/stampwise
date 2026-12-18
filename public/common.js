const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* waiting states, for every save without extra code: the button that was just pressed shows a spinner (and its data-busy text,
   e.g. "Sending code…") and cannot be pressed twice; a thin bar runs at the top while any save takes longer than 0.3 s.
   Background syncs (GET) stay silent */
let lastBtn=null,lastAt=0,saving=0;
addEventListener('click',e=>{const b=e.target.closest?.('button');if(b){lastBtn=b;lastAt=Date.now()}},true);
async function api(url,method='GET',body){
  let b=null,bar,was;
  if(method!=='GET'){
    if(Date.now()-lastAt<1500&&lastBtn?.isConnected&&!lastBtn.classList.contains('busy')){b=lastBtn;was=b.disabled;b.disabled=true;b.classList.add('busy');b.setAttribute('aria-busy','true');if(b.dataset.busy){b.dataset.was=b.innerHTML;b.textContent=b.dataset.busy}}
    saving++;bar=setTimeout(()=>document.documentElement.classList.add('saving'),300);
  }
  try{
    const r=await fetch(url,{method,headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body)}).catch(()=>{throw Object.assign(new Error('No connection. Check your internet and try again.'),{status:0})});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){const e=new Error(d.error||'Something went wrong');e.status=r.status;e.code=d.code;throw e}
    return d;
  }finally{
    if(bar){clearTimeout(bar);if(!--saving)document.documentElement.classList.remove('saving')}
    if(b){b.disabled=was;b.classList.remove('busy');b.removeAttribute('aria-busy');if(b.dataset.was!=null){b.innerHTML=b.dataset.was;delete b.dataset.was}}
  }
}
// a full-screen "Loading…" for the first load, so a slow network never shows a blank page
const loadingView=(t='Loading…')=>`<div class="loadview" role="status"><span class="spin"></span>${esc(t)}</div>`;
function toast(m){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');document.body.append(t)}t.textContent=m;t.hidden=false;clearTimeout(t.t);t.t=setTimeout(()=>t.hidden=true,3200)}
function sheet(html,mid){closeSheet();const b=document.createElement('div');b.className='bg'+(mid?' mid':'');b.id='sheet';b.innerHTML=`<div class="sheet" role="dialog" aria-modal="true"><button class="back x" aria-label="Close" onclick="closeSheet()" style="padding:0 10px">${ic('x',22)}</button>${html}</div>`;b.onclick=e=>{if(e.target===b)closeSheet()};document.body.append(b)}
const closeSheet=()=>$('#sheet')?.remove();
/* ---- countries (countries.js): pickers, phone numbers, money ---- */
const cName=cc=>{try{return new Intl.DisplayNames(undefined,{type:'region'}).of(cc)}catch{return cc}};
const countryOpts=(sel,dial)=>COUNTRIES.map(c=>[c,cName(c.cc)]).sort((a,b)=>a[1].localeCompare(b[1])).map(([c,n])=>`<option value="${c.cc}" ${c.cc===sel?'selected':''}>${esc(n)}${dial?' +'+c.dial:''}</option>`).join('');
const curOf=cc=>(COUNTRIES.find(c=>c.cc===cc)||{}).cur||'USD';
// '+447700900123' → '+44 7700900123' (the longest country code that fits). Old cached numbers without + are Indian
const fmtPhone=p=>{if(!p)return '';if(p[0]!=='+')p='+91'+p;const k=COUNTRIES.map(c=>c.dial).filter(d=>p.startsWith('+'+d)).sort((a,b)=>b.length-a.length)[0];return k?`+${k} ${p.slice(k.length+1)}`:p};
// whole amounts in the shop's currency: ₹1,200 · £12 · €40
const money=(n,cur)=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency:cur||'INR',maximumFractionDigits:0,minimumFractionDigits:0}).format(+n||0)}catch{return (cur||'')+' '+(+n||0)}};
const curSym=cur=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency:cur||'INR'}).formatToParts(0).find(p=>p.type==='currency').value}catch{return cur||''}};
/* "Check your inbox", the screen after a code is emailed. Shared by shop sign-up, /start and the customer login.
   o={t:{sent_to,expires_at,resend_in}, go:'button text', verify:async code=>{}, resend:async()=>newT, change:()=>{}} */
const MAILAPP={'gmail.com':['Gmail','https://mail.google.com/mail/u/0/#inbox'],'googlemail.com':['Gmail','https://mail.google.com/mail/u/0/#inbox'],
  'outlook.com':['Outlook','https://outlook.live.com/mail/'],'hotmail.com':['Outlook','https://outlook.live.com/mail/'],'live.com':['Outlook','https://outlook.live.com/mail/'],
  'yahoo.com':['Yahoo Mail','https://mail.yahoo.com/'],'icloud.com':['iCloud Mail','https://www.icloud.com/mail'],'proton.me':['Proton Mail','https://mail.proton.me/']};
function inboxView(el,o){
  const t=o.t,app=MAILAPP[(t.sent_to.split('@')[1]||'').toLowerCase()],exp=Date.parse(t.expires_at)||Date.now()+9e5,again=Date.now()+(t.resend_in??30)*1e3;
  el.innerHTML=`<div class="inbox">
  <div class="ib-env" aria-hidden="true"><svg viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><rect x="2" y="2" width="116" height="76" rx="8"/><path d="M4 6l56 40 56-40"/></svg><img src="/brand/mark.png" alt="" width="44" height="44"></div>
  <span class="ib-badge">Email sent</span><h1>Check your inbox</h1>
  <p class="ib-to">We sent a code to <b>${esc(t.sent_to)}</b></p>
  <ol class="ib-steps"><li>Open the email from ${esc(BRAND)}</li><li>Find the 6-digit code</li><li>Type it below</li></ol>
  <label class="lbl" for="code">Code</label>${codeBox()}<p class="ib-time" id="ibt" aria-live="polite"></p>
  <button class="btn big full" id="ok" data-busy="Checking code…">${esc(o.go)}</button>
  ${app?`<a class="btn line big full ib-app" href="${app[1]}" target="_blank" rel="noopener">Open ${app[0]}</a>`:''}
  <p class="ib-spam">Can't find it? Check your Spam, Junk or Promotions folder.</p>
  <button class="btn line full" id="again" data-busy="Sending…" disabled>Resend code</button>
  <button class="ib-chg" id="chg" type="button">Use a different email</button></div>`;
  const tick=()=>{if(!el.contains($('#ibt')))return clearInterval(iv);const now=Date.now(),l=Math.max(0,exp-now),w=Math.ceil((again-now)/1e3),b=$('#again');
    $('#ibt').textContent=l?`The code works for ${Math.floor(l/6e4)}:${String(Math.floor(l/1e3)%60).padStart(2,'0')}`:'This code has expired. Ask for a new one.';
    if(!b.classList.contains('busy')){b.disabled=w>0;b.textContent=w>0?`Resend in ${w}s`:'Resend code'}},iv=setInterval(tick,1e3);tick();
  const ok=async()=>{const c=$('#code');if(!/^\d{6}$/.test(c.value.trim()))return toast('Enter the 6-digit code from the email');
    try{await o.verify(c.value.trim())}catch(x){toast(x.message);if(x.code==='CODE_EXPIRED')c.value=''}};
  $('#ok').onclick=ok;$('#code').addEventListener('keydown',e=>{if(e.key==='Enter')ok()});
  $('#code').addEventListener('input',e=>{if(/^\d{6}$/.test(e.target.value))ok()});
  $('#again').onclick=async()=>{try{const n=await o.resend();toast('New code sent');inboxView(el,{...o,t:n})}catch(x){toast(x.message)}};
  $('#chg').onclick=()=>{clearInterval(iv);o.change()};
  $('#code').focus();
}
/* password strength under a new-password field: a bar (weak to very strong) and a checklist that ticks as you type.
   Only 8+ characters is required (the server checks that); the rest makes it stronger */
const PW_RULES=[['8 or more characters',p=>p.length>=8],['An uppercase letter',p=>/[A-Z]/.test(p)],['A lowercase letter',p=>/[a-z]/.test(p)],['A number',p=>/\d/.test(p)],['A special character',p=>/[^A-Za-z0-9]/.test(p)]];
// any <input data-pwm> gets one, from the first key typed
addEventListener('input',e=>{const f=e.target;if(f.matches?.('[data-pwm]')&&!f.pwm)pwMeter(f)});
function pwMeter(f){const m=f.pwm=document.createElement('div');m.className='pwm';f.insertAdjacentElement('afterend',m);
  const up=()=>{const p=f.value,ok=PW_RULES.map(r=>r[1](p)),n=ok.filter(Boolean).length+(p.length>=12),lv=!p?0:!ok[0]?1:n<=3?1:n<=4?2:n<=5?3:4;
    m.innerHTML=`<div class="pwm-bar" data-lv="${lv}"><i></i><i></i><i></i><i></i></div><p class="pwm-t">${['Password strength',`Weak`,'Medium','Strong','Very strong'][lv]}</p>
    <ul>${PW_RULES.map((r,i)=>`<li class="${ok[i]?'ok':''}">${ok[i]?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5 9-10"/></svg>':'<svg width="14" height="14" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor" opacity=".4"/></svg>'}${r[0]}</li>`).join('')}</ul>`};
  f.addEventListener('input',up);up()}
// the 6-digit code box used after an email code is sent
// web push: the server key as bytes
const b64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
// a small OpenStreetMap with a pin (no key, no tracking script). lat/lng from the shop setting
const osm=(lat,lng,h=200)=>`<iframe class="osm" title="Map" loading="lazy" style="height:${h}px" src="https://www.openstreetmap.org/export/embed.html?bbox=${lng-.004},${lat-.0025},${lng+.004},${lat+.0025}&layer=mapnik&marker=${lat},${lng}"></iframe>`;
const mapsUrl=(lat,lng,q)=>'https://www.google.com/maps/'+(lat!=null?`dir/?api=1&destination=${lat},${lng}`:'search/?api=1&query='+encodeURIComponent(q));
const codeBox=(id='code')=>`<input id="${id}" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" style="font:600 28px var(--mono);letter-spacing:.3em;text-align:center">`;
const fmtDate=d=>d?new Date(d).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'-';
const fmtTime=d=>d?new Date(d).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'-';
/* pictures are shrunk and cropped to w×h on this device, so only a few KB are uploaded and the server never processes images */
async function shrinkImg(f,w,h=w,max=58e3){const im=new Image();im.src=URL.createObjectURL(f);await im.decode();const c=document.createElement('canvas'),k=Math.min(im.width/w,im.height/h);c.width=w;c.height=h;
  c.getContext('2d').drawImage(im,(im.width-w*k)/2,(im.height-h*k)/2,w*k,h*k,0,0,w,h);URL.revokeObjectURL(im.src);
  let b=await new Promise(r=>c.toBlob(r,'image/webp',.85));if(!b||b.type!=='image/webp'||b.size>max)b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));return b}
/* one stamp impression: double ring + shop glyph, slightly rotated and offset like a real hand stamp */
function stampImg(name,i=0){
  const r=((i*53)%17)-8,dx=(((i*29)%7)-3)*.7,dy=(((i*41)%7)-3)*.7,o=(.86+((i*13)%10)/70).toFixed(2);
  return `<span class="stampimg" style="--r:${r}deg;--dx:${dx}%;--dy:${dy}%;--o:${o}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" stroke-width="1.4"/><svg x="26" y="26" width="48" height="48" viewBox="0 0 256 256" fill="currentColor">${STAMP[name]||STAMP.star}</svg></svg></span>`;
}
/* ---- the printed stamp card, shared by the customer app and the shop's preview. Reward spots are buttons:
   tap = name of a global function, called as tap(shopId, rewardId, button). Stamped reward spots are gold while the
   reward waits and green once redeemed (c.claims = rewards waiting, c.redeemed = reward ids redeemed on this card) ---- */
const cols=n=>n<=5?n:n<=8?4:n<=10?5:6;
const ink=c=>/^#[0-9a-f]{6}$/i.test(c.stamp_color||'')?`--stamp:${c.stamp_color};`:''; // checked again: it goes into a style attribute
const rewardImg=r=>r.img_ver?`/api/reward-img/${r.id}?v=${r.img_ver}`:'';
// the shop's own stamp picture when it uploaded one, otherwise the built-in design
const stampSrc=c=>`/api/card-img/${+c.shop_id}/stamp?v=${+c.stamp_img_ver}`,stampOf=(c,i)=>c.stamp_img_ver?`<span class="stampimg own" style="--r:${((i*53)%17)-8}deg"><img alt="" src="${stampSrc(c)}"></span>`:stampImg(c.stamp_icon,i);
const slots=(c,tap)=>`<div class="slots" style="grid-template-columns:repeat(${cols(c.card_size)},1fr)">${Array.from({length:c.card_size},(_,i)=>{const n=i+1,on=n<=c.stamps,wait=!on&&n===c.stamps+1&&c.pending,rws=c.rewards.filter(r=>r.stamps_required===n);
  if(rws.length&&!wait){const live=on&&rws.find(r=>c.claims.some(l=>l.reward_id===r.id)),done=on&&!live&&rws.find(r=>(c.redeemed||[]).includes(r.id)),r=live||done||rws[0];
    const T=tap?'button':'div';return `<${T} class="slot ${on?(live?'gold':done?'done':''):'gift'}" data-r="${r.id}" ${tap?`onclick="${tap}(${c.shop_id},${r.id},this)"`:''} aria-label="${on?`Stamp ${n}: ${esc(r.title)}, ${live?'reward ready':done?'reward redeemed':'collected'}`:`Spot ${n}, reward: ${esc(r.title)}`}">${on?stampImg('gift',i):ic('gift',22)}</${T}>`}
  return `<div class="slot ${rws.length?'gift':''} ${wait?'wait':''}" ${on?`aria-label="Stamp ${n}, collected"`:`aria-label="Spot ${n}${wait?', waiting for approval':''}"`}>${on?stampOf(c,i):wait?ic('hourglass',22):`<span class="ghost">${c.stamp_img_ver?`<img class="simg" alt="" src="${stampSrc(c)}">`:glyph(c.stamp_icon,24)}</span>`}</div>`}).join('')}</div>`;
/* ---- the shop's card look: header colour with the triangle pattern (CSS), background picture (veiled so stamps read).
   Customers above Regular get lv1..lv4 (their level's rank): the triangles move, glow and shine more at each level.
   Colours and badges are checked again here because they go into style and class attributes. ---- */
const hexOk=h=>/^#[0-9a-f]{6}$/i.test(h||'');
const lightHex=h=>{const n=parseInt(h.slice(1),16);return .299*(n>>16)+.587*(n>>8&255)+.114*(n&255)>165};
const headLook=c=>{const h=hexOk(c.card_head_color)?c.card_head_color:'';
  return {cls:(h&&lightHex(h)?' light':'')+(c.tier?` lv${Math.min(4,Math.max(1,+c.tier.rank||1))} t-${badgeOf(c.tier)}`:''),style:h?`background-color:${h};`:''}};
const bodyLook=c=>{const img=c.card_body_ver?`/api/card-img/${+c.shop_id}/body?v=${+c.card_body_ver}`:'';
  return img?`background-image:linear-gradient(rgba(246,248,247,.8),rgba(246,248,247,.8)),url('${img}');background-size:cover;background-position:center;`:''};
const BADGES=['silver','gold','platinum','diamond','rose','emerald'];
// a level IS its badge: its name is the badge's name (Gold, Diamond...)
const badgeOf=t=>BADGES.includes(t?.badge)?t.badge:'gold',bname=t=>badgeOf(t)[0].toUpperCase()+badgeOf(t).slice(1);
// lowest level: no badge. Everyone above: "<Badge> member"
const tierBadge=c=>c.tier?`<span class="tierbadge b-${badgeOf(c.tier)}">${ic('trophy',13)}${bname(c.tier)} member</span>`:'';
const stampCard=(c,name,tap)=>{const h=headLook(c);return `<article class="pcard" style="${ink(c)}${bodyLook(c)}"><div class="pcard-head${h.cls}" style="${h.style}"><span class="k">Loyalty card</span><h2>${esc(c.name)}</h2>${tierBadge(c)}</div><div class="pcard-body">${slots(c,tap)}</div>
  <div class="pcard-foot"><span>${esc(name)}</span><span>${Math.min(c.stamps,c.card_size)} / ${c.card_size}</span></div></article>`};
// the reward's picture when the shop added one, otherwise the gift icon
const rewardHero=(r,label)=>`<div class="reward-hero">${r.img_ver?`<img class="rimg" alt="" src="${rewardImg(r)}">`:`<span class="big">${ic('gift',30)}</span>`}<div><span class="lbl">${esc(label)}</span><h3>${esc(r.title)}</h3></div></div>`;
function glowSlot(b){if(!b)return;b.classList.remove('glow');void b.offsetWidth;b.classList.add('glow');clearTimeout(b.gt);b.gt=setTimeout(()=>b.classList.remove('glow'),1300)}
/* ---- storage that never throws (private mode, blocked site data): the app works without it, just slower ---- */
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const loadScript=src=>loadScript[src]||(loadScript[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete loadScript[src];s.remove();no(new Error('Could not load. Check your internet and try again.'))};document.head.append(s)}));
/* ---- confirm in our own sheet instead of the browser's confirm() box. Resolves true/false ---- */
function ask(title,body,ok='Confirm',danger){return new Promise(res=>{
  sheet(`<h2 style="margin:0 0 10px">${esc(title)}</h2>${body?`<p class="mu" style="margin-bottom:18px">${esc(body)}</p>`:''}<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ${danger?'red':''}" id="askok">${esc(ok)}</button><button class="btn line" id="askno">Cancel</button></div>`,1);
  const done=v=>{closeSheet();res(v)};$('#askok').onclick=()=>done(true);$('#askno').onclick=()=>done(false);
  const bg=$('#sheet');bg.onclick=e=>{if(e.target===bg)done(false)};bg.querySelector('.x').onclick=()=>done(false);$('#askok').focus()})}
/* ---- QR drawing (vendored qrcode-generator, loaded only when a QR is shown) ---- */
async function qrSvg(text,px=240){await loadScript('/vendor/qrcode-generator-1.4.4.js');const q=qrcode(0,'M');q.addData(text);q.make();
  const n=q.getModuleCount(),m=2,c=n+m*2;let d='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))d+=`M${x+m} ${y+m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c} ${c}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${c}" height="${c}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
/* ---- camera QR scanner: the browser's own detector where it exists (Chrome/Android), jsQR everywhere else (iPhone) ---- */
async function scanCamera(onCode,onFail){
  const v=document.createElement('video');v.setAttribute('playsinline','');v.muted=true;v.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:70;background:#000';
  const x=document.createElement('button');x.className='back';x.innerHTML=ic('x',22)+'<span>Close</span>';x.style.cssText='position:fixed;top:16px;left:16px;z-index:71';
  const tip=document.createElement('div');tip.textContent='Point the camera at the QR code';tip.style.cssText='position:fixed;bottom:28px;left:16px;right:16px;z-index:71;text-align:center;color:#fff;font-weight:700;text-shadow:0 1px 3px #000';
  document.body.append(v,x,tip);let st,on=true;const stop=()=>{on=false;st?.getTracks().forEach(t=>t.stop());v.remove();x.remove();tip.remove()};x.onclick=stop;
  try{
    st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});v.srcObject=st;await v.play();
    let detect;
    if('BarcodeDetector' in window){const d=new BarcodeDetector({formats:['qr_code']});detect=async()=>(await d.detect(v))[0]?.rawValue}
    else{await loadScript('/vendor/jsqr-1.4.0.js');const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
      detect=async()=>{const w=Math.min(640,v.videoWidth),hh=Math.round(v.videoHeight*w/v.videoWidth);if(!w)return;c.width=w;c.height=hh;g.drawImage(v,0,0,w,hh);return jsQR(g.getImageData(0,0,w,hh).data,w,hh,{inversionAttempts:'dontInvert'})?.data}}
    let last=0;(async function tick(t){if(!on)return;if(t-last>150){last=t;try{const r=await detect();if(r){stop();return onCode(r)}}catch{}}requestAnimationFrame(tick)})(0);
  }catch{stop();onFail&&onFail()}
}
/* ~1 s of confetti (a stamp lands, a plan is upgraded). One canvas, removed afterwards; skipped when the phone asks for less motion */
function confetti(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||$('#confetti'))return;
  const cv=document.createElement('canvas'),g=cv.getContext('2d'),W=cv.width=innerWidth,H=cv.height=innerHeight,C=['#E0A800','#0B6B57','#1B3A9B','#D6336C','#F76707','#7048E8'];
  cv.id='confetti';document.body.append(cv);
  const p=Array.from({length:90},()=>({x:W/2+(Math.random()-.5)*W*.3,y:H*.35,vx:(Math.random()-.5)*12,vy:-Math.random()*11-4,s:Math.random()*6+5,a:Math.random()*6,va:(Math.random()-.5)*.4,c:C[Math.random()*C.length|0]}));
  const t0=performance.now();(function f(t){const k=(t-t0)/1000;if(k>1.1)return cv.remove();g.clearRect(0,0,W,H);g.globalAlpha=k<.75?1:Math.max(0,(1.1-k)/.35);
    for(const o of p){o.vy+=.45;o.x+=o.vx;o.y+=o.vy;o.a+=o.va;g.save();g.translate(o.x,o.y);g.rotate(o.a);g.fillStyle=o.c;g.fillRect(-o.s/2,-o.s/4,o.s,o.s/2);g.restore()}
    requestAnimationFrame(f)})(t0);
}
