/* One loyalty card drawing for all 7 card types, used by the website, the sign-up studio, the dashboard and the customer app.
   swCard({type,shop,name,color,text,value,sub,foot,logo,bg,kv,body,badge}) returns HTML. badge = ready HTML shown instead of "Member". Styles are added once, below. */
const CARD_TYPES={
  stamp:{t:'Stamp card',icon:'loyalty',k:'Stamps',ex:'A stamp each visit. Fill the card, get the reward.',best:['Cafés','Bakeries','Salons']},
  points:{t:'Points',icon:'points',k:'Points',ex:'Points on every bill. Customers spend them on rewards.',best:['Restaurants','Retail','Grocery']},
  levels:{t:'Levels',icon:'levels',k:'Level',ex:'Spend more, move up: Silver, Gold, Platinum. Each level has a perk.',best:['Gyms','Boutiques','Restaurants']},
  prepaid:{t:'Prepaid',icon:'prepaid',k:'Balance',ex:'Customers top up and pay from the balance. You can add a top-up bonus.',best:['Cafés','Canteens','Juice bars']},
  membership:{t:'Membership',icon:'membership',k:'Status',ex:'A paid membership with perks, valid for a month or a year.',best:['Salons','Gyms','Spas']},
  pack:{t:'Visit pack',icon:'visits',k:'Visits left',ex:'Sell 10 visits for the price of 8. Staff tick one off each time.',best:['Laundry','Car wash','Classes']},
  coupon:{t:'Coupon',icon:'coupon',k:'Offer',ex:'A one-time offer, like 20% off the first visit. Used once.',best:['New shops','Florists','Festivals']}};
