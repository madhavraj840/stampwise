/* Builds the public website into public/ (plain HTML, good for search engines). Run: node site/build.js
   Edit the words here, then rebuild. Shared look: site/site.css + public/theme.css (colours). */
const fs=require('fs'),path=require('path');require('dotenv').config({path:path.join(__dirname,'..','.env')});
const I=require('../public/icons.js');Object.assign(global,I);
const {CARD_TYPES:T,CARD_ORDER,swCard,CARD_CSS}=require('../public/cards.js');
const OUT=path.join(__dirname,'..','public'),SITE='https://loyalty.bunkwise.in',V='20261210';
const GTM='GTM-W78Z55P6'; // Google tag (GA4). Public pages only: app pages carry private links
const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pages=[];

/* ---------- sample cards (made-up shops) ---------- */
const S={
  stamp:{type:'stamp',shop:'Butter Lane Bakery',color:'#3B2A1E',size:10,filled:6,kv:'6 / 10',foot:'4 more to a free slice',stampIcon:'cake'},
  points:{type:'points',shop:'Masala Room',color:'#7A2E1C',value:'640 pts',meter:64,kv:'640',foot:'360 to a free thali'},
  levels:{type:'levels',shop:'Iron Den Gym',color:'#1C2533',value:'Gold',meter:55,kv:'Gold',foot:'10% off every visit'},
  prepaid:{type:'prepaid',shop:'Kulhad & Co.',color:'#122D40',value:'₹1,250',kv:'₹1,250',foot:'Top up ₹1,000, get ₹1,100'},
  membership:{type:'membership',shop:'Gloss Studio',color:'#4A2342',value:'Active',kv:'till 12 Jan',foot:'1 free blow-dry a week'},
  pack:{type:'pack',shop:'Fresh Fold Laundry',color:'#DCE6F2',value:'6 of 10',meter:60,kv:'6 left',foot:'Use by 28 Feb'},
  coupon:{type:'coupon',shop:'Bloom Florist',color:'#EBC85A',value:'20% off',kv:'Once',foot:'Ends 31 Dec'}};
const card=(k,o={})=>swCard({...S[k],name:'Riya Sharma',...o});

