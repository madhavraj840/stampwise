/* Builds the public website into public/ (plain HTML, good for search engines). Run: node site/build.js
   Edit the words here, then rebuild. Shared look: site/site.css + public/theme.css (colours).
   Generated, never edit by hand: public/*.html pages listed here and public/site.css. The site script is public/site.js (edit it there). */
const fs=require('fs'),path=require('path');require('dotenv').config({path:path.join(__dirname,'..','.env')});
const I=require('../public/icons.js');Object.assign(global,I);
const {CARD_TYPES:T,CARD_ORDER,swCard,cardInk,CARD_CSS}=require('../public/cards.js');
const QR=require('../public/vendor/qrcode-generator-1.4.4.js');
const {TRIAL_DAYS}=require('../public/plans.js');
const OUT=path.join(__dirname,'..','public'),SITE='https://loyalty.bunkwise.in',V='20261218b';
const GTM='GTM-W78Z55P6'; // Google tag (GA4). Public pages only: app pages carry private links
const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pages=[];

/* ---------- sample cards (made-up shops) ---------- */
const S={
  stamp:{type:'stamp',shop:'Butter Lane Bakery',color:'#0E1433',size:10,filled:6,kv:'6 / 10',foot:'4 more to a free slice',stampIcon:'cake'},
  points:{type:'points',shop:'Masala Room',color:'#E4572E',value:'640 pts',meter:64,kv:'640',foot:'360 to a free thali'},
  levels:{type:'levels',shop:'Iron Den Gym',color:'#2236B8',value:'Gold',meter:55,kv:'Gold',foot:'10% off every visit'},
  prepaid:{type:'prepaid',shop:'Kulhad & Co.',color:'#151515',value:'₹1,250',kv:'₹1,250',foot:'Top up ₹1,000, get ₹1,100'},
  membership:{type:'membership',shop:'Gloss Studio',color:'#AEB8E8',value:'Active',kv:'till 12 Jan',foot:'1 free blow-dry a week'},
  pack:{type:'pack',shop:'Fresh Fold Laundry',color:'#1D6B52',value:'6 of 10',meter:60,kv:'6 left',foot:'Use by 28 Feb'},
  coupon:{type:'coupon',shop:'Bloom Florist',color:'#FFE000',value:'20% off',kv:'Once',foot:'Ends 31 Dec'}};
const card=(k,o={})=>swCard({...S[k],name:'Riya Sharma',...o});