const CARD_ORDER=['stamp','points','levels','prepaid','membership','pack','coupon'];
/* text colour that reads on a background: light or dark */
const cardInk=hex=>{const n=parseInt(String(hex||'#122D40').slice(1),16),r=n>>16,g=n>>8&255,b=n&255;return(r*299+g*587+b*114)/1000>150?'#14140F':'#FFFDF6'};
function swCard(o={}){
  const T=CARD_TYPES[o.type]||CARD_TYPES.stamp,bg=o.color||'#122D40',fg=o.text||cardInk(bg),e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const shop=o.shop||'Your shop',ini=e(shop.trim()[0]||'S').toUpperCase();
  const body=o.body!=null?o.body:o.type==='stamp'||!o.type?swDots(o.size||10,o.filled??4,o.stampIcon,o.stampImg&&e(o.stampImg)):
    `<div class="wc-big">${e(o.value??'')}</div>${o.meter!=null?`<div class="wc-meter"><i style="width:${Math.max(0,Math.min(100,o.meter))}%"></i></div>`:''}`;
  return`<div class="wc${o.badge?' tier':''}" style="--wbg:${e(bg)};--wfg:${e(fg)}${o.bg?`;background-image:linear-gradient(color-mix(in srgb,var(--wbg) 70%,transparent),color-mix(in srgb,var(--wbg) 70%,transparent)),url('${e(o.bg)}');background-size:cover;background-position:center`:''}">
<div class="wc-top"><span class="wc-logo">${o.logo?`<img src="${e(o.logo)}" alt="">`:ini}</span><b class="wc-shop">${e(shop)}</b>${o.kv!=null&&o.kv!==''?`<span class="wc-kv">${e(o.k||T.k)}<b>${e(o.kv)}</b></span>`:''}</div>
<div class="wc-body">${body}</div>
<div class="wc-foot"><span>${o.badge||'Member'}<b>${e(o.name||'Your customer')}</b></span><span class="r">${e(o.type==='stamp'||!o.type?'Reward':T.t)}<b>${e(o.foot||'')}</b></span></div></div>`;
}
/* stamps per row: 5 up to 15 stamps, 7 above. Same rule on the Google Wallet picture (wallet-hero.js). 3+ rows make the card taller */
const dotCols=n=>n<=15?Math.min(n,5):7,dotsTag=n=>`<div class="wc-dots${Math.ceil(n/dotCols(n))>2?' tall':''}" style="--n:${dotCols(n)}">`;
function swDots(n,f,icon,img){let h=dotsTag(n);for(let i=0;i<n;i++)h+=`<i class="${i<f?'on':''}${i===n-1?' gift':''}">${i<f?(img?`<img src="${img}" alt="">`:typeof glyph==='function'?glyph(icon||'star',18):'✓'):i===n-1&&typeof ic==='function'?ic('gift',16):''}</i>`;return h+'</div>'}
const CARD_CSS=`
.wc{--wbg:#122D40;--wfg:#FFFDF6;position:relative;width:100%;max-width:360px;aspect-ratio:1.586;border-radius:18px;background:var(--wbg);color:var(--wfg);padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;box-shadow:0 1px 0 rgba(255,255,255,.12) inset,0 14px 30px -14px rgba(5,24,11,.55);overflow:hidden;overflow:clip;font-family:var(--font,system-ui);text-align:left;isolation:isolate;container-type:inline-size}
.wc::after{content:'';position:absolute;inset:0;background:radial-gradient(120% 90% at 100% 0%,rgba(255,255,255,.16),transparent 55%);pointer-events:none;z-index:-1}
.wc-top{display:flex;align-items:center;gap:10px;min-width:0}
.wc-logo{width:30px;height:30px;border-radius:9px;background:color-mix(in srgb,var(--wfg) 18%,transparent);display:grid;place-items:center;font-weight:800;font-size:14px;flex:none;overflow:hidden}.wc-logo img{width:100%;height:100%;object-fit:cover}
.wc-shop{flex:1;min-width:0;font:700 15px/1.2 var(--font-d,inherit);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wc-kv{font-size:10.5px;opacity:.78;text-align:right;line-height:1.2;white-space:nowrap}.wc-kv b{display:block;font-size:15px;opacity:1}
.wc-big{font:700 clamp(26px,9cqw,40px)/1 var(--font-d,inherit);letter-spacing:-.02em}
.wc-meter{height:6px;border-radius:9px;background:color-mix(in srgb,var(--wfg) 22%,transparent);margin-top:10px;overflow:hidden}.wc-meter i{display:block;height:100%;border-radius:9px;background:var(--wfg)}
.wc-dots{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:6px;width:100%;max-width:calc(var(--n)*44px + (var(--n) - 1)*6px);margin:0 auto}
.wc:has(.wc-dots.tall){aspect-ratio:auto}
/* level members (Silver, Gold...): one shine glides across the card for 1 s, every 7 s */
.wc.tier::before{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.26) 50%,transparent 62%);transform:translateX(-110%);animation:wcshine 8s cubic-bezier(.45,0,.25,1) 1s infinite}
@keyframes wcshine{0%{transform:translateX(-110%)}12.5%,100%{transform:translateX(110%)}}
.wc-dots>*{aspect-ratio:1;border-radius:50%;border:1.5px dashed color-mix(in srgb,var(--wfg) 50%,transparent);display:grid;place-items:center;font-style:normal;font-size:11px;color:inherit;background:none;padding:0;min-width:0;position:relative}
.wc-dots>button{cursor:pointer;font:inherit;transition:transform .15s cubic-bezier(.32,.72,0,1)}.wc-dots>button:active{transform:scale(.97)}
.wc-dots>button:focus-visible{outline:2px solid var(--wfg);outline-offset:2px}
.wc-dots img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.wc-dots svg{width:62%;height:62%}.wc-dots .gift svg{width:58%;height:58%;opacity:.8}
.wc-dots .on{background:var(--wfg);color:var(--wbg);border:0}.wc-dots .on svg{opacity:1}
.wc-dots .gold{background:#F2B33D;color:#14140F}.wc-dots .done{background:#1F9D63;color:#fff}
.wc-dots .wait{border-style:solid}
.wc-dots .glow{animation:wcglow 1.1s cubic-bezier(.32,.72,0,1);z-index:1}
@keyframes wcglow{0%{box-shadow:0 0 0 0 rgba(242,179,61,.8)}100%{box-shadow:0 0 0 14px rgba(242,179,61,0)}}
.wc-foot{display:flex;justify-content:space-between;gap:10px;font-size:10.5px;opacity:.85;line-height:1.25}.wc-foot b{display:block;font-size:13px;opacity:1}.wc-foot .r{text-align:right}.wc-foot>span{min-width:0}.wc-foot b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wc-foot .tierbadge{margin:0 0 3px;padding:2px 8px 2px 6px;font-size:9.5px;box-shadow:none}
@media(prefers-reduced-motion:reduce){.wc-dots .glow{animation:none;box-shadow:0 0 0 3px #F2B33D}.wc.tier::before{display:none}}
`;
if(typeof document!=='undefined'&&!document.getElementById('wc-css')){const st=document.createElement('style');st.id='wc-css';st.textContent=CARD_CSS;document.head.appendChild(st)}
if(typeof module!=='undefined')module.exports={CARD_TYPES,CARD_ORDER,swCard,cardInk,CARD_CSS,dotCols};