/* ---------- shell ---------- */
const NAV=[['/card-types','Card types'],['/features','Features'],['/pricing','Pricing'],['/blog','Blog'],['/help','Help']];
function head({title,desc,url,extra=''}){return`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<!-- Google tag --><script async src="https://www.googletagmanager.com/gtm.js?id=${GTM}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());</script>
<title>${e(title)}</title><meta name="description" content="${e(desc)}"><link rel="canonical" href="${SITE}${url==='/'?'/':url}">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${SITE}${url}"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#F5F8FA"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23122D40'/%3E%3Ccircle cx='16' cy='16' r='7' fill='none' stroke='%23F5F8FA' stroke-width='3'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Outfit:wght@300;500;600;700&display=swap">
<link rel="stylesheet" href="/theme.css?v=20261211b${V}"><link rel="stylesheet" href="/site.css?v=${V}">${extra}</head><body>
<header class="hdr"><div class="w"><a class="logo" href="/?home" aria-label="Stampwise home"><i>${ic('loyalty',18)}</i>Stampwise</a>
<nav class="nav" aria-label="Main">${NAV.map(([h,l])=>`<a href="${h}"${url.startsWith(h)?' aria-current="page"':''}>${l}</a>`).join('')}</nav>
<div class="act"><a class="btn ghost sm hide-m" href="/login">Log in</a><a class="btn sm" href="/start">Start free</a>
<details class="menu"><summary aria-label="Menu">${ic('menu',26)}</summary><div class="panel">${NAV.map(([h,l])=>`<a href="${h}">${l}</a>`).join('')}<a href="/login">Shop log in</a><a href="/card">Find my card</a><a class="btn" href="/start">Create your card free</a></div></details></div></div></header><main>`}
const foot=()=>`</main><footer class="ftr"><div class="w"><div class="cols">
<div><a class="logo" href="/?home"><i>${ic('loyalty',18)}</i>Stampwise</a><p class="mu" style="margin-top:14px;max-width:30ch;color:var(--side-mu)">Loyalty cards for small shops. Your regulars carry them on their phone.</p></div>
<div><b>Product</b><a href="/card-types">Card types</a><a href="/features/counter">The counter</a><a href="/features/notifications">Notifications</a><a href="/features/referrals">Invite a friend</a><a href="/pricing">Pricing</a></div>
<div><b>For</b>${FOR.slice(0,5).map(f=>`<a href="/for/${f.slug}">${f.name}</a>`).join('')}</div>
<div><b>Learn</b><a href="/blog">Blog</a><a href="/help">Help centre</a><a href="https://wa.me/${process.env.SUPPORT_WHATSAPP||''}" rel="noopener">WhatsApp us</a></div>
<div><b>Sign in</b><a href="/login">Shop log in</a><a href="/staff">Staff log in</a><a href="/card">Find my card</a></div></div>
<div class="base"><span>© ${new Date().getFullYear()} Stampwise</span><a href="/privacy">Privacy</a></div></div></footer>
<script src="/site.js?v=${V}" defer></script><!-- TEMP palette --><script src="/palette-dev.js" defer></script></body></html>`;
const page=(url,meta,body)=>pages.push({url,html:head({url,...meta})+body+foot()});
const band=(h='Make your card in two minutes.',p='Free to start. No payment details. Print your poster today.')=>`<section class="sec tight"><div class="w"><div class="band"><div><h2>${h}</h2><p>${p}</p></div><a class="btn lt" href="/start">Create your card</a></div></div></section>`;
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
  extra:`<script>try{if(localStorage.getItem('home')&&!/[?&](home|palette)/.test(location.search))location.replace('/card')}catch(e){}</script>`},`
<section class="hero"><div class="w split"><div><h1>Your regulars, <span>coming back for more.</span></h1>
<p class="lead">Loyalty cards on your customers' phones: stamps, points, prepaid balance or memberships. No app to download. Set up in two minutes, print your poster, start stamping today.</p>
<div class="ctas"><a class="btn" href="/start">Create your card free</a><a class="btn ghost" href="/card-types">See the 7 card types</a></div>
<div class="ticks"><span>${ic('check',18)}No app for customers</span><span>${ic('check',18)}No payment details</span><span>${ic('check',18)}Works on any phone</span></div></div>
<div class="stage" id="stage"><div class="behind b1">${card('prepaid')}</div><div class="behind b2">${card('levels')}</div>
<div class="front" data-star='${glyph('cake',18)}' data-gift='${ic('gift',16)}'>${card('stamp',{filled:6})}</div>
<div class="toast" role="status" aria-live="polite"><span class="ap" style="width:30px;height:30px;border-radius:9px;background:var(--acc);color:var(--on-acc);display:grid;place-items:center">${ic('check',18)}</span><div><b>Stamp added</b><span>4 more for a free cake slice</span></div></div>
<p class="hint">${ic('arrow-up-right',16)}Tap the card to give a stamp</p></div></div></section>

<section class="sec sand"><div class="w"><h2>A card for every kind of regular.</h2><p class="lead">Pick the card that fits how your customers buy. You can change it later.</p>
<div class="types" role="group" aria-label="Card types">${CARD_ORDER.map((k,i)=>`<button type="button" data-type="${k}" aria-pressed="${!i}">${ic(T[k].icon,18)}${T[k].t}</button>`).join('')}</div>
${CARD_ORDER.map((k,i)=>`<div class="typeview" data-type="${k}"${i?' hidden':''}>${card(k)}<div><h3>${T[k].t}</h3><p class="lead" style="margin-top:8px">${T[k].ex}</p><ul class="clean" style="margin-top:18px">${TYPEDETAIL[k].how.map(tick).join('')}</ul><p style="margin-top:18px"><a href="/card-types/${k}" style="font-weight:700;color:var(--acc)">How the ${T[k].t.toLowerCase()} works</a></p></div></div>`).join('')}
</div></section>

<section class="sec dark"><div class="w"><h2 style="max-width:16ch">From your counter to their phone.</h2>
<div class="steps">${[['Print your poster','Your QR code, reward and colours on an A4 poster or table card.'],['They scan and join','Name and phone or email. No app, no password.'],['They collect','They scan your QR and you approve, or your staff scan their card. Both work.'],['They come back','The reward is ready on their phone. They come in to get it.']].map((s,i)=>`<div><span class="n">Step ${i+1}</span><h3>${s[0]}</h3><p class="mu">${s[1]}</p></div>`).join('')}</div></div></section>

<section class="sec"><div class="w split"><div><h2>Your next offer, on their lock screen.</h2><p class="lead">Customers who allow notifications hear from you when it matters: a reward is ready, a stamp is about to expire, or you have an offer for people you have not seen in a while.</p>
<ul class="clean" style="margin-top:22px">${['Send to everyone, or only to quiet customers','Quiet hours and a weekly limit are built in','No SMS costs'].map(tick).join('')}</ul><p style="margin-top:22px"><a href="/features/notifications" style="font-weight:700;color:var(--acc)">How notifications work</a></p></div>
${lock('Butter Lane Bakery','Missed you, Riya! 2 stamps to go. Come by this weekend for your free slice.')}</div></section>

<section class="sec sand"><div class="w"><h2>Everything a busy counter needs.</h2>
<div class="rows">${FEATURES.map(f=>`<a href="/features/${f.slug}"><span class="ti">${ic(f.icon,24)}</span><div><h3>${f.name}</h3><p>${f.p}</p></div>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>