/* ---------- shell ---------- */
/* brand: logo files made from the originals in brand/ by scripts/brand-assets.py; one per theme */
const LOGO=`<span class="lg"><img class="lg-l" src="/brand/wordmark-light.png" alt="Stampwise" width="123" height="30"><img class="lg-d" src="/brand/wordmark-dark.png" alt="Stampwise" width="123" height="30"></span>`;
const FOOTLOGO=`<span class="lg"><img class="lg-l" src="/brand/footer-light.png" alt="Stampwise by Bunkwise" width="198" height="64"><img class="lg-d" src="/brand/footer-dark.png" alt="Stampwise by Bunkwise" width="198" height="64"></span>`;
const ICONS=`<link rel="icon" href="/favicon.ico?v=2" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32.png?v=2"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png?v=2">`;
const TT=`<button class="tt" type="button" data-theme-toggle aria-label="Switch light or dark mode"><svg class="sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg></button>`;
/* a real QR code (vendored qrcode-generator), drawn as SVG at build time */
const qrSvg=(text,ink='#0E1433')=>{const q=QR(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let d='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))d+=`M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${n+2} ${n+2}" shape-rendering="crispEdges" role="img" aria-label="QR code: ${e(text)}"><rect x="-1" y="-1" width="${n+2}" height="${n+2}" fill="#fff"/><path d="${d}" fill="${ink}"/></svg>`};
const NAV=[['/card-types','Card types'],['/features','Features'],['/pricing','Pricing'],['/blog','Blog'],['/help','Help']];
function head({title,desc,url,extra=''}){return`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<!-- Google tag --><script async src="https://www.googletagmanager.com/gtm.js?id=${GTM}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());</script>
<title>${e(title)}</title><meta name="description" content="${e(desc)}"><link rel="canonical" href="${SITE}${url==='/'?'/':url}">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${SITE}${url}"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#E4572E">${ICONS}<script src="/theme.js?v=${V}"></script>
<link rel="preload" href="/fonts/synonym-400.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/anton-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/theme.css?v=${V}"><link rel="stylesheet" href="/site.css?v=${V}">${extra}</head><body>
<header class="hdr"><div class="w"><a class="logo" href="/?home" aria-label="Stampwise home">${LOGO}</a>
<nav class="nav" aria-label="Main">${NAV.map(([h,l])=>`<a href="${h}"${url.startsWith(h)?' aria-current="page"':''}>${l}</a>`).join('')}</nav>
<div class="act">${TT}<a class="btn ghost sm hide-m" href="/login">Log in</a><a class="btn sm" href="/start">Start free</a>
<details class="menu"><summary aria-label="Menu"><span class="burger" aria-hidden="true"><i></i><i></i><i></i></span></summary><div class="panel">${NAV.map(([h,l])=>`<a href="${h}">${l}</a>`).join('')}<a href="/login">Shop log in</a><a href="/card">Find my card</a><a class="btn" href="/start">Create your free card</a></div></details></div></div></header><main>`}
const foot=()=>`</main><footer class="ftr"><div class="w"><div class="cols">
<div><a class="logo" href="/?home" aria-label="Stampwise by Bunkwise, home">${FOOTLOGO}</a><p style="margin-top:14px;max-width:30ch">Loyalty cards for small shops. Your regulars carry them on their phone.</p></div>
<div><b>Product</b><a href="/card-types">Card types</a><a href="/features/counter">The counter</a><a href="/features/notifications">Notifications</a><a href="/features/referrals">Invite a friend</a><a href="/pricing">Pricing</a></div>
<div><b>For</b>${FOR.slice(0,5).map(f=>`<a href="/for/${f.slug}">${f.name}</a>`).join('')}</div>
<div><b>Learn</b><a href="/blog">Blog</a><a href="/help">Help centre</a><a href="mailto:support@bunkwise.in">Email us</a></div>
<div><b>Sign in</b><a href="/login">Shop log in</a><a href="/staff">Staff log in</a><a href="/card">Find my card</a></div></div>
<div class="base"><span>© ${new Date().getFullYear()} Stampwise</span><a href="/terms">Terms</a><a href="/refunds">Refunds</a><a href="/privacy">Privacy</a><a href="/dpa">DPA</a><a href="mailto:support@bunkwise.in">support@bunkwise.in</a></div></div></footer>
<script src="/site.js?v=${V}" defer></script></body></html>`;
const page=(url,meta,body)=>pages.push({url,html:head({url,...meta})+body+foot()});
const band=(h='Make your card in two minutes.',p='Free to start. No payment details. Print your poster today.')=>`<section class="band"><div class="w"><div><h2>${h}</h2><p>${p}</p></div><a class="btn big" href="/start">Create your card</a></div></section>`;
const tick=t=>`<li>${ic('circle-check',20)}<span>${t}</span></li>`;
const crumbs=a=>`<nav class="crumbs" aria-label="Breadcrumb">${a.map(([h,l])=>h?`<a href="${h}">${l}</a>`:`<span>${l}</span>`).join(' / ')}</nav>`;
const lock=(shop,msg,when='now')=>`<div class="lock" aria-hidden="true"><div class="tm">9:41</div><div class="dt">Saturday 14 December</div><div class="notif"><span class="ap">${shop[0]}</span><div><b>${e(shop)} <small>${when}</small></b>${e(msg)}</div></div></div>`;

/* ---------- content ---------- */
const TYPEDETAIL={
  stamp:{h:'The classic stamp card, on their phone.',how:['A customer scans your poster and joins in a few seconds.','Each visit they get a stamp: they scan your QR and you approve, or your staff scan their card.','When the card is full, the reward is ready. Staff tap Redeem and a new card starts.'],staff:'Add a stamp · Redeem · Undo (10 seconds)',rules:['Stamps for a reward (2 to 30)','One stamp a day, or more','Welcome, birthday and friend bonus stamps','Stamps expire after months without a visit, or never']},
  points:{h:'Points for every rupee they spend.',how:['Set how many points a bill earns, for example 10 points per ₹100.','At the counter, staff type the bill. Points are added at once.','Customers spend points on rewards from your list.'],staff:'Type the bill · Add points · Redeem a reward',rules:['Points per amount spent','Rewards and their point cost','Round down or up']},
  levels:{h:'Spend more, move up a level.',how:['Choose up to 4 levels, like Silver at ₹5,000 and Gold at ₹15,000.','Staff type the bill. The customer\'s total moves them up.','Each level shows its perk on the card, for example 10% off.'],staff:'Type the bill · See the level and its perk',rules:['Up to 4 levels and the spend that starts each','A perk per level','Level rewards on top of stamps']},
  prepaid:{h:'A prepaid balance they spend at your counter.',how:['The customer pays you, for example ₹1,000.','Staff tap Top up. Your bonus is added, for example 10% extra.','Each visit staff tap Charge with the amount. The balance never goes below zero.'],staff:'Top up · Charge · See the last 5 payments',rules:['Top-up bonus (%)','Smallest top-up','Every change kept in the history']},
  membership:{h:'A membership with perks, valid for a month or a year.',how:['The customer buys a membership at your counter.','Staff tap Start membership: the card shows Active and the end date.','Each visit staff check them in and see if the membership is still valid.'],staff:'Start or renew · Check in · See the end date',rules:['Length: a month, 3 months or a year','The perks, in your words','Renewal reminder before it ends']},
  pack:{h:'Sell a pack of visits, tick one off each time.',how:['Sell a pack, for example 10 washes for the price of 8.','Staff tap Sell pack: the card shows 10 left.','Each visit staff tap Use one. The card shows how many are left.'],staff:'Sell a pack · Use one · Undo',rules:['Visits in a pack','Use-by date (or none)','Several packs add up']},
  coupon:{h:'A one-time offer that brings them in.',how:['Write the offer, for example 20% off your first bouquet.','Customers join from your poster or link and get the coupon.','At the counter staff tap Use coupon. It works once.'],staff:'Use coupon · See if it was already used',rules:['The offer, in your words','End date','One per customer']}};
const FEATURES=[
  {slug:'counter',icon:'scan',name:'The counter',h:'A counter screen your staff learn in a minute.',p:'Scan a customer\'s card, or search by name or phone. One big button for the next step. A mistake? Undo it within 10 seconds, or later from their history.',pts:['Scan their QR, or type their phone number','Approve customers who scanned your QR','Buttons lock after each tap, so nothing is given twice','Works on any phone, tablet or laptop']},
  {slug:'notifications',icon:'bell',name:'Notifications',h:'Talk to your regulars, right on their phone.',p:'Send a message to everyone, or only to people who have not come in for a while. Customers who allow notifications see it on their lock screen.',pts:['Pick who hears from you','Send now or schedule it','Quiet hours and a weekly limit, so nobody gets annoyed','Every customer can switch it off']},
  {slug:'referrals',icon:'user-plus',name:'Invite a friend',h:'Your regulars bring their friends.',p:'Each customer gets their own link. When a friend joins and visits, the customer gets bonus stamps. You choose how many.',pts:['A WhatsApp-ready invite link on every card','Bonus only after the friend\'s first visit','A limit per customer']},
  {slug:'posters',icon:'printer',name:'Posters',h:'Posters that get scanned.',p:'Print an A4 poster, a table card or an Instagram story with your QR code and reward. Your name and colours are filled in.',pts:['A4, A5 table card, Instagram story','Your logo, colours and reward','Ready to print in a click']},
  {slug:'locations',icon:'map-pin',name:'Locations',h:'Every branch on the map.',p:'Add your shop and branches with a pin on the map. Customers see the nearest one on their card with directions.',pts:['A pin for each branch','Opening hours and phone','Directions from the card']},
  {slug:'customers',icon:'users',name:'Customers',h:'Know your regulars by name.',p:'See who comes often, who has stopped coming, and who has a reward waiting. Keep a private note on each customer.',pts:['Filters: regulars, quiet, reward waiting, birthdays','Visit history with undo','Import your paper customers from Excel']}];
const FOR=[
  {slug:'cafes',name:'Cafés',h:'Make every chai and coffee count.',types:[['stamp','Every 10th coffee free'],['prepaid','Top up ₹500, get a coffee free'],['coupon','First visit: 20% off']],tip:'Give one welcome stamp when they join. People finish cards they have already started.'},
  {slug:'bakeries',name:'Bakeries',h:'Turn the morning bread run into a habit.',types:[['stamp','10 visits, a free cake slice'],['points','Points on every bill'],['coupon','Free cookie with the first order']],tip:'Use a birthday bonus. A free slice in their birthday week brings the whole family in.'},
  {slug:'salons',name:'Salons',h:'Bring clients back before they try someone new.',types:[['membership','Monthly member: weekly blow-dry'],['stamp','5th haircut free'],['pack','5 hair spas for the price of 4']],tip:'Send a reminder to clients who have not visited in 6 weeks.'},
  {slug:'restaurants',name:'Restaurants',h:'Reward the families who keep coming back.',types:[['points','10 points per ₹100'],['levels','Gold diners get 10% off'],['coupon','Weekday lunch: free dessert']],tip:'Points suit big and small bills alike: a ₹3,000 dinner earns more than a ₹200 snack.'},
  {slug:'gyms',name:'Gyms and studios',h:'Keep members showing up.',types:[['membership','Monthly membership'],['pack','10-class pack'],['levels','Visit more, unlock perks']],tip:'Check members in at the counter: you see at once if the membership is still active.'},
  {slug:'retail',name:'Shops and retail',h:'Give regulars a reason to pick you.',types:[['points','Points on every bill'],['levels','Silver, Gold, Platinum'],['coupon','Festive offer']],tip:'Run a coupon card for a festival, then move people onto your points card.'},
  {slug:'laundry',name:'Laundry and car wash',h:'Sell visits in advance.',types:[['pack','10 washes, pay for 8'],['prepaid','Top up and pay per wash'],['stamp','Every 6th wash free']],tip:'Packs bring cash in early and keep customers from switching.'}];
const POSTS=[
  {slug:'paper-vs-digital-stamp-cards',cat:'Guides',read:5,color:'#122D40',k:'stamp',t:'Paper stamp cards vs digital: what actually works',d:'Paper cards get lost, faked and forgotten. Here is what changes when the card lives on the phone, and what does not.',body:`
<p>Paper stamp cards have worked for decades. They are cheap, everyone understands them, and they feel good to fill. So why move them to a phone?</p>
<h2 id="lost">Paper cards get lost</h2><p>Ask any café owner: most paper cards never come back. They sit in wallets, get washed with jeans, or stay at home on the day the customer visits. Every lost card is a reward the customer was working toward, and a reason to come back that disappeared.</p>
<p>A card on the phone is there whenever the phone is. Customers open it from a link or a home-screen icon, and it shows exactly how many stamps they have.</p>
<h2 id="fake">Stamps are easy to fake</h2><p>A rubber stamp can be bought online. With a digital card, a stamp is only given by your staff, or after you approve the customer's scan. Each one is recorded with the time and who gave it, and a mistake can be undone.</p>
<h2 id="know">You finally know who your regulars are</h2><p>Paper cards tell you nothing. Digital cards show who visits most, who has stopped coming, and who has a reward waiting. That is what lets you send the right message to the right people.</p>
<h2 id="keep">What stays the same</h2><ul><li>The idea is simple: visit, collect, get rewarded.</li><li>The reward should feel close. Eight or ten visits is a good start.</li><li>Your staff still matter most. A friendly "one more and it's free" beats any app.</li></ul>
<h2 id="switch">Switching without losing anyone</h2><p>Keep accepting paper cards for a month. When a customer shows one, create their digital card and copy the stamps over. Put a poster at the counter so new customers start digital from day one.</p>`},
  {slug:'reward-ideas-for-cafes',cat:'Cafés',read:6,color:'#3B2A1E',k:'prepaid',t:'10 reward ideas for a café that don\'t kill your margin',d:'Good rewards feel generous but cost you little. Ten ideas, with what each one really costs.',body:`
<p>The best reward is one your customer values more than it costs you. A free drink costs you the ingredients, not the menu price. Here are ten ideas that work.</p>
<ol><li><b>Free regular coffee or chai.</b> The classic. It costs you a fraction of the price.</li><li><b>Free upgrade to a large.</b> Very cheap, feels like a treat.</li><li><b>A pastry with the next coffee.</b> Moves your bakery items and brings a second purchase.</li><li><b>Bring a friend, both get a drink.</b> The friend may become a regular too.</li><li><b>A bag of your beans.</b> High value, and it reminds them of you at home.</li><li><b>Skip the queue.</b> Costs nothing, great at rush hour.</li><li><b>Birthday drink.</b> One a year, remembered for months.</li><li><b>Top-up bonus.</b> Top up ₹1,000, get ₹1,100. Cash comes in early.</li><li><b>Name a drink.</b> The regular with the most visits this month names the special.</li><li><b>Free add-on.</b> An extra shot, syrup or oat milk.</li></ol>
<h2 id="close">Keep the reward close</h2><p>If a reward needs 20 visits, a weekly customer waits five months. Most give up. Eight to ten visits works for most cafés. You can add a second, bigger reward further along the same card.</p>
<h2 id="margin">Check the maths once</h2><p>Add up what the reward costs you and divide by the visits it takes. If a free chai costs ₹8 and needs 8 visits, you are giving ₹1 a visit to keep a customer coming back. That is cheaper than almost any advert.</p>`},
  {slug:'more-google-reviews',cat:'Marketing',read:4,color:'#1C2533',k:'coupon',t:'How to get more Google reviews without begging',d:'Ask at the right moment, make it one tap, and never pay for reviews. A short, honest playbook.',body:`
<p>Reviews decide where new customers go. Most happy customers would leave one; they just never think of it. The trick is asking at the right moment, in the easiest way.</p>
<h2 id="moment">Ask right after a good moment</h2><p>The best moment is just after a visit that went well, like when a reward is redeemed. The customer is smiling and has the phone in hand.</p>
<h2 id="tap">Make it one tap</h2><p>Paste your Google review link into your settings. Customers then see a "Review us on Google" button on their card after a visit. No searching for your shop name.</p>
<h2 id="never">What never to do</h2><ul><li>Never pay or reward customers for reviews. Google does not allow it and may remove them.</li><li>Never ask only happy customers to review, and others to message you. Ask everyone the same way.</li><li>Never write reviews yourself.</li></ul>
<h2 id="reply">Reply to every review</h2><p>A short thank-you to good reviews and a calm, helpful answer to bad ones. New customers read the replies too.</p>`},
  {slug:'reward-too-far-away',cat:'Guides',read:5,color:'#4A2342',k:'points',t:'Why your 10th visit reward might be too far away',d:'When a reward feels out of reach, people stop collecting. How to set the number of visits so cards get finished.',body:`
<p>A loyalty card only works if people finish it. When the reward feels far away, customers lose interest after two or three stamps.</p>
<h2 id="far">How far is too far?</h2><p>Think in time, not visits. A customer who comes once a week needs 10 weeks for a 10-stamp card. One who comes once a month needs most of a year: they will forget long before that.</p>
<blockquote>A good rule: the reward should be reachable in 6 to 10 weeks by a typical customer.</blockquote>
<h2 id="head">Give a head start</h2><p>Give one or two welcome stamps when they join. Studies of loyalty programmes show that people are more likely to finish a card that is already started, even when the total visits are the same.</p>
<h2 id="two">Use two rewards on one card</h2><p>Put a small reward halfway, for example a free cookie at 5 stamps, and the big one at 10. The first reward keeps them going.</p>
<h2 id="type">Or pick another card type</h2><p>If your customers spend very different amounts, a points card is fairer: bigger bills earn more. If they visit monthly, a prepaid or membership card may suit you better than stamps.</p>`}];

/* ---------- pages ---------- */
// home
page('/',{title:'Stampwise: digital loyalty cards for small shops',desc:'Stamp cards, points, prepaid and memberships on your customers\' phones. No app to install. Made for cafés, salons, bakeries and shops.',
  extra:`<script>try{if(localStorage.getItem('home')&&!/[?&](home)/.test(location.search))location.replace('/card')}catch(e){}</script>`},`
<section class="hero field"><div class="w hp"><div><h1>Your regulars, <em>coming back</em> for more.</h1>
<p class="lead">Loyalty cards on your customers' phones: stamps, points, prepaid balance or memberships. No app to download. Set up in two minutes, print your poster, start stamping today.</p>
<div class="ctas"><a class="btn big go" href="/start">Create your card for free ${ic('arrow-left',24,'fwd')}</a></div>
<ul class="ticks">${['Join 70+ shops',`${TRIAL_DAYS}-day free trial`,'No payment details'].map(t=>`<li>${ic('check',18)}${t}</li>`).join('')}</ul></div>
<div><div class="a4" id="poster" role="button" tabindex="0" aria-label="Example shop poster. Tap to give a stamp" data-gift='${ic('gift',22)}'><div class="sh">Butter Lane Bakery</div><p class="of">Collect 10 stamps, get a free cake slice.</p>
<div class="slots" aria-hidden="true">${Array.from({length:10},(_,i)=>`<i class="${i?'':'on'}${i===9?' gift':''}">${i===9?ic('gift',22):glyph('cake',22)}</i>`).join('')}</div><p class="cnt" aria-live="polite"><span id="pc">1</span> of 10 stamps</p>
<div class="ft">${qrSvg(SITE)}<span>Scan to join. No app, no password.</span></div><div class="done">Free cake slice ready. Show this at the counter.</div></div>
<p class="hint">Tap the poster to give a stamp</p></div></div></section>

<section class="sec"><div class="w"><h2>A card for every kind of regular.</h2><p class="lead">Pick the card that fits how your customers buy. You can change it later.</p>
<div class="stripes">${CARD_ORDER.map((k,i)=>`<details name="types"${i?'':' open'} style="--c:${S[k].color};--k:${cardInk(S[k].color)}"><summary><b>${T[k].t}</b><span>${T[k].ex}</span>${ic('plus',28)}</summary>
<div class="in">${card(k)}<div><ol>${TYPEDETAIL[k].how.map(h=>`<li>${h}</li>`).join('')}</ol><a href="/card-types/${k}">How the ${T[k].t.toLowerCase()} works</a></div></div></details>`).join('')}</div></div></section>

<section class="sec" style="padding-top:0"><div class="w"><h2>From your counter to their phone.</h2>
<ol class="words">${[['Print your poster','Your QR code, reward and colours on an A4 poster or table card.'],['They scan and join','Name and phone or email. No app, no password.'],['They collect','They scan your QR and you approve, or your staff scan their card. Both work.'],['They come back','The reward is ready on their phone. They come in to get it.']].map(([h,p])=>`<li><b>${h}</b><p>${p}</p></li>`).join('')}</ol></div></section>

<section class="sec" style="padding-top:0"><div class="w"><div class="nt field"><div><h2>Your next offer, on their lock screen.</h2><p class="lead">Customers who allow notifications hear from you when it matters: a reward is ready, a stamp is about to expire, or you have an offer for people you have not seen in a while.</p>
<ul class="clean" style="margin-top:22px">${['Send to everyone, or only to quiet customers','Quiet hours and a weekly limit are built in','No SMS costs'].map(tick).join('')}</ul><a class="more" href="/features/notifications" style="margin-top:12px">How notifications work</a></div>
<div class="clock" aria-hidden="true"><span>9:41</span><div class="stack"><div class="notif"><span class="ap">B</span><div><b>Butter Lane Bakery <small>2h ago</small></b>Your stamp is in. 3 more to a free slice.</div></div><div class="notif"><span class="ap">B</span><div><b>Butter Lane Bakery <small>now</small></b>Missed you, Riya! 2 stamps to go. Come by this weekend for your free slice.</div></div></div></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="w"><h2>Everything a busy counter needs.</h2>
<div class="paper">${FEATURES.map(f=>`<a href="/features/${f.slug}"><h3>${f.name}</h3><p>${f.p}</p><span class="go">Read more<span class="sr"> about ${f.name.toLowerCase()}</span></span></a>`).join('')}</div></div></section>

<section class="sec" style="padding-top:0"><div class="w qa"><h2>Questions, answered.</h2><div class="faq">${[
 ['Do my customers need to download an app?','No. The card opens in the phone\'s browser from your QR code or link. Customers can add it to their home screen in one tap.'],
 ['How do stamps get added?','Two ways, and you can use both. The customer scans your QR at the counter and you approve it, or your staff scan the customer\'s card or type their phone number.'],
 ['Can my staff use it without my password?','Yes. Add staff logins. Staff can only use the counter: give stamps, approve scans and give rewards.'],
 ['What if a customer has no smartphone?','Your staff can find them by phone number at the counter and give the stamp. Their card works the same way.'],
 ['Does it work with Google Wallet?','Google Wallet cards are coming. Today every customer gets a web card that works on any phone.'],
 ['Can I move my paper customers over?','Yes. Add them one by one or import a list from Excel with their current stamps.']].map(([q,a])=>`<details><summary>${q}${ic('plus',22)}</summary><p>${a}</p></details>`).join('')}</div></div></section>
${band()}`);

// pricing
const {PLAN_INFO,PLAN_CMP}=require('../public/plans.js');
// prices: one USD list in the database (admin → Plan prices), tax included, converted to the visitor's currency by /api/plans and filled in by site.js
page('/pricing',{title:'Pricing | Stampwise',desc:`Simple plans for small shops. Try Starter free for ${TRIAL_DAYS} days, no payment details.`},`
<section class="hero"><div class="w" style="text-align:center"><h1>Simple plans. <em>${TRIAL_DAYS} days free.</em></h1><p class="lead" style="margin:16px auto 0">Every shop starts on Starter, free for ${TRIAL_DAYS} days. No payment details. Then pick a plan. Move up to Growth whenever you want notifications or more staff.</p>
<label class="cur mu sm" style="margin-top:18px">Prices in <select id="curs" aria-label="Show prices in"></select></label>
<div class="plans" style="text-align:left">${PLAN_INFO.map(p=>`<div class="plan${p.hot?' hot':''}">${p.hot?'<span class="tag">Most picked</span>':''}<h3>${p.name}</h3><p class="mu sm">${p.sub}</p><div class="pr" data-plan="${p.key}">&nbsp;<small></small></div><ul class="clean">${p.feat.map(tick).join('')}</ul><a class="btn${p.hot?'':' ghost'}" href="/start">${p.key==='starter'?`Start ${TRIAL_DAYS} days free`:'Start free, upgrade later'}</a></div>`).join('')}</div>
<p class="mu xs" style="margin-top:16px">Prices per month, tax included: the price you see is the price you pay. Same plans in every country. You pay in the currency of the country you are in: the list above only changes what you see. Cancel any time (<a href="/refunds">refund policy</a>).</p></div></section>
<section class="sec sand"><div class="w"><h2>Compare plans</h2><div class="tbl"><table class="cmp"><thead><tr><th></th>${PLAN_INFO.map(p=>`<th>${p.name}</th>`).join('')}</tr></thead><tbody>${PLAN_CMP.map(r=>`<tr>${r.map((c,i)=>i?`<td>${c==='Yes'?ic('check',20):c==='No'?'<span class="mu">—</span>':c}</td>`:`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></section>${band()}`);

// card types
page('/card-types',{title:'7 loyalty card types | Stampwise',desc:'Stamp cards, points, levels, prepaid, membership, visit packs and coupons. Pick the card that fits how your customers buy.'},`
<section class="hero"><div class="w"><h1 style="max-width:16ch">Seven cards. Pick the one that fits how people buy.</h1><p class="lead">Every card works on any phone, with the same counter for your staff.</p>
<div class="grid g3" style="margin-top:40px">${CARD_ORDER.map(k=>`<a class="tc" href="/card-types/${k}">${card(k)}<h3>${T[k].t}</h3><p>${T[k].ex}</p><span class="more">How it works</span></a>`).join('')}</div></div></section>${band()}`);
for(const k of CARD_ORDER){const D=TYPEDETAIL[k];
page('/card-types/'+k,{title:`${T[k].t} loyalty card | Stampwise`,desc:`${T[k].ex} Best for ${T[k].best.join(', ').toLowerCase()}.`},`
<section class="hero"><div class="w split"><div>${crumbs([['/card-types','Card types'],[null,T[k].t]])}<h1 style="font-size:clamp(36px,5vw,56px)">${D.h}</h1><p class="lead">${T[k].ex}</p>
<p class="mu sm" style="margin-top:16px">Best for: ${T[k].best.join(', ')}</p><div class="ctas" style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/start?type=${k}">Make this card</a><a class="btn ghost" href="/card-types">All card types</a></div></div>
<div style="display:grid;place-items:center">${card(k)}</div></div></section>
<section class="sec sand"><div class="w"><h2>How it works</h2><div class="grid g3" style="margin-top:30px">${D.how.map((s,i)=>`<div class="box"><span class="num">${i+1}</span><p>${s}</p></div>`).join('')}</div>
<div class="split" style="margin-top:56px;align-items:start"><div><h2 style="font-size:32px">What your staff see</h2><p class="lead">${D.staff}</p></div><div><h2 style="font-size:32px">Rules you set</h2><ul class="clean" style="margin-top:16px">${D.rules.map(tick).join('')}</ul></div></div></div></section>
${band('Try the '+T[k].t.toLowerCase()+' free.')}`)}

// features
page('/features',{title:'Features | Stampwise',desc:'The counter, notifications, referrals, posters, locations and customer lists: everything a small shop needs to bring regulars back.'},`
<section class="hero"><div class="w"><h1>Built for a busy counter.</h1><p class="lead">Everything you need to bring customers back, and nothing you have to learn twice.</p><div class="rows">${FEATURES.map(f=>`<a href="/features/${f.slug}"><h3>${f.name}</h3><p>${f.p}</p>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);
for(const f of FEATURES)page('/features/'+f.slug,{title:`${f.name} | Stampwise`,desc:f.p},`
<section class="hero"><div class="w split"><div>${crumbs([['/features','Features'],[null,f.name]])}<h1 style="font-size:clamp(36px,5vw,56px)">${f.h}</h1><p class="lead">${f.p}</p><ul class="clean" style="margin-top:22px">${f.pts.map(tick).join('')}</ul><div style="margin-top:26px"><a class="btn" href="/start">Start free</a></div></div>
<div>${f.slug==='notifications'?lock('Butter Lane Bakery','2 stamps to go, Riya. Come by for your free slice!'):`<div style="display:grid;place-items:center">${card(f.slug==='referrals'?'stamp':f.slug==='locations'?'membership':f.slug==='customers'?'levels':'prepaid')}</div>`}</div></div></section>
<section class="sec sand"><div class="w"><h2>More ways to bring them back</h2><div class="rows">${FEATURES.filter(x=>x!==f).slice(0,4).map(x=>`<a href="/features/${x.slug}"><h3>${x.name}</h3><p>${x.p}</p>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);

// for your business
page('/for',{title:'Loyalty cards for your kind of shop | Stampwise',desc:'Card ideas for cafés, bakeries, salons, restaurants, gyms, shops and laundries.'},`
<section class="hero"><div class="w"><h1>Ideas for your kind of shop.</h1><div class="rows">${FOR.map(f=>`<a href="/for/${f.slug}"><h3>${f.name}</h3><p>${f.h}</p>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);
for(const f of FOR)page('/for/'+f.slug,{title:`Loyalty cards for ${f.name.toLowerCase()} | Stampwise`,desc:`${f.h} Three card ideas that work for ${f.name.toLowerCase()}.`},`
<section class="hero"><div class="w">${crumbs([['/for','For your business'],[null,f.name]])}<h1 style="max-width:18ch">${f.h}</h1><p class="lead">Three card ideas that work for ${f.name.toLowerCase()}:</p>
<div class="grid g3" style="margin-top:34px">${f.types.map(([k,t])=>`<a class="tc" href="/start?type=${k}">${card(k)}<h3>${t}</h3><p>${T[k].t}</p><span class="more">Make this card</span></a>`).join('')}</div>
<div class="box" style="margin-top:30px"><p><b>Tip:</b> ${f.tip}</p></div></div></section>
<section class="sec dark"><div class="w"><h2>Set up in three steps</h2><div class="steps">${['Design your card in the studio','Print your poster','Stamp at the counter'].map((t,i)=>`<div><span class="n">Step ${i+1}</span><h3>${t}</h3></div>`).join('')}</div></div></section>${band()}`);

// blog
page('/blog',{title:'Blog: loyalty ideas for small shops | Stampwise',desc:'Practical ideas to bring customers back: rewards, reviews, offers and loyalty cards for small shops.'},`
<section class="hero"><div class="w"><h1>Small ideas for stronger regulars.</h1><p class="lead">Practical guides for café, salon and shop owners.</p>
<div class="posts">${POSTS.map(p=>`<a class="post" href="/blog/${p.slug}"><div class="cv" style="background:${p.color}">${card(p.k)}</div><span class="mu xs">${p.cat}, ${p.read} min read</span><h3>${p.t}</h3><p class="mu sm">${p.d}</p></a>`).join('')}</div></div></section>${band()}`);
for(const p of POSTS){const toc=[...p.body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)];
page('/blog/'+p.slug,{title:`${p.t} | Stampwise`,desc:p.d,extra:`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:p.t,description:p.d,datePublished:'2026-12-10',author:{'@type':'Organization',name:'Stampwise'}})}</script>`},`
<section class="sec" style="padding-top:20px"><article class="art">${crumbs([['/blog','Blog'],[null,p.cat]])}<h1>${p.t}</h1><p class="mu sm">${p.read} min read · 10 December 2026</p>
${toc.length?`<nav class="toc" aria-label="In this article"><b>In this article</b>${toc.map(m=>`<a href="#${m[1]}">${m[2]}</a>`).join('')}</nav>`:''}${p.body}
<div class="cta"><h2 style="margin:0;font-size:28px">Make your own card in two minutes.</h2><p>Free to start, no payment details.</p><a class="btn lt" href="/start" style="margin-top:16px">Create your card</a></div></article></section>`)}

// help
const HELP=[['Get started','rocket',[['How do I create my card?','Open the studio from "Start free". Pick a card type, your colours and the reward, then create your account. Your card and poster are ready at once.'],['How do customers join?','They scan the QR code on your poster, or open your link. They type their name and phone or email. No app needed.'],['How do I add my staff?','In your dashboard open Team, then Add staff. Each person gets their own login and can only use the counter.']]],
 ['At the counter','scan',[['How do I give a stamp?','Open the counter. Scan the customer\'s QR, or search their name or phone, then tap Add a stamp.'],['A customer scanned my QR. What now?','Their scan waits for you on the counter screen and the dashboard. Tap Approve to give the stamp.'],['How do I give a reward?','When a reward is ready the counter shows it. Tap Redeem. Customers can also show their reward code.'],['I gave a stamp by mistake','Tap Undo within 10 seconds. Later, open the customer and undo it from their history (up to 7 days).']]],
 ['Bring them back','bell',[['How do I send a notification?','Open Notifications, write your message, pick who receives it and send. Only customers who allowed notifications receive it.'],['How do referrals work?','Each customer gets an invite link. When a friend joins and visits, the customer gets the bonus stamps you set.'],['How do I get more Google reviews?','Paste your Google review link in Settings. Customers see a review button on their card after a visit.']]],
 ['Your account','settings',[['How do I change my card?','Open Cards & QR, then Customize. Members see the changes as soon as you save.'],['Can I pause the programme?','Yes. In Settings turn on Pause. Stamps and rewards stop until you resume.'],['How do I change my password?','Open Settings, then Account. You can also sign out of every other device there.']]]];
page('/help',{title:'Help centre | Stampwise',desc:'Answers for shop owners and staff: creating your card, the counter, notifications and your account.'},`
<section class="hero"><div class="w"><h1>How can we help?</h1><label class="search">${ic('search',22)}<input id="hq" type="search" placeholder="Search, for example: undo a stamp" aria-label="Search help"></label>
<div class="grid g2" style="margin-top:40px;gap:36px 48px">${HELP.map(([h,i,qs])=>`<section class="hgroup"><h3>${h}</h3><div style="margin-top:8px;border-top:1px solid var(--line)">${qs.map(([q,a])=>`<details><summary>${q}${ic('chevron-down',20)}</summary><p>${a}</p></details>`).join('')}</div></section>`).join('')}</div>
<div class="box" style="margin-top:44px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h3>Still stuck?</h3><p class="mu">Email us at support@bunkwise.in. A real person answers.</p></div><a class="btn" href="mailto:support@bunkwise.in">${ic('mail',20)}Email us</a></div></div></section>`);

/* ---------- legal: terms, refunds, privacy. Seller details must match the Paddle account ---------- */
const WHO='Madhav Raj, a sole proprietor trading as <b>BUNKWISE</b>, Jaipur, Rajasthan, India',MAIL='<a href="mailto:support@bunkwise.in">support@bunkwise.in</a>',UPD='17 December 2026';
const legal=(url,title,desc,secs)=>page(url,{title:title+' | Stampwise',desc},`<section class="sec" style="padding-top:20px"><article class="art"><h1>${title}</h1><p class="mu sm">Last updated ${UPD}</p>
<div class="toc">${secs.map(([h],i)=>`<a href="#s${i+1}">${i+1}. ${h}</a>`).join('')}</div>${secs.map(([h,b],i)=>`<h2 id="s${i+1}">${i+1}. ${h}</h2>${b}`).join('')}
<p style="margin-top:40px" class="mu">See also: <a href="/terms">Terms of Service</a> · <a href="/refunds">Refund &amp; Cancellation Policy</a> · <a href="/privacy">Privacy Policy</a> · <a href="/dpa">Data Processing Agreement</a></p></article></section>`);
const PADDLE_MOR=`<p>Our order process is conducted by our online reseller <b>Paddle.com</b>. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries about payments and handles returns. Your purchase is also covered by <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener">Paddle's Buyer Terms</a>.</p>`;
legal('/terms','Terms of Service','The terms for using Stampwise, for shops and for customers who hold a loyalty card.',[
 ['Who we are',`<p>Stampwise (the website at bunkwise.in and the app at loyalty.bunkwise.in) is operated by ${WHO} ("we", "us"). Contact us at ${MAIL}.</p><p>These Terms of Service are our terms and conditions and terms of use. They apply to everyone who uses Stampwise: <b>shops</b> (businesses that create a loyalty card, and their staff) and <b>customers</b> (people who hold a shop's card). By creating an account, using a card or buying a plan, you agree to these terms and to our <a href="/privacy">Privacy Policy</a>. Shops also agree to our <a href="/dpa">Data Processing Agreement</a>, which forms part of these terms. If you use Stampwise for a business, you confirm you may accept these terms on its behalf.</p><p><b>Electronic acceptance.</b> Selecting a button such as "Create account" or "I agree" next to a notice that doing so means you accept these terms is your electronic signature. It binds you as a signed contract would, and no paper signature is needed. We keep a record of the version you accepted, when, and from which IP address and browser.</p>`],
 ['What Stampwise does',`<p>Stampwise lets small shops run digital loyalty cards (stamp, points, levels, prepaid, membership, visit pack and coupon cards). Shops design a card, give stamps or points at the counter, approve customers' requests, send notifications and see their regulars. Customers keep their cards on their phone, in the browser or in Google Wallet, without installing an app.</p>`],
 ['Accounts',`<ul><li>Give accurate details and keep them up to date.</li><li>Keep your password and login codes private. You are responsible for everything done with your account, including by your staff logins.</li><li>Shop accounts must be opened by someone aged 18 or over.</li><li>One customer account per person. Do not create fake accounts or collect stamps you did not earn.</li></ul>`],
 ['Free trial, plans and billing',`<ul><li>New shops get a free trial of the Starter plan for ${TRIAL_DAYS} days. No payment details are needed for the trial.</li><li>When the trial ends, your dashboard is locked until you pick a paid plan: you cannot give stamps, approve requests, see your customer list, send notifications or change your card. Your customers can still open their cards. Nothing is deleted.</li><li>Paid plans are billed <b>monthly in advance</b> and renew automatically each month until you cancel. Prices are shown on our <a href="/pricing">pricing page</a> and at checkout. They include any sales tax, VAT or GST: nothing is added at checkout.</li><li>We may change prices. We will email you at least 30 days before a change, and it applies from your next billing period.</li><li>If a renewal payment fails, Paddle will retry it. If it still fails, paid features stop until payment is made.</li></ul>`],
 ['Payments',PADDLE_MOR+`<p>We never see or store your card details.</p>`],
 ['Cancellation and refunds',`<p>You can cancel any time from <b>Plan &amp; billing → Manage subscription</b> in your dashboard, or by emailing us. Your plan stays active until the end of the month you have paid for, and you will not be charged again. Payments are non-refundable except as set out in our <a href="/refunds">Refund &amp; Cancellation Policy</a>.</p>`],
 ['Rewards are offered by shops',`<p>Each shop decides its own card, rewards, offers and rules, and is solely responsible for honouring them, for the messages it sends and for following consumer, advertising and data protection law. We are not a party to any reward or offer between a shop and its customers. A shop can approve, refuse or undo stamps.</p>`],
 ['Acceptable use',`<p>Do not use Stampwise to:</p><ul><li>break any law, or mislead or defraud customers;</li><li>send messages to customers who did not agree to receive them, or send spam;</li><li>upload content that is unlawful, harmful or infringes someone else's rights;</li><li>create fake accounts, make automated or bulk requests, scrape data, or try to break, overload or get around the security of the service;</li><li>copy, resell or reverse engineer the service.</li></ul><p>We may remove content or block accounts that break these rules.</p>`],
 ['Your data and content',`<p>Shops own their card designs, rewards and customer lists. You give us permission to host and process this content only to run Stampwise for you. Shops must have a lawful reason to add a customer and must only message customers who agreed. We handle personal data as described in our <a href="/privacy">Privacy Policy</a>.</p>`],
 ['Data processing',`<p>For the personal data of a shop's customers and staff, the shop is the controller and we are its processor. Our <a href="/dpa">Data Processing Agreement</a> sets out how we handle that data: on the shop's instructions only, with security measures, a list of sub-processors, breach notice, deletion, and the Standard Contractual Clauses and UK Addendum for international transfers. It forms part of these terms and prevails over them on data protection matters.</p>`],
 ['Our service',`<p>The Stampwise software, name, logo and design belong to us. We work to keep Stampwise available and secure, but we do not promise it will always be available or free of errors. We may change, add or remove features. We will tell shops in advance about changes that materially reduce a paid plan.</p>`],
 ['Suspension and closing an account',`<p>You can delete your account at any time. We may suspend or close an account that breaks these terms, does not pay, or puts the service or other users at risk. Where reasonable, we will warn you first. After an account is closed we delete its data as described in our Privacy Policy, except records we must keep by law.</p>`],
 ['Disclaimer and liability',`<p>Stampwise is provided "as is" and "as available". To the fullest extent the law allows, we are not liable for indirect or consequential losses, lost profits, lost revenue or lost data. Our total liability for any claim is limited to the amount you paid us in the three months before the claim. Nothing in these terms limits liability that cannot be limited by law.</p><p>Shops agree to compensate us for claims arising from their rewards, offers, messages or breach of these terms.</p>`],
 ['Governing law',`<p>These terms are governed by the laws of India. The courts at <b>Jaipur, Rajasthan</b> have exclusive jurisdiction over any dispute, without affecting any rights you have under the law of the country where you live.</p>`],
 ['Changes to these terms',`<p>We may update these terms. We will post the new version here with a new date, and email shops about important changes. For a material change, shops are asked to agree again in Stampwise before it applies to them. For other changes, continuing to use Stampwise after the change means you accept them.</p>`],
 ['Contact',`<p>${WHO}<br>Email: ${MAIL}</p>`]]);
legal('/refunds','Refund & Cancellation Policy','How cancelling and refunds work for Stampwise paid plans.',[
 ['Try it first',`<p>Every new shop gets a free trial of ${TRIAL_DAYS} days with no payment details, so you can try Stampwise before you pay.</p>`],
 ['Cancelling',`<p>You can cancel a paid plan at any time: open <b>Plan &amp; billing → Manage subscription</b> in your dashboard, or email ${MAIL}. Your plan stays active until the end of the month you have already paid for. After that you will not be charged again.</p>`],
 ['Refunds',`<p>Subscription payments are <b>non-refundable</b>, including for part of a month, unused time or features you did not use. We do refund in full:</p><ul><li>if you were charged twice, or charged after you cancelled, because of an error;</li><li>where a refund is required by the consumer law that applies to you.</li></ul>`],
 ['How to ask for a refund',`<p>Email ${MAIL} with the email address you paid with and your order number (from your receipt), within 30 days of the payment. We reply within 2 business days. Payments are processed by Paddle, our Merchant of Record, so approved refunds are made by Paddle to your original payment method, usually within 5 to 10 business days. You can also find your order at <a href="https://paddle.net" target="_blank" rel="noopener">paddle.net</a>.</p>`+PADDLE_MOR],
 ['Changing plan',`<p>To move to a different plan, email us. An upgrade starts straight away. A downgrade starts from your next billing period.</p>`],
 ['Contact',`<p>${WHO}<br>Email: ${MAIL}</p>`]]);
/* ---------- Data Processing Agreement (global: GDPR, UK GDPR, Swiss FADP, US state laws, India DPDP). Accepted by clickwrap;
   its version is legal.json: bump that for a material change so every shop is asked to agree again ---------- */
const LEGAL_VER=require('../legal.json').version;
legal('/dpa','Data Processing Agreement','The agreement under which Stampwise processes personal data on behalf of shops, worldwide: GDPR, UK GDPR, Swiss FADP, US state privacy laws and India\'s DPDP Act.',[
 ['Parties and acceptance',`<p>This Data Processing Agreement ("<b>DPA</b>"), version ${LEGAL_VER}, is between ${WHO} ("<b>Stampwise</b>", "we") and the business that holds a Stampwise shop account ("<b>Shop</b>", "you"). It forms part of, and is incorporated into, the <a href="/terms">Terms of Service</a> (the "<b>Agreement</b>").</p>
<p><b>Electronic acceptance.</b> You accept this DPA by selecting a button such as "Create account" or "I agree" in Stampwise next to a notice that doing so means you accept it. That act is your electronic signature and has the same effect as a handwritten signature. It is valid under India's Information Technology Act, 2000, the EU eIDAS Regulation, the US ESIGN Act and UETA, and equivalent laws. No separate signature is needed, including for the Standard Contractual Clauses. We record the version you accepted, the date and time, your IP address and your browser. That record is evidence of the agreement. The person accepting confirms that they are authorised to bind the Shop.</p>
<p><b>Order of precedence.</b> If documents conflict, this order applies: (1) the Standard Contractual Clauses, where they apply; (2) this DPA; (3) the rest of the Agreement. This order applies only to the processing of personal data. Everything else in the Agreement applies as written.</p>`],
 ['Definitions',`<ul>
<li><b>Data Protection Laws</b>: every law on privacy and personal data that applies to the processing under the Agreement. This includes the EU General Data Protection Regulation 2016/679 ("<b>GDPR</b>"), the UK GDPR and Data Protection Act 2018 ("<b>UK Law</b>"), the Swiss Federal Act on Data Protection ("<b>FADP</b>"), the California Consumer Privacy Act as amended by the CPRA and other US state privacy laws ("<b>US State Laws</b>"), and India's Digital Personal Data Protection Act, 2023 and its rules ("<b>DPDP Act</b>").</li>
<li><b>Shop Personal Data</b>: personal data that we process for the Shop while providing Stampwise. This means data about the Shop's customers and the Shop's staff, as described in Annex 1.</li>
<li><b>Sub-processor</b>: a third party we engage that processes Shop Personal Data.</li>
<li><b>Security Incident</b>: a breach of security that leads to the accidental or unlawful destruction, loss, alteration, unauthorised disclosure of, or access to, Shop Personal Data.</li>
<li><b>SCCs</b>: the standard contractual clauses approved by European Commission Implementing Decision (EU) 2021/914.</li>
<li><b>UK Addendum</b>: the International Data Transfer Addendum to the SCCs issued by the UK Information Commissioner, version B1.0, in force from 21 March 2022.</li>
<li>"Controller", "processor", "data subject", "personal data", "processing", "supervisory authority", "Data Fiduciary", "Data Processor", "Data Principal", "business", "service provider", "sell" and "share" have the meanings given in the applicable Data Protection Laws.</li></ul>`],
 ['Roles and scope',`<p>For Shop Personal Data, the Shop is the controller (the Data Fiduciary under the DPDP Act, and the business under US State Laws). Stampwise is the processor (the Data Processor under the DPDP Act, and the service provider or processor under US State Laws). If the Shop itself acts as a processor for another controller, Stampwise is its sub-processor. The Shop is then responsible for obtaining that controller's authorisations.</p>
<p>Some data is outside this DPA. Stampwise is an independent controller for: a customer's own Stampwise login and account (one account can hold cards from several shops); account security and fraud prevention; billing the Shop; and our legal obligations. Our <a href="/privacy">Privacy Policy</a> covers that data.</p>
<p>The subject matter, duration, nature and purpose of the processing, and the types of data and data subjects, are set out in Annex 1.</p>`],
 ['The Shop\'s responsibilities',`<p>The Shop warrants and undertakes that:</p><ul>
<li>it has, and will keep, a lawful basis for the Shop Personal Data it collects or adds to Stampwise, including customers it adds by hand or by import. It also has all consents it needs, including consent to send marketing messages and notifications;</li>
<li>it has given its customers every notice the law requires, including that it uses Stampwise as its service provider;</li>
<li>it will not upload sensitive or special category data, children's data where parental consent is required, government ID numbers, or payment card data. This applies to notes, messages, names and every other field. Stampwise is not designed for that data;</li>
<li>its instructions to Stampwise comply with Data Protection Laws;</li>
<li>it is responsible for its staff logins and for keeping its account credentials secure.</li></ul>
<p>The Shop will indemnify Stampwise against claims, fines, penalties and reasonable costs, including legal fees, that arise from the Shop's breach of this section. This applies to the extent the law allows.</p>`],
 ['Processing on the Shop\'s instructions',`<p>We process Shop Personal Data only on the Shop's documented instructions, unless the law requires otherwise. The Agreement, this DPA and the Shop's use and settings of Stampwise are the Shop's complete instructions. Any further instruction must be in writing, be consistent with the Agreement and be technically feasible. If it causes us extra cost, we may charge for it.</p>
<p>We will tell the Shop if, in our opinion, an instruction breaks Data Protection Laws. We may then suspend that processing until the instruction is changed. We are not obliged to check the legality of instructions. If the law requires us to process Shop Personal Data in another way, we will tell the Shop first, unless that law forbids it.</p>`],
 ['Confidentiality',`<p>Only people who need access to provide, support or secure Stampwise can access Shop Personal Data. Every one of them is bound by a duty of confidentiality, either by contract or by law. Today, only the operator named in section 1 has access to production systems.</p>`],
 ['Security',`<p>We use the technical and organisational measures in Annex 2. They give a level of security appropriate to the risk, taking into account the state of the art, the cost of implementation and the nature of the processing. We may change these measures, as long as the overall level of protection does not go down. The Shop accepts that these measures are appropriate. The Shop is responsible for its own use of Stampwise, including the security of its passwords and devices, and for who it gives staff access to.</p>`],
 ['Sub-processors',`<p>The Shop gives a general authorisation for us to use Sub-processors. The current list is in Annex 3. We will put a written contract in place with each Sub-processor. It will give data protection at least equal to this DPA, in substance and as appropriate to the service the Sub-processor provides. We remain responsible to the Shop for each Sub-processor's performance, as Data Protection Laws require.</p>
<p>We will update Annex 3 and email the Shop's account email at least 30 days before a new Sub-processor starts processing Shop Personal Data. In an emergency, for example to restore the service or for security, the notice may be shorter, and we will give it as soon as we can. The Shop may object on reasonable data protection grounds by emailing ${MAIL} within that notice period. If we cannot reasonably address the objection, the Shop may end the Agreement as its only remedy. We will then refund any prepaid fees for the period after it ends.</p>`],
 ['International transfers',`<p>Stampwise is operated from India. Shop Personal Data is hosted in Singapore, and some Sub-processors process it in other countries, listed in Annex 3. The Shop authorises these transfers. We transfer data only as Data Protection Laws allow.</p>
<p><b>EU (GDPR).</b> When a Shop subject to the GDPR transfers Shop Personal Data to us, the SCCs are incorporated into this DPA by reference. They apply as follows:</p><ul>
<li>Module Two (controller to processor) applies. Where the Shop is a processor, Module Three (processor to processor) applies.</li>
<li>The Shop is the data exporter and Stampwise is the data importer. Each party accepts the SCCs by accepting this DPA.</li>
<li>Clause 7 (docking clause) applies.</li>
<li>Clause 9(a): Option 2, general written authorisation, with the 30-day notice period in section 8 of this DPA.</li>
<li>Clause 11(a): the optional wording does not apply.</li>
<li>Clause 13: the competent supervisory authority is the one that Clause 13(a) points to. If that cannot be determined, it is Ireland's Data Protection Commission.</li>
<li>Clauses 17 and 18: Irish law governs the SCCs, and the courts of Ireland have jurisdiction.</li>
<li>Annex I.A of the SCCs is the parties in section 1 and Annex 1 of this DPA. Annex I.B is Annex 1. Annex I.C is the authority under Clause 13. Annex II is Annex 2. Annex III is Annex 3.</li></ul>
<p><b>UK.</b> For transfers subject to UK Law, the UK Addendum is incorporated by reference. In it:</p><ul>
<li>Table 1 is completed with the parties' details in section 1 and Annex 1.</li>
<li>Table 2 points to the SCCs as completed above.</li>
<li>Table 3 is completed by Annexes 1 to 3.</li>
<li>For Table 4, the importer may end the UK Addendum as allowed by its Section 19.</li></ul>
<p><b>Switzerland.</b> For transfers subject to the FADP, the SCCs apply with these changes:</p><ul>
<li>the Swiss Federal Data Protection and Information Commissioner is the competent supervisory authority;</li>
<li>references to the GDPR include the FADP;</li>
<li>"Member State" includes Switzerland, so data subjects in Switzerland can enforce their rights where they normally live.</li></ul>
<p><b>Other countries.</b> Where another law requires a transfer mechanism, the parties will rely on the SCCs as adapted for that law, or on another lawful mechanism we offer. We may replace any of these mechanisms with an alternative that Data Protection Laws recognise, such as an adequacy decision or a certification.</p>`],
 ['Requests from individuals',`<p>If we receive a request from one of the Shop's customers or staff to exercise their rights, such as access, correction, erasure, objection or portability, we will send it to the Shop without undue delay. We will not answer it ourselves, except to say we have sent it on. The exception is a request about the person's own Stampwise account, which we handle as a controller. Stampwise lets the Shop see, export, edit and remove its customers' data itself. Beyond those tools, we will give reasonable help so the Shop can meet its obligations. Where that help takes significant effort, we may charge for it at reasonable rates.</p>`],
 ['Security Incidents',`<p>If we become aware of a Security Incident, we will notify the Shop without undue delay, and where feasible within 48 hours of becoming aware. We will send the notice to the Shop's account email. As far as the information is available, the notice will cover:</p><ul>
<li>the nature of the incident;</li>
<li>the categories of data and approximate number of people affected;</li>
<li>likely consequences;</li>
<li>what we are doing to contain it.</li></ul>
<p>We will give more information as it becomes available. We will take reasonable steps to contain the incident and limit its effects. The Shop decides whether to notify authorities and individuals, for example within 72 hours under the GDPR or the DPDP Act, and is responsible for doing so. We will help as reasonably needed. Our notice, or our help, is not an admission of fault or liability. Unsuccessful attempts that do not compromise Shop Personal Data are not Security Incidents. Examples are pings, port scans and failed logins.</p>`],
 ['Impact assessments',`<p>Taking into account the nature of the processing and the information available to us, we will give reasonable help with the Shop's data protection impact assessments and prior consultations with authorities. We do this mainly by providing this DPA, our security description and our answers to reasonable written questions. Help beyond that may be charged at reasonable rates.</p>`],
 ['Audits',`<p>We will make available the information reasonably needed to show that we comply with this DPA. This consists of this DPA, Annex 2 and written answers to one reasonable security questionnaire every 12 months. The Shop agrees that this meets its audit rights, including those under Clause 8.9 of the SCCs.</p>
<p>The Shop may carry out an on-site or remote audit only in these cases:</p><ul>
<li>a supervisory authority requires it;</li>
<li>Data Protection Laws require it;</li>
<li>a Security Incident that we caused gives reasonable grounds for it.</li></ul>
<p>Any such audit is subject to these conditions:</p><ul>
<li>no more than once every 12 months, unless an authority requires more;</li>
<li>at least 30 days' written notice;</li>
<li>during business hours, without unreasonably disrupting our operations;</li>
<li>by an independent auditor who is bound by confidentiality and is not our competitor;</li>
<li>the audit's scope does not extend to other customers' data;</li>
<li>at the Shop's cost, including our reasonable time.</li></ul>`],
 ['Return and deletion',`<p>The Shop can export its customer list at any time from its dashboard. When the Shop deletes its account in Stampwise, we delete its Shop Personal Data at once from our live systems. When the Agreement ends for any other reason, we delete it within 30 days. Copies in our encrypted backups are overwritten or deleted within 90 days. We may keep data that the law requires us to keep, for as long as it requires. We will keep protecting that data under this DPA and use it only for the reason it is kept. On request, we will confirm deletion in writing. A customer's own Stampwise account, and their cards at other shops, are not Shop Personal Data. Deleting the Shop's account does not delete them.</p>`],
 ['United States privacy laws',`<p>Where US State Laws apply, Stampwise is a service provider or processor. We:</p><ul>
<li>will not sell or share Shop Personal Data (including for cross-context behavioural advertising);</li>
<li>will not keep, use or disclose it for any purpose other than the business purposes in the Agreement, or outside our direct business relationship with the Shop;</li>
<li>will not combine it with personal data we receive from or on behalf of anyone else, or that we collect ourselves, except as US State Laws allow;</li>
<li>will comply with US State Laws and give the same level of privacy protection they require;</li>
<li>will tell the Shop if we can no longer meet our obligations under them.</li></ul>
<p>The Shop may take reasonable and appropriate steps to stop and remedy unauthorised use of Shop Personal Data. We certify that we understand and will comply with these restrictions.</p>`],
 ['India (DPDP Act)',`<p>Where the DPDP Act applies, we process Shop Personal Data as the Shop's Data Processor, under this DPA. We will help the Shop meet its duties as Data Fiduciary, including these:</p><ul>
<li>erasing data when a Data Principal withdraws consent, or when the purpose is no longer served;</li>
<li>reporting personal data breaches to the Data Protection Board of India and to affected Data Principals;</li>
<li>answering grievances within the time the law sets.</li></ul>`],
 ['Liability',`<p>Each party's liability arising out of or relating to this DPA, including the SCCs to the extent the law allows, is subject to the exclusions and limitations of liability in the Agreement. That liability counts towards the same overall limits as the Agreement and is not added to them. Nothing in this DPA limits either party's liability to data subjects under the SCCs, or any liability that cannot be limited by law. A party is not liable for losses to the extent the other party caused them.</p>`],
 ['Term, changes and law',`<p>This DPA lasts for as long as we process Shop Personal Data. Sections that by their nature should continue after it ends will do so, including deletion, liability and confidentiality.</p>
<p>We may update this DPA to reflect changes in law, guidance or our Sub-processors. We may also update it in ways that do not materially reduce the Shop's protection. We will ask the Shop to accept a material change in Stampwise and will tell it at least 30 days before the change takes effect, unless the law requires a change sooner. If the Shop does not accept, it may end the Agreement and receive a refund of prepaid fees for the period after it ends.</p>
<p>The SCCs and UK Addendum are governed as set out in section 9. Otherwise, this DPA is governed by the law that governs the Agreement, and disputes go to the courts named there.</p>`],
 ['Annex 1: Details of processing',`<ul>
<li><b>Data exporter:</b> the Shop, with the name, email and address in its Stampwise account. Its role is controller, or processor where section 3 says so. Its activity is running a loyalty programme for its customers.</li>
<li><b>Data importer:</b> Madhav Raj, trading as BUNKWISE, Jaipur, Rajasthan, India. Contact: ${MAIL}. Its role is processor. Its activity is providing the Stampwise loyalty-card software as a service.</li>
<li><b>Data subjects:</b> the Shop's customers who hold its loyalty card, and the Shop's staff who use staff logins.</li>
<li><b>Categories of personal data:</b>
<ul>
<li>customer name, mobile number and email;</li>
<li>birthday and consent to offers, if given;</li>
<li>loyalty activity: stamps, points, balances, visits, rewards, membership dates, referrals and bill amounts entered by the Shop (not the items bought);</li>
<li>the Shop's notes about a customer, and messages and notifications the Shop sends;</li>
<li>push notification subscription endpoints;</li>
<li>staff names, emails and the actions they take;</li>
<li>IP address and device information in security logs.</li></ul></li>
<li><b>Sensitive or special category data:</b> none is intended or allowed (section 4).</li>
<li><b>Frequency of transfer:</b> continuous, for as long as the Shop uses Stampwise.</li>
<li><b>Nature and purpose of processing:</b> hosting, storing, displaying, organising, updating and deleting data. Also sending emails and notifications the Shop or its customers ask for, and producing reports for the Shop. The only purpose is providing, securing and supporting Stampwise for the Shop.</li>
<li><b>Duration and retention:</b> for the term of the Agreement, then as described in section 14.</li>
<li><b>Transfers to Sub-processors:</b> as listed in Annex 3, for the same purpose and duration.</li></ul>`],
 ['Annex 2: Security measures',`<ul>
<li><b>Encryption:</b> all traffic uses HTTPS (TLS), with HSTS. Data and backups are encrypted at rest by our hosting and database providers.</li>
<li><b>Access control:</b>
<ul>
<li>production access is limited to named people and protected by 2-factor login;</li>
<li>the admin console has mandatory 2-factor login, role-based permissions and an audit log of every action;</li>
<li>access is removed when no longer needed.</li></ul></li>
<li><b>Application security:</b>
<ul>
<li>passwords, login codes and session tokens are stored only as salted hashes;</li>
<li>sessions are signed and can be revoked;</li>
<li>a strict Content Security Policy and other security headers are in place;</li>
<li>rate limits and lockouts against brute force and abuse;</li>
<li>parameterised database queries;</li>
<li>each shop's data is separated from other shops' data in every query.</li></ul></li>
<li><b>Data minimisation:</b> we collect only what a loyalty card needs. We never collect payment card numbers or the items bought.</li>
<li><b>Resilience:</b> managed hosting and database with point-in-time recovery. We also keep encrypted backups, which are deleted within 90 days.</li>
<li><b>Development:</b> code is reviewed before release. We review dependencies for known vulnerabilities, and production secrets are never stored in source code.</li>
<li><b>Incident response:</b> incidents are investigated, contained and notified as set out in section 11.</li>
<li><b>People:</b> everyone with access is bound by confidentiality (section 6).</li></ul>`],
 ['Annex 3: Sub-processors',`<p>List as of ${LEGAL_VER}. Changes are notified as set out in section 8.</p>
<div style="overflow-x:auto"><table><thead><tr><th>Sub-processor</th><th>What it does</th><th>Where data is processed</th></tr></thead><tbody>
<tr><td>Vercel Inc.</td><td>Application hosting and serverless compute</td><td>Singapore (region sin1), with a global network</td></tr>
<tr><td>Neon (database service)</td><td>Managed Postgres database and backups</td><td>Singapore (AWS ap-southeast-1)</td></tr>
<tr><td>Sendinblue SAS (Brevo)</td><td>Sending account and notification emails</td><td>European Union</td></tr>
<tr><td>Google LLC</td><td>Google Wallet passes, only where a customer adds a card to Google Wallet</td><td>United States and global</td></tr>
<tr><td>Browser push services (Google, Apple, Mozilla, Microsoft)</td><td>Delivering push notifications to the devices of customers who allowed them</td><td>Global</td></tr></tbody></table></div>
<p>Paddle.com Market Ltd (United Kingdom) is our Merchant of Record for the Shop's own subscription payments. It processes the Shop's billing data as an independent controller and receives no Shop Personal Data. Google Analytics runs only on our public marketing website, not in the Shop's dashboard or on customer cards.</p>`]]);
legal('/privacy','Privacy Policy','What personal data Stampwise collects, why, who processes it and your rights.',[
 ['Who we are',`<p>Stampwise is operated by ${WHO}. We are responsible for the personal data described here. Contact us, including as our grievance officer, at ${MAIL}.</p><p>For the customer data a shop keeps on its own card (its customer list, stamps and messages), the shop decides how it is used, and we process it on the shop's behalf.</p>`],
 ['What we collect',`<p><b>Customers:</b> the name you give, your email and/or mobile number, your birthday if you give it, whether you want offers, the shops you join, and your stamps, points, visits, purchases and rewards. If you allow notifications, a push subscription for your browser. Shops can also add you with your name and number.</p><p><b>Shops:</b> business name, type, address and map location, logo and card design, the owner's email, password (stored only as a secure hash), staff names and logins, rewards, and the messages you send.</p><p><b>Billing:</b> Paddle collects payment details. We receive only your Paddle customer and subscription IDs, plan, status and billing dates. We never see your card number.</p><p><b>Technical:</b> IP address and browser details in our server logs, used for security and to stop abuse. We do not collect your precise location or your contacts.</p>`],
 ['Why we use it',`<ul><li>To run Stampwise: show your cards and rewards, let shops approve stamps and redeem rewards, and send notifications you asked for.</li><li>To send account emails: login codes, password resets and important notices.</li><li>To bill shops for paid plans.</li><li>To keep the service secure and prevent fraud and abuse.</li><li>To understand how visitors use our public website, so we can improve it.</li><li>To meet legal, tax and accounting obligations.</li></ul><p>We process your data because you agreed to it (consent), to provide the service you asked for, or because the law requires it.</p>`],
 ['Who can see it',`<p>A shop sees only its own customers: their name, email, number, birthday, offers choice and their stamps and visits at that shop. Shops never see your activity at other shops.</p><p>We do not sell your personal data. We share it only with providers that help us run Stampwise:</p><ul><li><b>Vercel</b>: hosting.</li><li><b>Neon</b>: database.</li><li><b>Brevo</b>: sending emails.</li><li><b>Paddle</b>: payments, as our Merchant of Record.</li><li><b>Google</b>: Google Wallet passes, website analytics (Google Analytics / Tag Manager) and web fonts.</li><li>Your browser's push service (for example Google, Apple or Mozilla): delivering notifications.</li></ul><p>These providers may store data outside India, for example in Singapore, the EU or the United States. We may also disclose data if the law requires it.</p>`],
 ['Cookies and local storage',`<p>The app uses your browser's storage to keep you logged in and to remember your cards. Our public website uses Google Analytics cookies to count visits. You can clear or block cookies in your browser settings.</p>`],
 ['How long we keep it',`<p>We keep your data while your account is active. When you delete your account, we erase your name, email, number, birthday, cards and stamps. Shops keep only an anonymous record of rewards already given. Deleted data leaves our backups within 90 days. We keep billing records for as long as tax law requires. We also keep a record of each shop's acceptance of our terms (the version, the time, the IP address and the browser) for 8 years after the account closes, so we can show what was agreed.</p>`],
 ['Security',`<p>All traffic is encrypted (HTTPS), passwords are hashed, and access to data is limited to what is needed to run the service. No system is perfectly secure. If a breach affects you, we will tell you and the authorities as the law requires.</p>`],
 ['Your rights',`<p>You can see and change your name, email and offers choice in your Profile, and delete your account there at any time. You can also ask us to access, correct or erase your data, to withdraw consent, or to nominate someone to act for you. Email ${MAIL}, and we reply within 30 days. In India you can complain to the Data Protection Board of India. If you are in the EU or UK, you have the right to object, to restrict processing and to complain to your local data protection authority.</p>`],
 ['Children',`<p>Shop accounts are for adults only. Customers under 18 should use Stampwise only with a parent's or guardian's permission. If you believe a child has given us data without permission, contact us and we will delete it.</p>`],
 ['Changes',`<p>We may update this policy. We will post the new version here with a new date, and tell users about important changes.</p>`],
 ['Contact',`<p>${WHO}<br>Email: ${MAIL}</p>`]]);

/* ---------- write ---------- */
let n=0;for(const p of pages){const f=p.url==='/'?'index.html':p.url.slice(1)+'.html',full=path.join(OUT,f);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,p.html);n++}
fs.writeFileSync(path.join(OUT,'site.css'),'/* GENERATED by site/build.js from site/site.css. Do not edit this file: edit site/site.css and run node site/build.js */\n'+fs.readFileSync(path.join(__dirname,'site.css'),'utf8')+'\n/* cards (from cards.js) */'+CARD_CSS);
fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p=>`<url><loc>${SITE}${p.url}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nDisallow: /api/\nDisallow: /shop\nDisallow: /counter\nDisallow: /card$\nDisallow: /s/\nSitemap: ${SITE}/sitemap.xml\n`);
console.log('built',n,'pages');