<section class="sec"><div class="w"><h2>Questions, answered.</h2><div class="faq">${[
 ['Do my customers need to download an app?','No. The card opens in the phone\'s browser from your QR code or link. Customers can add it to their home screen in one tap.'],
 ['How do stamps get added?','Two ways, and you can use both. The customer scans your QR at the counter and you approve it, or your staff scan the customer\'s card or type their phone number.'],
 ['Can my staff use it without my password?','Yes. Add staff logins. Staff can only use the counter: give stamps, approve scans and give rewards.'],
 ['What if a customer has no smartphone?','Your staff can find them by phone number at the counter and give the stamp. Their card works the same way.'],
 ['Does it work with Google Wallet?','Google Wallet cards are coming. Today every customer gets a web card that works on any phone.'],
 ['Can I move my paper customers over?','Yes. Add them one by one or import a list from Excel with their current stamps.']].map(([q,a])=>`<details><summary>${q}${ic('plus',22)}</summary><p>${a}</p></details>`).join('')}</div></div></section>
${band()}`);

// pricing
const {PLAN_INFO,PLAN_CMP,TRIAL_DAYS}=require('../public/plans.js');
// prices come from the database (admin → Plan prices) through /api/plans, filled in by site.js; the page works without them
page('/pricing',{title:'Pricing | Stampwise',desc:`Simple plans for small shops. Try Growth free for ${TRIAL_DAYS} days, no payment details.`},`
<section class="hero"><div class="w" style="text-align:center"><h1>Simple plans. Start free.</h1><p class="lead" style="margin:16px auto 0">Try Growth free for ${TRIAL_DAYS} days. No payment details. After the trial, Starter stays free while we are in early access.</p>
<div class="cur" role="group" aria-label="Show prices for"><button data-g="IN" aria-pressed="true">India (₹)</button><button data-g="INTL" aria-pressed="false">Other countries ($)</button></div>
<div class="plans" style="text-align:left">${PLAN_INFO.map(p=>`<div class="plan${p.hot?' hot':''}">${p.hot?'<span class="tag">Most picked</span>':''}<h3>${p.name}</h3><p class="mu sm">${p.sub}</p><div class="pr" data-plan="${p.key}">&nbsp;<small></small></div><ul class="clean">${p.feat.map(tick).join('')}</ul><a class="btn${p.hot?'':' ghost'}" href="/start">Start free</a></div>`).join('')}</div>
<p class="mu xs" style="margin-top:16px">Prices per month, before tax. Cancel any time.</p></div></section>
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
<section class="hero"><div class="w"><h1>Built for a busy counter.</h1><p class="lead">Everything you need to bring customers back, and nothing you have to learn twice.</p><div class="rows">${FEATURES.map(f=>`<a href="/features/${f.slug}"><span class="ti">${ic(f.icon,24)}</span><div><h3>${f.name}</h3><p>${f.p}</p></div>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);
for(const f of FEATURES)page('/features/'+f.slug,{title:`${f.name} | Stampwise`,desc:f.p},`
<section class="hero"><div class="w split"><div>${crumbs([['/features','Features'],[null,f.name]])}<h1 style="font-size:clamp(36px,5vw,56px)">${f.h}</h1><p class="lead">${f.p}</p><ul class="clean" style="margin-top:22px">${f.pts.map(tick).join('')}</ul><div style="margin-top:26px"><a class="btn" href="/start">Start free</a></div></div>
<div>${f.slug==='notifications'?lock('Butter Lane Bakery','2 stamps to go, Riya. Come by for your free slice!'):`<div style="display:grid;place-items:center">${card(f.slug==='referrals'?'stamp':f.slug==='locations'?'membership':f.slug==='customers'?'levels':'prepaid')}</div>`}</div></div></section>
<section class="sec sand"><div class="w"><h2>More ways to bring them back</h2><div class="rows">${FEATURES.filter(x=>x!==f).slice(0,4).map(x=>`<a href="/features/${x.slug}"><span class="ti">${ic(x.icon,24)}</span><div><h3>${x.name}</h3><p>${x.p}</p></div>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);

// for your business
page('/for',{title:'Loyalty cards for your kind of shop | Stampwise',desc:'Card ideas for cafés, bakeries, salons, restaurants, gyms, shops and laundries.'},`
<section class="hero"><div class="w"><h1>Ideas for your kind of shop.</h1><div class="rows">${FOR.map(f=>`<a href="/for/${f.slug}"><span class="ti">${ic('building-store',24)}</span><div><h3>${f.name}</h3><p>${f.h}</p></div>${ic('chevron-right',22)}</a>`).join('')}</div></div></section>${band()}`);
for(const f of FOR)page('/for/'+f.slug,{title:`Loyalty cards for ${f.name.toLowerCase()} | Stampwise`,desc:`${f.h} Three card ideas that work for ${f.name.toLowerCase()}.`},`
<section class="hero"><div class="w">${crumbs([['/for','For your business'],[null,f.name]])}<h1 style="max-width:18ch">${f.h}</h1><p class="lead">Three card ideas that work for ${f.name.toLowerCase()}:</p>
<div class="grid g3" style="margin-top:34px">${f.types.map(([k,t])=>`<a class="tc" href="/start?type=${k}">${card(k)}<h3>${t}</h3><p>${T[k].t}</p><span class="more">Make this card</span></a>`).join('')}</div>
<div class="box" style="margin-top:30px;display:flex;gap:14px;align-items:flex-start">${ic('info-circle',24)}<p><b>Tip:</b> ${f.tip}</p></div></div></section>
<section class="sec dark"><div class="w"><h2>Set up in three steps</h2><div class="steps">${['Design your card in the studio','Print your poster','Stamp at the counter'].map((t,i)=>`<div><span class="n">Step ${i+1}</span><h3>${t}</h3></div>`).join('')}</div></div></section>${band()}`);

// blog
page('/blog',{title:'Blog: loyalty ideas for small shops | Stampwise',desc:'Practical ideas to bring customers back: rewards, reviews, offers and loyalty cards for small shops.'},`
<section class="hero"><div class="w"><h1>Small ideas for stronger regulars.</h1><p class="lead">Practical guides for café, salon and shop owners.</p>
<div class="posts">${POSTS.map(p=>`<a class="post" href="/blog/${p.slug}"><div class="cv" style="background:${p.color}">${card(p.k)}</div><span class="mu xs">${p.cat}, ${p.read} min read</span><h3>${p.t}</h3><p class="mu sm">${p.d}</p></a>`).join('')}</div></div></section>${band()}`);
for(const p of POSTS){const toc=[...p.body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)];
page('/blog/'+p.slug,{title:`${p.t} | Stampwise`,desc:p.d,extra:`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:p.t,description:p.d,datePublished:'2026-12-10',author:{'@type':'Organization',name:'Stampwise'}})}</script>`},`
<section class="sec" style="padding-top:40px"><article class="art">${crumbs([['/blog','Blog'],[null,p.cat]])}<h1>${p.t}</h1><p class="mu sm">${p.read} min read · 10 December 2026</p>
${toc.length?`<nav class="toc" aria-label="In this article"><b>In this article</b>${toc.map(m=>`<a href="#${m[1]}">${m[2]}</a>`).join('')}</nav>`:''}${p.body}
<div class="cta"><h2 style="margin:0;font-size:28px">Make your own card in two minutes.</h2><p>Free to start, no payment details.</p><a class="btn lt" href="/start" style="margin-top:16px">Create your card</a></div></article></section>`)}

// help
const HELP=[['Get started','rocket',[['How do I create my card?','Open the studio from "Start free". Pick a card type, your colours and the reward, then create your account. Your card and poster are ready at once.'],['How do customers join?','They scan the QR code on your poster, or open your link. They type their name and phone or email. No app needed.'],['How do I add my staff?','In your dashboard open Team, then Add staff. Each person gets their own login and can only use the counter.']]],
 ['At the counter','scan',[['How do I give a stamp?','Open the counter. Scan the customer\'s QR, or search their name or phone, then tap Add a stamp.'],['A customer scanned my QR. What now?','Their scan waits for you on the counter screen and the dashboard. Tap Approve to give the stamp.'],['How do I give a reward?','When a reward is ready the counter shows it. Tap Redeem. Customers can also show their reward code.'],['I gave a stamp by mistake','Tap Undo within 10 seconds. Later, open the customer and undo it from their history (up to 7 days).']]],
 ['Bring them back','bell',[['How do I send a notification?','Open Notifications, write your message, pick who receives it and send. Only customers who allowed notifications receive it.'],['How do referrals work?','Each customer gets an invite link. When a friend joins and visits, the customer gets the bonus stamps you set.'],['How do I get more Google reviews?','Paste your Google review link in Settings. Customers see a review button on their card after a visit.']]],
 ['Your account','settings',[['How do I change my card?','Open Cards & QR, then Customize. Members see the changes as soon as you save.'],['Can I pause the programme?','Yes. In Settings turn on Pause. Stamps and rewards stop until you resume.'],['How do I change my password?','Open Settings, then Account. You can also sign out of every other device there.']]]];
page('/help',{title:'Help centre | Stampwise',desc:'Answers for shop owners and staff: creating your card, the counter, notifications and your account.'},`
<section class="hero"><div class="w"><h1>How can we help?</h1><label class="search">${ic('search',22)}<input id="hq" type="search" placeholder="Search, for example: undo a stamp" aria-label="Search help"></label>
<div class="grid g2" style="margin-top:40px;gap:36px 48px">${HELP.map(([h,i,qs])=>`<section class="hgroup"><h3>${ic(i,24)}${h}</h3><div style="margin-top:8px;border-top:1px solid var(--line)">${qs.map(([q,a])=>`<details><summary>${q}${ic('chevron-down',20)}</summary><p>${a}</p></details>`).join('')}</div></section>`).join('')}</div>
<div class="box" style="margin-top:44px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h3>Still stuck?</h3><p class="mu">Message us on WhatsApp. A real person answers.</p></div><a class="btn" href="https://wa.me/${process.env.SUPPORT_WHATSAPP||''}" rel="noopener">${ic('brand-whatsapp',20)}WhatsApp us</a></div></div></section>`);

/* ---------- write ---------- */
let n=0;for(const p of pages){const f=p.url==='/'?'index.html':p.url.slice(1)+'.html',full=path.join(OUT,f);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,p.html);n++}
fs.writeFileSync(path.join(OUT,'site.css'),fs.readFileSync(path.join(__dirname,'site.css'),'utf8')+'\n/* cards (from cards.js) */'+CARD_CSS);
fs.copyFileSync(path.join(__dirname,'site.js'),path.join(OUT,'site.js'));
fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p=>`<url><loc>${SITE}${p.url}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nDisallow: /api/\nDisallow: /shop\nDisallow: /counter\nDisallow: /card\nDisallow: /s/\nSitemap: ${SITE}/sitemap.xml\n`);
console.log('built',n,'pages');
