require('dotenv').config();
const express=require('express'),{Pool}=require('pg'),crypto=require('crypto'),path=require('path');
/* Built for free tiers (Vercel Hobby + Neon Free): no background timers, no open connections, no per-request session lookup,
   lists sync only what changed, stats come from a per-day rollup table. Runs the same on any Node host (see server.js). */
const PROD=process.env.NODE_ENV==='production'||!!process.env.VERCEL;
// small pool + short idle timeout: serverless instances stay cheap and Neon can scale to zero
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:+process.env.DB_POOL_MAX||4,idleTimeoutMillis:1e4,
  connectionTimeoutMillis:6e3,query_timeout:8e3}); // a dead connection after Vercel thaws the function fails fast instead of hanging until the 10 s kill
pool.on('error',e=>console.error('db idle client error:',e.message)); // Neon closing an idle connection must not crash the app
const app=express();app.locals.pool=pool;
app.disable('x-powered-by');
app.set('trust proxy',+(process.env.TRUST_PROXY??1)); // proxies in front of the app; wrong value = limits see the wrong IP
app.use(express.json({limit:'1mb',verify:(req,res,buf)=>{if(req.url.startsWith('/api/paddle/'))req.raw=buf}}));
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://www.googletagmanager.com https://*.paddle.com; style-src 'self' 'unsafe-inline' https://*.paddle.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://*.tile.openstreetmap.org https://*.paddle.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.paddle.com; frame-src https://www.openstreetmap.org https://*.paddle.com; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
app.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':CSP,'Permissions-Policy':'camera=(self), microphone=(), geolocation=(self)'});
  if(PROD)r.set('Strict-Transport-Security','max-age=31536000');n()});

const q=(s,p)=>pool.query(s,p).then(r=>r.rows), one=async(s,p)=>(await q(s,p))[0];
const err=(status,message,code)=>Object.assign(new Error(message),{status,code});
const h=fn=>(req,res,next)=>fn(req,res,next).catch(next);
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
const {COUNTRIES,normPhone}=require('./public/countries.js');const {roundUp,TRIAL_DAYS}=require('./public/plans.js'); // normPhone(text, shop country) → '+<code><number>' or null
// "today" in the shop's own time zone. sh = the SQL parameter holding the shop id (written here, never user input)
const TZ=sh=>`(select timezone from shops where id=${sh})`,DAY=sh=>`(now() at time zone ${TZ(sh)})::date`,
  TODAY=sh=>`(date_trunc('day',now() at time zone ${TZ(sh)}) at time zone ${TZ(sh)})`;

/* ---- rate limits ----
   limit(): in memory, per instance, free. Good enough for cheap endpoints (a serverless instance is reused for many requests).
   dbLimit(): shared by all instances, one tiny upsert. Only on rare, sensitive actions (login, signup, password reset). */
const hits=new Map();
const ipKey=ip=>ip&&ip.includes(':')&&!ip.startsWith('::ffff:')?ip.split(':').slice(0,4).join(':'):ip; // IPv6: one /64 = one user
const limit=(name,n,ms,key=req=>ipKey(req.ip))=>(req,res,next)=>{
  const now=Date.now();if(hits.size>5e3)for(const[k,e]of hits)if(e.reset<now)hits.delete(k); // lazy sweep, no timer
  const k=name+':'+key(req);let e=hits.get(k);if(!e||e.reset<now)hits.set(k,e={c:0,reset:now+ms});
  ++e.c>n?res.status(429).json({error:'Too many attempts. Try again in a few minutes.'}):next();
};
const bump=async(k,n,secs)=>{
  const r=await one(`insert into rate_limits values($1,1,now()+make_interval(secs=>$2)) on conflict(k) do update set
    n=case when rate_limits.reset_at<now() then 1 else rate_limits.n+1 end,reset_at=case when rate_limits.reset_at<now() then excluded.reset_at else rate_limits.reset_at end returning n`,[k,secs]);
  if(r.n>n)throw err(429,'Too many attempts. Try again in a few minutes.');
};
const dbLimit=(name,n,secs,key=req=>ipKey(req.ip))=>h(async(req,res,next)=>{await bump(name+':'+key(req),n,secs);next()});

/* ---- sessions: signed cookies, no sessions table ----
   cookie = id.token_ver.issued_at.signature. Verified with a hash, no database. Once an hour the account is re-checked
   (still active? token_ver unchanged?) and the cookie is re-issued, so "log out all devices", suspend and block apply within an hour. */
const SECRET=process.env.SESSION_SECRET||sha('stampwise:'+process.env.DATABASE_URL);
if(PROD&&!process.env.SESSION_SECRET)console.warn('SESSION_SECRET is not set: sessions are signed with a key derived from DATABASE_URL (changing the DB password logs everyone out)');
const CK={customer:'sid_c',shop:'sid_s',staff:'sid_t'},RECHECK=3600,
  TBL={customer:'customers',shop:'shops',staff:"(select st.id,st.token_ver,case when st.disabled or s.status<>'active' then 'off' else 'active' end status from shop_staff st join shops s on s.id=st.shop_id) t"};
const sign=s=>crypto.createHmac('sha256',SECRET).update(s).digest('base64url');
const issue=(res,role,id,ver)=>{const v=`${id}.${ver}.${Math.floor(Date.now()/1e3)}`;res.append('Set-Cookie',`${CK[role]}=${v}.${sign(role+v)}; HttpOnly; Path=/; Max-Age=31536000; SameSite=Lax${PROD?'; Secure':''}`)};
const clear=(res,role)=>res.append('Set-Cookie',`${CK[role]}=; Path=/; Max-Age=0`);
const cookie=(req,n)=>((req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(n+'='))||'').slice(n.length+1);
async function whoIs(req,res,role){
  const raw=cookie(req,CK[role]),i=raw.lastIndexOf('.');if(i<1)return null;
  const v=raw.slice(0,i),m=Buffer.from(raw.slice(i+1)),x=Buffer.from(sign(role+v));
  if(m.length!==x.length||!crypto.timingSafeEqual(m,x))return null;
  const[id,ver,iat]=v.split('.').map(Number),age=Date.now()/1e3-iat;if(!(id>0)||age>365*86400)return null;
  // staff are checked on every request: the owner turning their access off (or changing their password) works at once
  if(age>RECHECK||role==='staff'){const a=await one(`select token_ver,status from ${TBL[role]} where id=$1`,[id]);if(!a||a.token_ver!==ver||a.status!=='active')return null;if(age>RECHECK)issue(res,role,id,ver)}
  return id;
}
const auth=role=>h(async(req,res,next)=>{const id=await whoIs(req,res,role);if(!id){clear(res,role);return res.status(401).json({error:'Please sign in'})}req.uid=id;next()});
const startSession=(res,role,a)=>issue(res,role,a.id,a.token_ver);

/* ---- email: Brevo's HTTP API (set BREVO_API_KEY and MAIL_FROM). Without a key, local runs print the email instead ---- */
const BRAND=process.env.BRAND||'Stampwise';
// Terms + Data Processing Agreement version a shop must accept (clickwrap). Bump it in legal.json for a material change
const LEGAL_VER=require('./legal.json').version;
const agree=(req,id,method)=>q(`with s as(update shops set agreed_ver=$2 where id=$1 returning id,name,email)
  insert into shop_agreements(shop_id,shop_name,shop_email,version,method,ip,user_agent) select id,name,email,$2,$3,$4,$5 from s`,
  [id,LEGAL_VER,method,req.ip||null,String(req.get('user-agent')||'').slice(0,300)]);
async function sendMail(to,subject,text){
  if(!process.env.BREVO_API_KEY){if(PROD)throw err(503,'Email is not set up yet. Please email support@bunkwise.in.');console.log(`\n[email to ${to}] ${subject}\n${text}\n`);return}
  const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(7000),
    headers:{'api-key':process.env.BREVO_API_KEY,'content-type':'application/json',accept:'application/json'},
    body:JSON.stringify({sender:{name:BRAND,email:process.env.MAIL_FROM},to:[{email:to}],subject,textContent:text})}).catch(e=>({ok:false,status:0,text:async()=>e.message}));
  if(!r.ok){console.error('brevo',r.status,(await r.text().catch(()=>'')).slice(0,300));throw err(502,'Could not send the email. Please try again in a minute.')}
}
/* ---- one-time codes by email: a 6-digit code (or a long secret for reset links). Only a hash is stored; the row id is the
   "ticket" the browser keeps. 15 minutes (reset links 30), 3 tries, single use.
   Email limits (Brevo free = 300 a day): one email per address per 30s, 5 per address an hour, 20 per IP a day, MAIL_DAILY_CAP in all.
   Fake or throwaway addresses (test@…, example.com, mailinator…) and domains without mail servers are refused before sending. ---- */
const mask=e=>e.replace(/^(.)[^@]*(@.*)$/,'$1•••$2');
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WAIT=30,DAY_CAP=+process.env.MAIL_DAILY_CAP||250;
const FAKE_DOM=/(^|\.)(example\.(com|net|org)|test\.com|test|invalid|localhost|example|local|mailinator\.com|yopmail\.com|guerrillamail\.[a-z]+|sharklasers\.com|10minutemail\.[a-z]+|temp-?mail\.[a-z]+|tempmail[a-z]*\.[a-z]+|throwawaymail\.com|trashmail\.[a-z]+|maildrop\.cc|dispostable\.com|getnada\.com|fakeinbox\.com|mailnesia\.com|mohmal\.com|emailondeck\.com|guerrillamailblock\.com|grr\.la|spam4\.me|mintemail\.com|mytemp\.email|tempail\.com|tempinbox\.com|tempr\.email|discard\.email|discardmail\.com|spamgourmet\.com|mailcatch\.com|mailpoof\.com|moakt\.com|emailfake\.com|fakemail\.net|burnermail\.io|33mail\.com|inboxkitten\.com|getairmail\.com|dropmail\.me|minuteinbox\.com|tmail\.ws|tmpmail\.(org|net)|mail\.tm|mail\.gw|1secmail\.(com|org|net)|harakirimail\.com|mailsac\.com|spambox\.us|trbvm\.com|byom\.de|anonbox\.net|jetable\.org|yopmail\.(fr|net)|cool\.fr\.nf|nospam\.ze\.tc|mvrht\.(com|net)|email-?temp\.[a-z]+|temp-?inbox\.[a-z]+|throwaway[a-z]*\.[a-z]+|disposable[a-z]*\.[a-z]+)$/,
  FAKE_USER=/^(test\d*|testing\d*|tester\d*|testuser\d*|test[._-]?test|asdf+\d*|asd+|qwerty\d*|qwe+|fake\d*|abc\d*|abcd\d*|abcdef\d*|xyz\d*|a+|aa+|[a-z]|example|sample|demo\d*|dummy\d*|none|null|nil|na|noreply|no-reply|donotreply|nobody|spam|junk|temp|user\d*|admin|1+|12+3*4*5*6*|123456\d*|aaa+|xxx+|foo|bar|foobar)$/i;
async function realEmail(e){
  const[u,d]=e.split('@');if(!EMAIL.test(e)||FAKE_DOM.test(d)||FAKE_USER.test(u))throw err(400,'Use your real email address.','BAD_EMAIL');
  // no mail servers = the code can never arrive. Only a clear "no" blocks; a slow or failed lookup lets it through
  const mx=await Promise.race([require('dns').promises.resolveMx(d).catch(x=>x.code==='ENOTFOUND'||x.code==='ENODATA'?[]:null),new Promise(r=>setTimeout(r,2500,null))]);
  if(mx&&!mx.some(m=>m.exchange))throw err(400,`${d} cannot receive email. Check the spelling.`,'BAD_EMAIL');
}
async function sendCode(purpose,subject,to,{newEmail=null,mins=15,secret,subjectLine,body,ip}){
  await realEmail(to);
  const wait=await one(`select ceil(extract(epoch from reset_at-now()))::int s from rate_limits where k=$1 and reset_at>now()`,['mail-wait:'+to]);
  if(wait)throw err(429,`Wait ${wait.s} seconds before asking for a new code.`,'COOLDOWN');
  await bump('mail:'+to,5,3600);
  if(ip)await bump('mail-ip:'+ipKey(ip),20,86400);
  await bump('mail-day',DAY_CAP,86400).catch(()=>{throw err(503,'We cannot send more emails today. Please try again tomorrow or email support@bunkwise.in.','MAIL_FAILED')});
  await bump('mail-wait:'+to,1,WAIT);
  const id=crypto.randomBytes(18).toString('base64url'),code=secret||String(crypto.randomInt(100000,1000000));
  await q(`insert into email_codes(id,purpose,subject_id,email,code_hash,expires_at) values($1,$2,$3,$4,$5,now()+make_interval(mins=>$6))`,[id,purpose,subject,newEmail,sha(SECRET+code),mins]);
  try{await sendMail(to,subjectLine||`${code} is your ${BRAND} code`,body?body(code,id):`Your ${BRAND} code is ${code}\n\nIt works for ${mins} minutes. If you did not ask for it, ignore this email.`)}
  catch(e){await q('delete from email_codes where id=$1',[id]);await q('delete from rate_limits where k=$1',['mail-wait:'+to]);
    throw err(e.status||502,'We could not send the email. Check the address, try again in a minute, or email support@bunkwise.in.','MAIL_FAILED')}
  return {ticket:id,sent_to:mask(to),expires_at:new Date(Date.now()+mins*6e4).toISOString(),resend_in:WAIT};
}
async function useCode(ticket,code,purpose){
  const r=await one(`update email_codes set tries=tries+1 where id=$1 and purpose=$2 and used_at is null and expires_at>now() and tries<3 returning *`,[String(ticket||'').slice(0,64),purpose]);
  if(!r)throw err(400,'This code has expired. Ask for a new one.','CODE_EXPIRED');
  const a=Buffer.from(r.code_hash),b=Buffer.from(sha(SECRET+String(code||'').trim()));
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))throw err(400,r.tries>=3?'Too many wrong codes. Ask for a new one.':`That code is not right. ${3-r.tries} ${3-r.tries===1?'try':'tries'} left.`,r.tries>=3?'CODE_EXPIRED':undefined);
  if(!await one('update email_codes set used_at=now() where id=$1 and used_at is null returning 1',[r.id]))throw err(400,'This code was already used.','CODE_EXPIRED');
  return r;
}

/* ---- web push (optional: set VAPID keys). Tells the shop's devices about a new request; the dashboard then syncs. ---- */
const webpush=process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY?require('web-push'):null;
if(webpush)webpush.setVapidDetails(process.env.VAPID_SUBJECT||process.env.BASE_URL||'https://loyalty.bunkwise.in',process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
// only real browser push services: the server POSTs to this URL, so anything else would let a shop make us call arbitrary hosts
const PUSH_HOST=/^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//i;
async function notifyShop(shopId,payload){
  if(!webpush)return;const subs=await q('select endpoint,p256dh,auth from push_subs where shop_id=$1',[shopId]);
  await Promise.all(subs.map(s=>webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},JSON.stringify(payload),{TTL:900,timeout:4000,urgency:'high'})
    .catch(e=>(e.statusCode===404||e.statusCode===410)&&q('delete from push_subs where endpoint=$1',[s.endpoint]))));
}

/* ================= CUSTOMER ================= */
/* the customer's own QR (shown on their card): the shop scans it to give a stamp. Signed so nobody can make one for another id */
const custQr=id=>`SWC1.${id}.${crypto.createHmac('sha256',SECRET).update('cqr:'+id).digest('base64url').slice(0,12)}`;
const custFromQr=async t=>{const m=String(t||'').trim().match(/^SWC1\.([1-9]\d{0,8})\.[\w-]{12}$/),e=m&&custQr(+m[1]);
  if(!m||e.length!==m[0].length||!crypto.timingSafeEqual(Buffer.from(e),Buffer.from(m[0])))throw err(400,'This is not a customer card QR. Ask the customer to open their card and show "My QR".');
  return one('select id,name,status,birthday is not null bday from customers where id=$1',[+m[1]])};
// pg gives a date column as local midnight: read its local parts, never toISOString (that shifts a day east of UTC)
const ymd=d=>!d?null:d instanceof Date?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:String(d).slice(0,10);
const pubC=c=>({id:c.id,name:c.name,phone:c.phone,email:c.email,marketing_ok:c.marketing_ok,since:c.created_at,birthday:ymd(c.birthday),
  // a changed birthday can be changed again a year later
  bday_next:c.birthday_changed_at?new Date(new Date(c.birthday_changed_at).getTime()+365*864e5).toISOString():null});
const C=auth('customer');
const cleanName=s=>String(s||'').trim().replace(/\s+/g,' ').slice(0,60);
const cleanEmail=s=>String(s||'').trim().toLowerCase().slice(0,200);
const custEmail=v=>{const e=cleanEmail(v);if(e&&!EMAIL.test(e))throw err(400,'Enter a valid email');return e||null};
// a real calendar date (no 31 Feb) for someone aged 5 to 110
const birthday=v=>{if(!v)return null;v=String(v);const d=new Date(v+'T00:00:00Z'),age=(Date.now()-d)/315576e5;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(d)||d.toISOString().slice(0,10)!==v||age<5||age>110)throw err(400,'Enter a valid birthday');return v};
/* Join (join:true) or sign in, with an email and/or a phone number (sent as +<code><number>). Customers never get a code:
   a card only pays out after a purchase at the counter, so opening someone else's card gains nothing the shop doesn't see.
   ponytail: no proof of email ownership; fake and throwaway emails are refused (realEmail) and sign-ins are rate-limited per IP */
app.post('/api/auth/login',dbLimit('login',20,600),h(async(req,res)=>{
  const b=req.body||{},email=custEmail(b.email),rawP=String(b.phone||'').trim(),phone=rawP?normPhone(rawP):null,name=cleanName(b.name);
  if(rawP&&!phone)throw err(400,'Enter a valid mobile number, with its country code');
  if(!email&&!phone)throw err(400,'Enter your email or mobile number');
  let c=(email&&await one('select * from customers where email=$1',[email]))||(phone&&await one('select * from customers where phone=$1',[phone]));
  if(c){
    if(c.status!=='active')throw err(403,'This account is blocked. Contact the shop.');
    startSession(res,'customer',c);return res.json({customer:pubC(c)});
  }
  if(b.join!==true)throw err(404,'No card found with that. Tap "New customer" to join.','NOT_FOUND');
  if(name.length<2)throw err(400,'Add your name to create your card','NAME_REQUIRED');
  if(b.terms!==true)throw err(400,'Please accept the terms and privacy policy');
  if(email)await realEmail(email);
  c=await one('insert into customers(phone,email,name,birthday,birthday_set_at,birthday_by,marketing_ok,terms_at) values($1,$2,$3,$4::date,case when $4::date is not null then now() end,case when $4::date is not null then \'customer\' end,$5,now()) returning *',
    [phone,email,name,birthday(b.birthday),b.marketing===true]).catch(e=>{if(e.code==='23505')throw err(409,'That email or number was just registered. Please try again.');throw e});
  startSession(res,'customer',c);res.json({customer:pubC(c)});
}));
// add or change my email: no code (customers never get one), but fake and throwaway addresses are refused
app.post('/api/me/email',C,limit('cemail',10,36e5,req=>req.uid),h(async(req,res)=>{
  const e=custEmail(req.body.email);if(!e)throw err(400,'Enter your email');await realEmail(e);
  const c=await one('update customers set email=$2 where id=$1 returning *',[req.uid,e]).catch(x=>{if(x.code==='23505')throw err(409,'This email is already used by another account');throw x});
  res.json({customer:pubC(c)});
}));
// a new name must reach every shop's synced list, so the cards are touched too
const renameCustomer=(id,name)=>one('with k as(update cards set updated_at=now() where customer_id=$1) update customers set name=$2 where id=$1 returning *',[id,name]);
app.post('/api/auth/logout',(req,res)=>{clear(res,'customer');res.json({ok:true})});
/* customer notifications: the phone's push subscription (max 5 phones). Shop messages only reach customers who also agreed to offers */
const pushOk=b=>{const e=String(b?.endpoint||''),k=b?.keys||{};return webpush&&e.length<=800&&PUSH_HOST.test(e)&&/^[\w-]{20,200}$/.test(k.p256dh||'')&&/^[\w-]{8,100}$/.test(k.auth||'')?[e,k.p256dh,k.auth]:null};
app.post('/api/me/push',C,limit('cpush',20,36e5,req=>req.uid),h(async(req,res)=>{const p=pushOk(req.body);if(!p)throw err(400,'Notifications are not available');
  await q(`with a as(insert into customer_push(endpoint,customer_id,p256dh,auth) values($1,$2,$3,$4) on conflict(endpoint) do update set customer_id=$2,p256dh=$3,auth=$4)
    delete from customer_push where customer_id=$2 and endpoint<>$1 and endpoint not in(select endpoint from customer_push where customer_id=$2 order by created_at desc limit 4)`,[p[0],req.uid,p[1],p[2]]);
  await q('update customers set marketing_ok=true where id=$1',[req.uid]);res.json({ok:true})}));
// turn notifications off on this phone (the browser subscription is dropped too)
app.delete('/api/me/push',C,h(async(req,res)=>{await q('delete from customer_push where customer_id=$1 and endpoint=$2',[req.uid,String(req.body?.endpoint||'')]);res.json({ok:true})}));
app.patch('/api/me',C,h(async(req,res)=>{
  // birthday: set any time; once set, changed at most once a year. The shop sees the old date and when it changed
  if('birthday' in req.body){const v=birthday(req.body.birthday);if(!v)throw err(400,'Enter your birthday');
    const c=await one(`update customers set birthday=$2::date,birthday_set_at=now(),birthday_by='customer',
        birthday_prev=case when birthday is null then birthday_prev else birthday end,birthday_changed_at=case when birthday is null then birthday_changed_at else now() end
      where id=$1 and birthday is distinct from $2::date and (birthday is null or birthday_changed_at is null or birthday_changed_at<now()-interval '365 days') returning *`,[req.uid,v]);
    if(!c){const o=await one('select * from customers where id=$1',[req.uid]);if(ymd(o.birthday)===v)return res.json({customer:pubC(o)});
      throw err(409,`You changed your birthday recently. You can change it again on ${new Date(pubC(o).bday_next).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}.`)}
    await q('update cards set updated_at=now() where customer_id=$1',[req.uid]); // reaches every shop's synced list
    return res.json({customer:pubC(c)})}
  if(typeof req.body.marketing==='boolean')return res.json({customer:pubC(await one('update customers set marketing_ok=$2 where id=$1 returning *',[req.uid,req.body.marketing]))});
  const name=cleanName(req.body.name);if(name.length<2)throw err(400,'Name is too short');res.json({customer:pubC(await renameCustomer(req.uid,name))})}));
// remove one card from my wallet (leave that shop): the card and its stamps go; rewards already given stay in the shop's history.
// Scanning the shop's QR again starts a new card
app.delete('/api/me/cards/:shop(\\d{1,9})',C,h(async(req,res)=>{
  const r=await one(`with a as(update stamp_requests set status='declined',decided_at=now() where customer_id=$1 and shop_id=$2 and status='pending')
    update cards set removed_at=now(),stamps=0,updated_at=now() where customer_id=$1 and shop_id=$2 and removed_at is null returning 1 ok`,[req.uid,+req.params.shop]);
  if(!r)throw err(404,'This card was already removed');res.json({ok:true})}));
// delete my account: name and number are erased; shops keep an anonymous record of rewards they gave
app.delete('/api/me',C,h(async(req,res)=>{
  await q(`with a as(update cards set removed_at=now(),updated_at=now() where customer_id=$1),
    b as(update stamp_requests set status='declined',decided_at=now() where customer_id=$1 and status='pending')
    update customers set status='deleted',phone=null,email=null,birthday=null,marketing_ok=false,name='Deleted customer',token_ver=token_ver+1 where id=$1`,[req.uid]);
  clear(res,'customer');res.json({ok:true});
}));
// a shop can be found by its link slug, its short code, or a pasted link
const findShop=async key=>{key=String(key||'').trim();const m=key.match(/\/s\/([^/?#\s]+)/);if(m)key=m[1];
  return key&&key.length<=60?one("select * from shops where (slug=lower($1) or code=upper($1)) and status='active'",[key]):null};
// public, cached at the CDN for 5 minutes: QR scans by logged-out visitors cost almost nothing
app.get('/api/shop-public/:key',limit('lookup',60,6e5),h(async(req,res)=>{
  const s=await findShop(req.params.key);if(!s)throw err(404,'This QR code or shop code is not valid');
  res.set('Cache-Control','public, max-age=300, s-maxage=300').json({id:s.id,name:s.name,slug:s.slug,paused:s.paused,logo_ver:s.logo_ver,country:s.country,card_type:s.card_type,card_cfg:s.card_cfg,card_head_color:s.card_head_color});
}));
// the visitor's country (from Vercel's edge), to pre-pick the phone country and currency
// visitor's country from the host's edge: Vercel, or AWS CloudFront (turn on the CloudFront-Viewer-Country header), or Cloudflare
app.get('/api/geo',(req,res)=>res.set('Cache-Control','private, no-store').json({country:String(req.headers['x-vercel-ip-country']||'').slice(0,2).toUpperCase()}));
// logos: immutable per version (?v=logo_ver), so browsers and the CDN fetch each one once
app.get('/api/logo/:id(\\d{1,9})',h(async(req,res)=>{
  const l=await one('select type,img from shop_logos where shop_id=$1',[+req.params.id]);if(!l)return res.status(404).end();
  res.set('Cache-Control','public, max-age=31536000, immutable').type(l.type).send(l.img);
}));

/* ---- spend levels ----
   A customer's level = the tier with the highest amount their total spend at the shop has reached (none = the lowest level).
   They see the "everyone" rewards plus those of their tier and every tier below it; when two levels put a reward on the
   same spot, the higher level's replaces the lower one. shop / spend are SQL expressions written here, never user input. */
const TMIN=w=>`coalesce((select min_spend from reward_tiers where id=${w}.tier_id),0)`;
const VISIBLE=(shop,spend,w='w')=>`${w}.shop_id=${shop} and ${w}.active and ${TMIN(w)}<=${spend}
  and not exists(select 1 from rewards w2 join reward_tiers t2 on t2.id=w2.tier_id where w2.shop_id=${shop} and w2.active
    and w2.stamps_required=${w}.stamps_required and t2.min_spend<=${spend} and t2.min_spend>${TMIN(w)})`;
const money=v=>{if(v==null||v==='')return 0;const n=Math.round(+v);if(!(n>=1&&n<=1e7))throw err(400,'Enter the amount as a whole number (1 to 10,000,000)');return n};
// ponytail: awaited (Vercel may freeze after the reply), so a slow push service adds up to 3 s to that one approval
async function pushCust(cid,shopId,title){if(!webpush)return;
  const[subs,s]=await Promise.all([q('select endpoint,p256dh,auth from customer_push where customer_id=$1',[cid]),one('select name from shops where id=$1',[shopId])]);
  const payload=JSON.stringify({t:'msg',title:s.name+': reward ready',body:(title?title+' is waiting for you.':'A reward is waiting for you.')+' Show your card at the counter.',url:'/card#card/'+shopId});
  await Promise.all(subs.map(p=>webpush.sendNotification({endpoint:p.endpoint,keys:{p256dh:p.p256dh,auth:p.auth}},payload,{TTL:86400,timeout:3000})
    .catch(e=>(e.statusCode===404||e.statusCode===410)&&q('delete from customer_push where endpoint=$1',[p.endpoint]))));
}
async function decide(id,shopId,ok,amt=0,by=null){
  // ONE statement: decide the request, log the bill (optional), add its stamps (1, or n for bonus stamps), give every reward reached
  // or passed this cycle (once each, for the customer's level AFTER this bill), stop at card_size (a full card stays full until its
  // reward is redeemed), update the card counters and today's stats. Bonus stamps (welcome, birthday) are not visits
  // spend rule (stamp cards, card_cfg.per>0): a visit with a logged bill earns 1 stamp per `per` spent (at least 1), in the shop's own currency
  const r=await one(`with r as(update stamp_requests q set status=$3,decided_at=now(),decided_by=$5,
      n=case when $4::int>0 and q.source in('scan','qr','phone') then greatest(q.n,$4::int/coalesce(nullif((select (card_cfg->>'per')::int from shops where id=$2 and card_type='stamp'),0),2147483647)) else q.n end,
      cycle=(select cycles from cards c where c.customer_id=q.customer_id and c.shop_id=$2)
      where id=$1 and shop_id=$2 and status='pending' returning customer_id,n,source in('scan','qr','phone') visit),
    s as(select card_size from shops where id=$2),
    k as(select k.stamps,k.cycles,k.spend+$4::int spend from cards k,r where k.customer_id=r.customer_id and k.shop_id=$2 and $3='approved'),
    cl as(insert into claims(reward_id,shop_id,customer_id,title,code,cycle,request_id)
      select w.id,$2,r.customer_id,w.title,lpad(floor(random()*10000)::int::text,4,'0'),k.cycles,$1
      from rewards w,r,k where ${VISIBLE('$2','k.spend')} and w.stamps_required<=k.stamps+r.n
      and not exists(select 1 from claims x where x.customer_id=r.customer_id and x.reward_id=w.id and x.cycle=k.cycles and x.status<>'void')
      -- moved up a level mid-card: a spot that already gave a reward on this card gives no second one
      and not exists(select 1 from claims x join rewards xr on xr.id=x.reward_id where x.customer_id=r.customer_id and x.shop_id=$2
        and x.cycle=k.cycles and x.status<>'void' and xr.stamps_required=w.stamps_required and xr.tier_id is distinct from w.tier_id) returning id,title,code),
    u as(update cards c set stamps=least(k.stamps+r.n,s.card_size),spend=k.spend,
      visits=c.visits+r.visit::int,last_visit=case when r.visit then now() else c.last_visit end,updated_at=now(),earned=c.earned+(select count(*) from cl)
      from r,k,s where c.customer_id=r.customer_id and c.shop_id=$2 returning c.stamps),
    p as(insert into purchases(shop_id,customer_id,amount,request_id) select $2,r.customer_id,$4,$1 from r,u where $4::int>0),
    d as(insert into shop_days(shop_id,day,stamps,earned,sales) select $2,${DAY("$2")},r.n,(select count(*) from cl),$4 from u,r
      on conflict(shop_id,day) do update set stamps=shop_days.stamps+excluded.stamps,earned=shop_days.earned+excluded.earned,sales=shop_days.sales+excluded.sales returning 1)
    select r.customer_id,r.visit,(select count(*) from cl)::int earned,(select coalesce(json_agg(cl),'[]') from cl) rewards,(select stamps from u) stamps,(select count(*) from d)::int d from r`,[id,shopId,ok?'approved':'declined',ok?amt:0,by]);
  if(!r)throw err(404,'This request was already handled');
  if(ok&&r.visit)await payReferral(shopId,r.customer_id);
  if(ok&&r.earned)await pushCust(r.customer_id,shopId,r.rewards[0]?.title);
  return r;
}
// a birthday reward or the shop's own gift: waits on the card for 14 days like a reward (redeemed with its code), then expires
const birthdayGift=(shopId,custId)=>q(`with c as(update cards set updated_at=now() where customer_id=$2 and shop_id=$1 returning cycles)
  insert into claims(reward_id,shop_id,customer_id,title,code,cycle,kind,expires_at)
  -- reward_id stays empty: the card's own reward at that spot is still given normally on this card
  select null::int,s.id,$2,left('Birthday gift: '||coalesce(case when s.bday_kind='reward' then w.title end,s.bday_text),120),
    lpad(floor(random()*10000)::int::text,4,'0'),c.cycles,'birthday',now()+interval '14 days'
  from shops s cross join c left join rewards w on w.id=s.bday_reward where s.id=$1 and (s.bday_kind='own' and s.bday_text is not null or w.id is not null)`,[shopId,custId])
  .then(()=>pushCust(custId,shopId,'Your birthday gift')).catch(e=>console.error('birthday gift:',e.message));
/* referrals: the customer's link is /s/<shop slug>?r=<code>. Signed, so nobody can claim to be another customer */
const custRef=id=>`${id.toString(36)}-${crypto.createHmac('sha256',SECRET).update('ref:'+id).digest('base64url').slice(0,8)}`;
const refId=t=>{const m=String(t||'').match(/^([0-9a-z]{1,7})-[\w-]{8}$/),id=m&&parseInt(m[1],36),e=id&&custRef(id);
  return e&&e.length===m[0].length&&crypto.timingSafeEqual(Buffer.from(e),Buffer.from(m[0]))?id:null};
// a new card at the shop, opened from a friend's link: remember who brought them (only if the shop runs referrals,
// the referrer has a card there and is under the shop's per-customer cap). Never fails the scan itself
const recordReferral=(s,friend,ref)=>{const by=refId(ref);if(!by||by===friend||!(s.referral_stamps>0))return;
  return q(`insert into referrals(shop_id,friend_id,referrer_id) select $1,$2,$3
    where exists(select 1 from cards where customer_id=$3 and shop_id=$1 and removed_at is null)
    and (select count(*) from referrals where shop_id=$1 and referrer_id=$3)<$4 on conflict do nothing`,[s.id,friend,by,s.referral_max])
    .catch(e=>console.error('referral:',e.message))};
// the friend's first approved visit pays the referrer once (bonus stamps are not visits, so this cannot loop)
const payReferral=(shopId,friend)=>one(`update referrals f set rewarded_at=now() from shops s where f.shop_id=$1 and f.friend_id=$2 and f.rewarded_at is null and s.id=$1
    returning f.referrer_id,s.referral_stamps n`,[shopId,friend])
  .then(p=>p&&giveBonus(shopId,p.referrer_id,p.n,'referral')).catch(e=>console.error('referral pay:',e.message));
const MAX_PER_HOUR=2,MAX_PER_DAY=20,COOLDOWN_MIN=10;
// Limits are shop settings: one stamp a day (unless "more than one a day" is on) applies to every way of stamping;
// the anti-fraud limits (2 an hour, 20 a day, 10 minutes after a decline) apply to customer scans when fraud_limits is on.
const stampLimit=limit('stamp',30,6e5,req=>req.uid);
const NOT_BONUS="source in('scan','qr','phone')";
// bonus stamps (welcome, birthday): a request decided at once. Errors are logged, never shown: the visit itself must not fail
const giveBonus=(shopId,custId,n,source)=>n>0&&one('insert into stamp_requests(customer_id,shop_id,source,n) values($1,$2,$3,$4) returning id',[custId,shopId,source,n])
  .then(r=>decide(r.id,shopId,true)).catch(e=>console.error(source+' stamps:',e.message));
const stampy=s=>!s.card_type||s.card_type==='stamp';
async function requestStamp(uid,s,src='scan',ref=null){
  if(s.paused)return 'paused';
  // ONE statement: join the shop (creates the card), then the anti-fraud checks, then the request
  const r=await one(`with cu as(select status from customers where id=$1),
    c as(insert into cards(customer_id,shop_id) select $1,$2 from cu where status='active'
      on conflict(customer_id,shop_id) do update set removed_at=null,updated_at=now(),reviewed_cycle=case when cards.removed_at is not null then null else cards.reviewed_cycle end,
        -- a full card with no reward left to redeem (the shop has none) starts a new card
        stamps=case when cards.removed_at is null then 0 else cards.stamps end,cycles=cards.cycles+(cards.removed_at is null)::int
      where cards.removed_at is not null or (cards.stamps>=(select card_size from shops where id=$2)
        and not exists(select 1 from claims l where l.customer_id=$1 and l.shop_id=$2 and l.cycle=cards.cycles and l.status='earned'))
      returning (xmax=0) ins),
    nd as(insert into shop_days(shop_id,day,new_customers) select $2,${DAY("$2")},1 from c where ins on conflict(shop_id,day) do update set new_customers=shop_days.new_customers+1),
    chk as(select (select status from cu) cst,coalesce((select ins from c),false) joined,
      -- full card whose reward is still waiting: redeem first
      (exists(select 1 from cards k,shops s where s.id=$2 and k.customer_id=$1 and k.shop_id=$2 and k.stamps>=s.card_size) and not exists(select 1 from c)) "full",
      exists(select 1 from stamp_requests where customer_id=$1 and shop_id=$2 and status='pending' and source='scan') pending,
      ($3 and exists(select 1 from stamp_requests where customer_id=$1 and shop_id=$2 and status='approved' and ${NOT_BONUS} and decided_at>=${TODAY("$2")})) today,
      ($4 and exists(select 1 from stamp_requests where customer_id=$1 and shop_id=$2 and status='declined' and decided_at>now()-make_interval(mins=>${COOLDOWN_MIN}))) cooldown,
      ($4 and (select count(*) from stamp_requests where customer_id=$1 and shop_id=$2 and source='scan' and created_at>now()-interval '1 hour')>=${MAX_PER_HOUR}) hour_limit,
      ($4 and (select count(*) from stamp_requests where customer_id=$1 and source='scan' and created_at>now()-interval '1 day')>=${MAX_PER_DAY}) day_limit),
    ins as(insert into stamp_requests(customer_id,shop_id,source) select $1,$2,$5 from chk
      where cst='active' and $6 and not(pending or "full" or today or cooldown or hour_limit or day_limit) on conflict do nothing returning id)
    select chk.*,(select id from ins) id,(select id from stamp_requests where customer_id=$1 and shop_id=$2 and status='pending' and source='scan') pid from chk`,
    [uid,s.id,!s.multi_per_day,s.fraud_limits&&src==='scan',src,stampy(s)]);
  if(r.cst!=='active')throw err(403,'Your account is blocked.');
  if(!stampy(s))return src==='scan'?(r.joined?'joined':'member'):r; // other card types: the counter does the rest (POST .../tx)
  if(r.joined){await giveBonus(s.id,uid,s.welcome_stamps,'welcome');if(ref)await recordReferral(s,uid,ref)}
  if(src!=='scan')return r; // the shop gives it: the caller decides at once
  if(!r.id)return r.full?'full':r.today?'already_today':['cooldown','hour_limit','day_limit'].find(k=>r[k])||'pending';
  await notifyShop(s.id,{t:'pending'}).catch(e=>console.error('push:',e.message));return 'pending';
}
// hour limit: when the oldest of the last 2 scans turns an hour old, the customer may ask again
const scanReply=async(uid,s,st)=>({status:st,shop_id:s.id,...st==='hour_limit'&&await one(`select min(created_at)+interval '1 hour' retry_at from
  (select created_at from stamp_requests where customer_id=$1 and shop_id=$2 and source='scan' order by created_at desc limit ${MAX_PER_HOUR}) x`,[uid,s.id])});
app.post('/api/scan/:key',C,stampLimit,h(async(req,res)=>{
  const s=await findShop(req.params.key);if(!s)throw err(404,'This QR code or shop code is not valid');
  res.json(await scanReply(req.uid,s,await requestStamp(req.uid,s,'scan',req.body?.ref)));
}));
app.post('/api/cards/:shopId(\\d{1,9})/request',C,stampLimit,h(async(req,res)=>{
  const s=await one("select * from shops where id=$1 and status='active'",[+req.params.shopId]);if(!s)throw err(404,'Card not found');
  res.json(await scanReply(req.uid,s,await requestStamp(req.uid,s)));
}));
/* live updates for an open customer page: polled every 3 s while it is on screen. One small value that changes whenever
   anything on any of my cards changes (a stamp from either side, a decline, a redeem, an undo, a reward) */
const liveV=uid=>one(`select concat_ws('.',(select extract(epoch from max(updated_at)) from cards where customer_id=$1),
    (select extract(epoch from max(updated_at)) from claims where customer_id=$1),
    (select max(id)||':'||count(*) filter(where status='pending') from stamp_requests where customer_id=$1 and created_at>now()-interval '1 day'),
    (select string_agg(id::text||status,',') from stamp_requests where customer_id=$1 and created_at>now()-interval '1 day' and (status='pending' or decided_at>now()-interval '15 minutes'))) v`,[uid]).then(r=>r.v);
app.get('/api/me/live',C,h(async(req,res)=>res.set('Cache-Control','private, no-store').json({v:await liveV(req.uid)})));
// the Google review prompt: review = tapped "Review on Google" (quiet 14 days), later = "Not now" (7 days), done = "I have already reviewed" (quiet until a new card)
app.post('/api/cards/:shopId(\\d{1,9})/review',C,h(async(req,res)=>{const a=req.body?.act;if(!['review','later','done'].includes(a))throw err(400,'Unknown choice');
  await q(`update cards set ${a==='review'?'review_at=now()':a==='later'?'review_skip_at=now()':'reviewed_cycle=cycles'} where customer_id=$1 and shop_id=$2`,[req.uid,+req.params.shopId]);res.json({ok:true})}));
// polled every few seconds while a request is waiting (and only then): one indexed row
app.get('/api/cards/:shopId(\\d{1,9})/status',C,h(async(req,res)=>{
  res.json(await one(`select (select status from stamp_requests where customer_id=$1 and shop_id=$2 order by id desc limit 1) status,
    (select stamps from cards where customer_id=$1 and shop_id=$2) stamps`,[req.uid,+req.params.shopId]));
}));
app.get('/api/home',C,h(async(req,res)=>{
  const [me,cards,rw,claims,v]=await Promise.all([
    one('select * from customers where id=$1',[req.uid]),
    q(`select s.id shop_id,s.name,s.slug,s.phone,s.address,s.hours,s.card_size,s.stamp_icon,s.stamp_color,s.card_head_color,s.card_body_ver,s.stamp_img_ver,s.paused,s.review_url,s.instagram,s.whatsapp,s.logo_ver,k.stamps,k.visits,s.referral_stamps,s.card_type,s.card_cfg,s.lat,s.lng,k.balance::int balance,to_char(k.valid_until,'YYYY-MM-DD') valid_until,s.currency,
      (select count(*) from referrals f where f.shop_id=s.id and f.referrer_id=k.customer_id and f.rewarded_at is not null)::int friends,
      -- stamps are wiped after N months without a visit (shop setting): the card shows the date
      case when s.stamp_expiry_months is not null and k.stamps>0 then coalesce(k.last_visit,k.created_at)+make_interval(months=>s.stamp_expiry_months) end expires,
      -- the level's badge and rank (1 = lowest level above Regular) only: the spend itself never leaves the shop
      (select json_build_object('badge',t.badge,'rank',(select count(*) from reward_tiers t3 where t3.shop_id=s.id and t3.min_spend<=t.min_spend)) from reward_tiers t where t.shop_id=s.id and t.min_spend<=k.spend order by t.min_spend desc limit 1) tier,
      exists(select 1 from stamp_requests r where r.customer_id=k.customer_id and r.shop_id=s.id and r.status='pending') pending,
      -- got a stamp just now: today (shop's day), or the last hour when the shop allows more than one a day. The Request button hides
      exists(select 1 from stamp_requests r where r.customer_id=k.customer_id and r.shop_id=s.id and r.status='approved' and r.${NOT_BONUS}
        and case when s.multi_per_day then r.decided_at>now()-interval '1 hour' else (r.decided_at at time zone s.timezone)::date=(now() at time zone s.timezone)::date end) stamped,
      -- ask for a Google review now? not after "already reviewed" on this card, 14 days after "Review on Google", 7 days after "Not now"
      (s.review_url is not null and k.visits>=2 and k.reviewed_cycle is distinct from k.cycles and coalesce(k.review_at,'-infinity')<now()-interval '14 days'
        and coalesce(k.review_skip_at,'-infinity')<now()-interval '7 days') ask_review,
      -- rewards already redeemed on THIS card (current cycle): their stamp turns green
      array(select l.reward_id from claims l where l.customer_id=k.customer_id and l.shop_id=s.id and l.cycle=k.cycles and l.status='redeemed' and l.reward_id is not null) redeemed
      from cards k join shops s on s.id=k.shop_id where k.customer_id=$1 and k.removed_at is null and s.status='active' order by coalesce(k.last_visit,k.created_at) desc`,[req.uid]),
    q(`select w.shop_id,w.id,w.title,w.stamps_required,w.img_ver from cards k join rewards w on w.shop_id=k.shop_id
      where k.customer_id=$1 and k.removed_at is null and ${VISIBLE('k.shop_id','k.spend')} order by w.stamps_required`,[req.uid]),
    q("select id,reward_id,shop_id,title,code,kind,expires_at from claims where customer_id=$1 and status='earned' order by earned_at",[req.uid]),liveV(req.uid)]);
  if(!me||me.status!=='active'){clear(res,'customer');throw err(401,'Please sign in')}
  cards.forEach(c=>{c.rewards=rw.filter(r=>r.shop_id===c.shop_id);c.claims=claims.filter(l=>l.shop_id===c.shop_id)});
  res.set('Cache-Control','private, no-cache').json({me:{...pubC(me),qr:custQr(me.id),ref:custRef(me.id),vapid:webpush?process.env.VAPID_PUBLIC_KEY:null,wallet:!!WALLET},cards,claims,v,visits:cards.reduce((a,c)=>a+c.visits,0)});
}));
/* ---- Google Wallet: a "save" link signed with the service account (GOOGLE_WALLET_KEY = base64 of its JSON key).
   Off unless both env vars are set. While the issuer account is in demo mode only its test users can save.
   ponytail: the pass is a snapshot taken when saved; live updates need the Wallet REST API (patch the object on each stamp) */
const WALLET=(()=>{try{const id=process.env.GOOGLE_WALLET_ISSUER_ID,k=process.env.GOOGLE_WALLET_KEY;if(!id||!k)return null;
  const j=JSON.parse(Buffer.from(k,'base64').toString());return j.client_email&&j.private_key?{id,email:j.client_email,key:j.private_key}:null}catch{console.error('wallet: bad GOOGLE_WALLET_KEY');return null}})();
const b64j=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
// the stamp row on the pass, as a picture (Google shows only text otherwise). Public: it holds only a colour and counts
app.get('/api/wallet-hero.png',(req,res)=>{const c=String(req.query.c||''),s=+req.query.s,n=+req.query.n,r=String(req.query.r||'').split('.').filter(Boolean).map(Number);
  if(!/^[0-9a-f]{6}$/i.test(c)||!Number.isInteger(s)||s<1||s>50||!Number.isInteger(n)||n<0||n>s||r.length>50||r.some(x=>!Number.isInteger(x)||x<1||x>s))return res.status(400).end();
  res.set({'Content-Type':'image/png','Cache-Control':'public, max-age=31536000, immutable'}).send(require('./wallet-hero.js').heroPng(c,n,s,r,String(req.query.i||'')))});
app.get('/api/cards/:shopId(\\d{1,9})/wallet',C,limit('wallet',30,36e5,req=>req.uid),h(async(req,res)=>{
  if(!WALLET)throw err(404,'Google Wallet is not available yet');
  const c=await one(`select s.id,s.name,s.logo_ver,s.card_head_color,s.stamp_icon,s.card_type,s.card_size,s.currency,k.stamps,k.balance,k.valid_until,cu.name cname
    from cards k join shops s on s.id=k.shop_id join customers cu on cu.id=k.customer_id where k.customer_id=$1 and k.shop_id=$2 and k.removed_at is null and s.status='active'`,[req.uid,+req.params.shopId]);
  if(!c)throw err(404,'Card not found');
  const spots=()=>q('select distinct stamps_required n from rewards where shop_id=$1 and active and stamps_required<=$2 order by 1',[c.id,c.card_size]).then(r=>r.map(x=>x.n).join('.'));
  const base=BASE(req),cls=`${WALLET.id}.stampwise_shop_${c.id}`,t=c.card_type||'stamp';
  const pts={stamp:['Stamps',`${c.stamps} / ${c.card_size}`],points:['Points',String(c.balance)],prepaid:['Balance',new Intl.NumberFormat('en',{style:'currency',currency:c.currency||'INR',maximumFractionDigits:0}).format(c.balance)],
    pack:['Visits left',String(c.balance)],membership:['Member until',c.valid_until?new Date(c.valid_until).toISOString().slice(0,10):'Not started'],coupon:['Offer',+c.balance?'Used':'Ready'],levels:['Member','Level card']}[t];
  const jwt=[{alg:'RS256',typ:'JWT'},{iss:WALLET.email,aud:'google',typ:'savetowallet',origins:[base],payload:{
    loyaltyClasses:[{id:cls,issuerName:BRAND,programName:c.name.slice(0,40),reviewStatus:'UNDER_REVIEW',hexBackgroundColor:c.card_head_color||'#122D40',
      programLogo:{sourceUri:{uri:c.logo_ver?`${base}/api/logo/${c.id}?v=${c.logo_ver}`:`${base}/wallet-logo.png`}}}],
    loyaltyObjects:[{id:`${WALLET.id}.stampwise_c${req.uid}_s${c.id}`,classId:cls,state:'ACTIVE',accountId:String(req.uid),accountName:c.cname,
      loyaltyPoints:{label:pts[0],balance:{string:pts[1]}},barcode:{type:'QR_CODE',value:custQr(req.uid),alternateText:'Show at the counter'},
      ...(t==='stamp'?{heroImage:{sourceUri:{uri:`${base}/api/wallet-hero.png?l=2&c=${(c.card_head_color||'#122D40').slice(1)}&s=${c.card_size}&n=${Math.min(c.stamps,c.card_size)}&r=${await spots()}&i=${encodeURIComponent(c.stamp_icon||'star')}`},contentDescription:{defaultValue:{language:'en',value:`${c.stamps} of ${c.card_size} stamps`}}}}:{}),
      linksModuleData:{uris:[{uri:`${base}/card#card/${c.id}`,description:'Open your card'}]}}]}}].map(b64j).join('.');
  const sig=crypto.sign('RSA-SHA256',Buffer.from(jwt),WALLET.key).toString('base64url');
  res.json({url:'https://pay.google.com/gp/v/save/'+jwt+'.'+sig});
}));
app.get('/api/rewards',C,h(async(req,res)=>res.json(await q(`select c.id,c.title,c.code,c.status,c.earned_at,c.redeemed_at,s.name shop
  from claims c join shops s on s.id=c.shop_id where c.customer_id=$1 and c.status<>'void' order by c.earned_at desc limit 200`,[req.uid]))));

/* ================= SHOP ================= */
const scrypt=require('util').promisify(crypto.scrypt),PW_MAX=200; // async: never blocks other requests; max length: a 1 MB password burns CPU
const hashPw=async(p,salt=crypto.randomBytes(16).toString('hex'))=>salt+':'+(await scrypt(p,salt,64)).toString('hex');
const checkPw=async(p,st)=>{if(p.length>PW_MAX)return false;const[s,k]=st.split(':'),a=Buffer.from(k,'hex'),b=await scrypt(p,s,64);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const pwProblem=pw=>pw.length<8?'at least 8 characters':pw.length>PW_MAX?`at most ${PW_MAX} characters`:null;
const slugify=s=>(s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,24)||'shop')+'-'+crypto.randomBytes(2).toString('hex');
const genCode=()=>Array.from(crypto.randomBytes(6),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
/* a shop's country (phone prefix), currency and time zone. Only the ones sent are checked and returned */
const COUNTRY=new Set(COUNTRIES.map(c=>c.cc)),CURRENCY=new Set([...Intl.supportedValuesOf('currency'),...COUNTRIES.map(c=>c.cur)]);
async function region(b){const o={};
  if(b.country!=null){if(!COUNTRY.has(b.country))throw err(400,'Pick your country');o.country=b.country}
  if(b.currency!=null){if(!CURRENCY.has(b.currency))throw err(400,'Pick your currency');o.currency=b.currency}
  // the database does the day maths, so it must know the zone too
  if(b.timezone!=null){const tz=String(b.timezone).slice(0,64);if(!tz||!await one('select now() at time zone $1 t',[tz]).catch(()=>null))throw err(400,'Pick your time zone');o.timezone=tz}
  return o}
const shopEmail=v=>{const e=cleanEmail(v);if(!EMAIL.test(e))throw err(400,'Enter a valid email');return e};
/* sign up → a 6-digit code is emailed → /verify logs in. Until then the account cannot log in (login sends a fresh code) */
/* the card designed in /start. Bad values are skipped, never block the sign-up: everything can be changed later in Settings */
async function studioCard(id,c){if(!c||typeof c!=='object')return;const t=TYPES.includes(c.type)?c.type:'stamp',hx=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v.toLowerCase():null;
  await q('update shops set card_type=$2,card_cfg=$3,card_head_color=coalesce($4,card_head_color),stamp_icon=coalesce($5,stamp_icon) where id=$1',[id,t,cardCfg(t,c.cfg),hx(c.color),STAMPS.includes(c.icon)?c.icon:null]);
  const w=String(c.reward||'').trim().slice(0,80),n=int(c.stamps,1,30,0);
  if(t==='stamp'&&w.length>1&&n){await q('insert into rewards(shop_id,title,stamps_required) values($1,$2,$3)',[id,w,n]);await fitCard(id)}}
app.post('/api/shop/signup',dbLimit('signup',10,3600),h(async(req,res)=>{
  const b=req.body||{},name=String(b.name||'').trim().slice(0,80),email=shopEmail(b.email),pw=String(b.password||'');
  if(name.length<2)throw err(400,'Enter your shop name');
  if(b.agree!==true)throw err(400,'Please tick the box to agree to the Terms of Service and Data Processing Agreement');
  if(pwProblem(pw))throw err(400,'Password must be '+pwProblem(pw));
  await realEmail(email);
  const g=await region({country:b.country||'IN',currency:b.currency||'INR',timezone:b.timezone||'Asia/Kolkata'});
  // an unconfirmed sign-up never got in, so a new sign-up with the same email replaces it (nobody can hold an email they do not own)
  await q('delete from shops where email=$1 and email_verified_at is null',[email]);
  if(await one('select 1 from shops where email=$1',[email]))throw err(409,'This email is already registered. Log in instead.');
  if(await one('select 1 from shop_staff where email=$1',[email]))throw err(409,'This email is used by a staff login. Use another email for your shop.');
  let s;for(let i=0;i<5&&!s;i++)try{s=await one('insert into shops(slug,code,name,email,pass_hash,phone,country,currency,timezone,trial_ends) values($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+make_interval(days=>$10)) returning id',
    [slugify(name),genCode(),name,email,await hashPw(pw),normPhone(b.phone,g.country),g.country,g.currency,g.timezone,TRIAL_DAYS])}catch(e){if(e.code!=='23505')throw e}
  if(!s)throw err(500,'Could not create shop, try again');
  await agree(req,s.id,'signup');
  await studioCard(s.id,b.card);
  res.json({verify:true,...await sendCode('shop_verify',s.id,email,{ip:req.ip})});
}));
app.post('/api/shop/login',dbLimit('shop-login',15,600),dbLimit('shop-login-email',10,900,req=>cleanEmail(req.body.email)),h(async(req,res)=>{
  const s=await one('select id,email,pass_hash,token_ver,status,email_verified_at from shops where email=$1',[cleanEmail(req.body.email)]);
  if(!s){ // not an owner: maybe a staff member (counter only)
    const st=await one(`select st.id,st.pass_hash,st.token_ver,st.disabled,s.status from shop_staff st join shops s on s.id=st.shop_id where st.email=$1`,[cleanEmail(req.body.email)]);
    if(!st||!await checkPw(String(req.body.password||''),st.pass_hash))throw err(401,'Wrong email or password');
    if(st.disabled||st.status!=='active')throw err(403,'Your access is turned off. Ask the shop owner.');
    clear(res,'shop');startSession(res,'staff',st);return res.json({ok:true,staff:true})}
  if(!await checkPw(String(req.body.password||''),s.pass_hash))throw err(401,'Wrong email or password');
  if(s.status!=='active')throw err(403,'This shop account is suspended. Email support@bunkwise.in.');
  if(!s.email_verified_at)return res.json({verify:true,...await sendCode('shop_verify',s.id,s.email,{ip:req.ip})});
  clear(res,'staff');startSession(res,'shop',s);res.json({ok:true});
}));
app.post('/api/shop/verify',dbLimit('verify',30,600),h(async(req,res)=>{
  const r=await useCode(req.body.ticket,req.body.code,'shop_verify');
  const s=await one("update shops set email_verified_at=coalesce(email_verified_at,now()) where id=$1 and status='active' returning id,token_ver",[r.subject_id]);
  if(!s)throw err(403,'This shop account is suspended. Email support@bunkwise.in.');
  startSession(res,'shop',s);res.json({ok:true});
}));
app.post('/api/shop/logout',(req,res)=>{clear(res,'shop');clear(res,'staff');res.json({ok:true})});
/* forgot password: a link valid for 30 minutes, used once, is emailed. The answer is the same whether or not the email
   has an account, so nobody can find out which emails are registered */
app.post('/api/shop/forgot',dbLimit('reset',5,3600),h(async(req,res)=>{
  const email=shopEmail(req.body.email),s=await one('select id from shops where email=$1',[email]);
  if(s)await sendCode('shop_reset',s.id,email,{ip:req.ip,mins:30,secret:crypto.randomBytes(24).toString('base64url'),subjectLine:`Reset your ${BRAND} password`,
    body:(code,id)=>`Someone (hopefully you) asked to reset the password of your ${BRAND} shop account.\n\nChoose a new password here (the link works once, for 30 minutes):\n${BASE(req)}/shop#reset=${id}.${code}\n\nIf it was not you, ignore this email: your password stays the same.`})
    .catch(e=>console.error('reset mail:',e.message));
  res.json({ok:true});
}));
app.post('/api/shop/reset',dbLimit('verify',30,600),h(async(req,res)=>{
  const pw=String(req.body.password||'');if(pwProblem(pw))throw err(400,'New password must be '+pwProblem(pw));
  const r=await useCode(req.body.ticket,req.body.code,'shop_reset');
  // the link proves the email too. token_ver+1 signs out every other device
  const s=await one('update shops set pass_hash=$2,token_ver=token_ver+1,email_verified_at=coalesce(email_verified_at,now()) where id=$1 returning id,token_ver,status',[r.subject_id,await hashPw(pw)]);
  if(!s||s.status!=='active')throw err(403,'This shop account is suspended. Email support@bunkwise.in.');
  startSession(res,'shop',s);res.json({ok:true});
}));
/* ---- plans. What a shop has now: its paid plan while paid_until is ahead, else Starter during the free trial (TRIAL_DAYS from sign-up),
   else nothing: the shop is locked. A locked shop can only sign in, pay, and manage its account; its customers' cards keep working,
   but stamps, approvals, the customer list, notifications and card changes wait until it pays ---- */
const PLANS={starter:{staff:1,msgs:0},growth:{staff:5,msgs:2},premium:{staff:15,msgs:4}},RANK=Object.keys(PLANS);
const planOf=s=>{const now=Date.now();return s.paid_until&&new Date(s.paid_until)>now&&PLANS[s.plan]?s.plan:new Date(s.trial_ends)>now?'starter':null};
const shopPlan=async id=>planOf(await one('select plan,trial_ends,paid_until from shops where id=$1',[id])||{});
const limitsOf=async id=>{const p=await shopPlan(id);return{plan:p,...PLANS[p]}};
const LOCKED='Your free trial has ended. Pick a plan in Plan & billing to keep using Stampwise.';
// ponytail: one small indexed read per request; fold it into the session check if it ever shows up in timings
const paid=h(async(req,res,next)=>{if(!await shopPlan(req.uid))throw err(402,LOCKED,'LOCKED');next()});
const S0=auth('shop'),S=[S0,paid]; // S0: allowed while locked (pay, account). S: everything else
/* counter access: the owner, or one of the shop's staff. req.uid = the shop either way; req.staff = the staff id (null = owner).
   Staff can give and undo their own stamps, approve requests and give rewards; everything else stays owner-only (S) */
const SC0=h(async(req,res,next)=>{
  const id=await whoIs(req,res,'shop');if(id){req.uid=id;req.staff=null;return next()}
  const sid=await whoIs(req,res,'staff'),st=sid&&await one('select shop_id from shop_staff where id=$1',[sid]);
  if(!st){clear(res,'staff');return res.status(401).json({error:'Please sign in'})}
  req.uid=st.shop_id;req.staff=sid;next()});
const SC=[SC0,paid];
// the Customers page: the owner, or staff the owner gave Customers access (can_customers). Removing, importing and exporting stay owner-only
const SCC=[SC0,h(async(req,res,next)=>{if(req.staff&&!(await one('select can_customers from shop_staff where id=$1',[req.staff]))?.can_customers)throw err(403,'Ask the shop owner for access to Customers.');next()}),paid];
const BASE=req=>process.env.BASE_URL||`${req.protocol}://${req.get('host')}`;
/* prices: one USD list (admin → Plan prices), tax included, shown in the visitor's currency. With Paddle on, the exact local amounts from paddle-prices.json are shown.
   ponytail: rates from open.er-api.com once a day per server instance; USD if they can't be fetched. Paddle checkout must charge the same rounded amounts */
let priceCache,rates={t:0,r:{USD:1}};
const prices=async()=>{if(!priceCache||Date.now()-priceCache.t>3e5)priceCache={t:Date.now(),rows:await q("select plan,monthly from plan_prices where currency='USD' order by monthly")};return priceCache.rows};
const getRates=async()=>{if(Date.now()-rates.t>864e5){rates.t=Date.now()-864e5+6e5; // on failure, try again in 10 minutes
  const j=await fetch('https://open.er-api.com/v6/latest/USD',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).catch(()=>null);if(j?.result==='success')rates={t:Date.now(),r:j.rates}}return rates.r};
const CUR_OF=Object.fromEntries(COUNTRIES.map(c=>[c.cc,c.cur]));
/* ---- Paddle billing. Off until PADDLE_API_KEY + PADDLE_CLIENT_TOKEN are set and paddle-prices.json has prices for PADDLE_ENV.
   In sandbox only the shops in PADDLE_TEST_SHOPS (shop emails, comma separated) see the checkout, so real shops can't pay with test cards.
   A shop's plan comes from its Paddle subscription: confirmed straight after checkout, then kept in step by the webhook ---- */
const PENV=process.env.PADDLE_ENV==='live'?'live':'sandbox',PKEY=process.env.PADDLE_API_KEY,PTOKEN=process.env.PADDLE_CLIENT_TOKEN;
const PADDLE=PKEY&&PTOKEN?(()=>{try{return require('./paddle-prices.json')[PENV]||null}catch{return null}})():null;
const PAPI=PENV==='live'?'https://api.paddle.com':'https://sandbox-api.paddle.com';
const paddle=async(p,body)=>{const r=await fetch(PAPI+p,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+PKEY,'Content-Type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  const j=await r.json().catch(()=>({}));if(!r.ok){console.error('paddle',p,r.status,JSON.stringify(j.error||{}));throw err(502,'Payments are not available right now. Please try again in a minute.')}return j.data};
const paddleFor=s=>PADDLE&&(PENV==='live'||(process.env.PADDLE_TEST_SHOPS||'').toLowerCase().split(',').map(x=>x.trim()).includes((s.email||'').toLowerCase()))
  ?{env:PENV,token:PTOKEN,ids:PADDLE.ids}:null;
// read the subscription from Paddle (never trust the event body's order) and set the shop's plan and paid_until from it
async function syncSub(subId,shopId){const sub=await paddle('/subscriptions/'+encodeURIComponent(subId));
  const plan=Object.keys(PADDLE.ids).find(k=>PADDLE.ids[k]===sub.items?.[0]?.price?.id);if(!plan)return console.error('paddle: unknown price on',subId);
  const live=['active','trialing','past_due'].includes(sub.status)&&sub.current_billing_period;
  const id=shopId||(await one('select id from shops where paddle_sub=$1',[sub.id]))?.id||+sub.custom_data?.shop_id;if(!id)return console.error('paddle: no shop for',subId);
  await q(`update shops set paddle_sub=$2,paddle_customer=$3,plan=$4,paid_until=case when $5::timestamptz is null then least(paid_until,now()) else $5 end where id=$1`,
    [id,sub.id,sub.customer_id,plan,live?sub.current_billing_period.ends_at:null]);return plan}
// straight after checkout: the browser sends the transaction id; Paddle says which shop and subscription it is
app.post('/api/shop/paddle/confirm',S0,h(async(req,res)=>{if(!PADDLE)throw err(404,'Not found');
  const t=await paddle('/transactions/'+encodeURIComponent(String(req.body.txn||'').slice(0,64)));
  if(String(t.custom_data?.shop_id)!==String(req.uid))throw err(403,'That payment is for another shop');
  if(!t.subscription_id)return res.json({ok:true,pending:true}); // the webhook finishes it
  res.json({ok:true,plan:await syncSub(t.subscription_id,req.uid)})}));
// Paddle's customer portal: cancel, change card, invoices
app.post('/api/shop/paddle/portal',S0,h(async(req,res)=>{const s=await one('select paddle_customer,paddle_sub from shops where id=$1',[req.uid]);
  if(!PADDLE||!s.paddle_customer)throw err(404,'No subscription yet');
  const p=await paddle(`/customers/${s.paddle_customer}/portal-sessions`,{subscription_ids:s.paddle_sub?[s.paddle_sub]:[]});res.json({url:p.urls.general.overview})}));
// webhook (Paddle → Notifications → destination https://<site>/api/paddle/webhook, subscription events). Signature: HMAC-SHA256 of "ts:body"
// only Paddle's own servers may call it: their IP list comes from <api>/ips (kept an hour; the old list stays if a refresh fails)
let pips={t:0,b:null};const paddleIps=async()=>{if(Date.now()-pips.t>36e5){
  const j=await fetch(PAPI+'/ips',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).catch(()=>null);
  if(j?.data?.ipv4_cidrs?.length){const b=new (require('net').BlockList)();for(const c of j.data.ipv4_cidrs){const[a,n]=c.split('/');b.addSubnet(a,+(n||32),'ipv4')}pips={t:Date.now(),b}}}return pips.b};
app.post('/api/paddle/webhook',h(async(req,res)=>{const sec=process.env.PADDLE_WEBHOOK_SECRET;if(!PADDLE||!sec||!req.raw)throw err(404,'Not found');
  const ips=await paddleIps(),ip=String(req.ip||'').replace(/^::ffff:/,'');if(!ips)throw err(503,'Try again later');
  if(!require('net').isIPv4(ip)||!ips.check(ip,'ipv4'))throw err(403,'Forbidden');
  const sig=Object.fromEntries(String(req.get('paddle-signature')||'').split(';').map(x=>x.split('='))),mac=crypto.createHmac('sha256',sec).update(sig.ts+':'+req.raw).digest('hex');
  if(!sig.h1||sig.h1.length!==mac.length||!crypto.timingSafeEqual(Buffer.from(sig.h1),Buffer.from(mac))||Math.abs(Date.now()/1e3-sig.ts)>300)throw err(401,'Bad signature');
  const e=req.body;if(String(e.event_type).startsWith('subscription.')&&e.data?.id)await syncSub(e.data.id,null);res.json({ok:true})}));
app.get('/api/plans',h(async(req,res)=>{const r=await getRates(),want=String(req.query.cur||CUR_OF[String(req.headers['x-vercel-ip-country']||'').toUpperCase()]||'USD').toUpperCase(),cur=r[want]?want:'USD';
  res.set('Cache-Control','private, no-store').json({currency:cur,currencies:Object.keys(PADDLE?.amounts||r).filter(c=>r[c]).sort(),prices:(await prices()).map(p=>({plan:p.plan,usd:p.monthly,monthly:PADDLE?.amounts[cur]?PADDLE.amounts[cur][RANK.indexOf(p.plan)]:cur==='USD'?p.monthly:roundUp(p.monthly*r[cur])})),limits:PLANS})}));
const ME='bday_kind,bday_reward,bday_text,card_removed_at,msg_templates,agreed_ver,id,slug,code,name,card_type,card_cfg,lat,lng,email,phone,address,hours,card_size,stamp_icon,stamp_color,card_head_color,card_body_ver,stamp_img_ver,wa_templates,auto_approve,multi_per_day,fraud_limits,stamp_expiry_months,welcome_stamps,birthday_stamps,referral_stamps,referral_max,plan,trial_ends,paid_until,paused,status,review_url,instagram,whatsapp,logo_ver,country,currency,timezone,created_at,paddle_sub';
/* the dashboard keeps its own copy of customers and rewards given, and asks only for rows changed since its last sync.
   A quiet shop's poll returns almost nothing. c / l = cursors (last change seen); 5 s overlap covers transactions committing late */
app.get('/api/shop/sync',SC0,h(async(req,res)=>{
  // locked (trial over, not paid): only the shop itself is sent, and the dashboard shows Plan & billing
  if(!await shopPlan(req.uid)){const me=await one(`select ${ME} from shops where id=$1`,[req.uid]);if(!me)throw err(401,'Please sign in');
    Object.assign(me,{eff:null,locked:true,limits:{staff:0,msgs:0},paddle:paddleFor(me),legal_ver:LEGAL_VER,scan_url:`${BASE(req)}/s/${me.slug}`});if(req.staff)me.staff=await one('select id,name from shop_staff where id=$1',[req.staff]);
    return res.set('Cache-Control','private, no-cache').json({me,rewards:[],tiers:[],pending:[],cards:[],claims:[],c:null,l:null,more:false})}
  // cursor = "time|id". Normal sync re-reads the last 5 s (catches slow commits); a "more" page (p=1) continues strictly after the cursor,
  // so thousands of rows with the same timestamp (e.g. after a migration) still page through
  await msgTick(req.uid).catch(e=>console.error('msgTick',req.uid,e.message)); // due scheduled + automatic messages, at most every 10 min
  const id=req.uid,full=req.query.full==='1',L=2000,page=req.query.p==='1',
    cur=v=>{const[t,i]=String(v||'').split('|'),d=new Date(t||0);return[isNaN(d)?new Date(0):d,+i||0]},
    after=(col,idc,v)=>{const[t,i]=cur(v);return page?[`(${col}.updated_at,${idc})>($2::timestamptz,$3::int)`,[t,i]]:[`${col}.updated_at>$2::timestamptz-interval '5 seconds'`,[t]]},
    [cw,cp]=after('k','k.customer_id',req.query.c),[lw,lp]=after('l','l.id',req.query.l);
  const [me,rewards,tiers,pending,cards,claims,staff]=await Promise.all([
    full?one(`select ${ME} from shops where id=$1`,[id]):null,
    full?q('select id,title,stamps_required,img_ver,tier_id from rewards where shop_id=$1 and active order by stamps_required,id',[id]):null,
    full?q('select id,min_spend,badge from reward_tiers where shop_id=$1 order by min_spend',[id]):null,
    q(`select r.id,r.created_at,r.customer_id,c.name,c.phone,c.email,k.stamps,k.visits from stamp_requests r join customers c on c.id=r.customer_id
      join cards k on k.customer_id=r.customer_id and k.shop_id=r.shop_id where r.shop_id=$1 and r.status='pending' order by r.created_at limit 200`,[id]),
    q(`select c.id,c.name,c.phone,c.email,to_char(c.birthday,'YYYY-MM-DD') birthday,to_char(c.birthday_prev,'YYYY-MM-DD') bday_prev,c.birthday_changed_at bday_changed,c.birthday_by bday_by,c.marketing_ok offers,k.stamps,k.visits,k.cycles,k.earned,k.redeemed,k.spend::int spend,k.balance::int balance,to_char(k.valid_until,'YYYY-MM-DD') valid_until,k.created_at joined,k.last_visit,k.note,k.updated_at u,k.removed_at is not null removed
      from cards k join customers c on c.id=k.customer_id where k.shop_id=$1 and ${cw} order by k.updated_at,k.customer_id limit ${L}`,[id,...cp]),
    q(`select id,customer_id,reward_id,title,code,status,earned_at,redeemed_at,updated_at u from claims l
      where shop_id=$1 and ${lw} order by updated_at,id limit ${L}`,[id,...lp]),
    // the owner's staff list with stamps given in the last 30 days; a staff member gets their own name instead
    !full?null:req.staff?q('select id,name,can_customers from shop_staff where id=$1',[req.staff]):q(`select st.id,st.name,st.email,st.disabled,st.can_customers,
      (select coalesce(sum(n),0) from stamp_requests r where r.decided_by=st.id and r.status='approved' and r.decided_at>now()-interval '30 days')::int stamps30
      from shop_staff st where st.shop_id=$1 order by st.id`,[id])]);
  if(full){if(!me)throw err(401,'Please sign in');me.scan_url=`${BASE(req)}/s/${me.slug}`;me.eff=planOf(me);me.limits=PLANS[me.eff];me.vapid=webpush?process.env.VAPID_PUBLIC_KEY:null;me.paddle=paddleFor(me);me.legal_ver=LEGAL_VER;if(req.staff)me.staff=staff[0];else me.staff_list=staff}
  const last=(a,c)=>a.length?new Date(a[a.length-1].u).toISOString()+'|'+a[a.length-1].id:c||null;
  res.set('Cache-Control','private, no-cache').json({me,rewards,tiers,pending,cards,claims,c:last(cards,req.query.c),l:last(claims,req.query.l),more:cards.length===L||claims.length===L});
}));
// overview charts: read from the per-day rollup, never from raw history
app.get('/api/shop/days',S,h(async(req,res)=>{
  const d=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v:null,from=d(req.query.from),to=d(req.query.to);if(!from||!to)throw err(400,'Pick a date range');
  if((new Date(to)-new Date(from))/864e5>400)throw err(400,'Pick a range of at most a year');
  res.set('Cache-Control','private, max-age=60').json(await q(`select to_char(day,'YYYY-MM-DD') AS day,stamps,new_customers,earned,redeemed,sales::int sales from shop_days where shop_id=$1 and day between $2 and $3 order by day`,[req.uid,from,to]));
}));
// overview "At the counter": the latest stamps and rewards given (owner only)
app.get('/api/shop/activity',S,h(async(req,res)=>res.set('Cache-Control','private, no-cache').json(await q(`(select 'stamp' k,r.decided_at t,r.n,r.source,r.status,c.name,(select name from shop_staff where id=r.decided_by) by
    from stamp_requests r join customers c on c.id=r.customer_id where r.shop_id=$1 and r.status in('approved','undone') and r.decided_at is not null order by r.decided_at desc limit 8)
  union all (select 'reward',l.redeemed_at,1,null,l.status,c.name,(select name from shop_staff where id=l.redeemed_by) from claims l join customers c on c.id=l.customer_id
    where l.shop_id=$1 and l.status='redeemed' order by l.redeemed_at desc limit 8) order by t desc limit 8`,[req.uid]))));
// referrals page: friends brought, bonuses given, and who brings the most
app.get('/api/shop/referrals',S,h(async(req,res)=>{
  const [t,top]=await Promise.all([one('select count(*)::int joined,count(rewarded_at)::int rewarded from referrals where shop_id=$1',[req.uid]),
    q(`select c.name,count(*)::int friends,count(f.rewarded_at)::int rewarded from referrals f join customers c on c.id=f.referrer_id
      where f.shop_id=$1 group by c.id,c.name order by count(f.rewarded_at) desc,count(*) desc limit 10`,[req.uid])]);
  res.json({...t,top})}));
// one customer's recent visits, loaded only when the shop opens that customer
app.get('/api/shop/customers/:id(\\d{1,9})',SCC,h(async(req,res)=>res.json(await q(`select r.id,r.decided_at t,r.source,r.n,r.status,r.undo_reason,
  -- the same rules as the undo endpoint, so only stamps that can still be undone show the button
  (select name from shop_staff where id=r.decided_by) by,
  (r.status='approved' and r.decided_at>now()-interval '7 days' and r.cycle=(select cycles from cards where customer_id=$1 and shop_id=$2)
    and not exists(select 1 from claims l where l.request_id=r.id and l.status='redeemed')) undoable
  from stamp_requests r where r.customer_id=$1 and r.shop_id=$2 and r.status in('approved','undone') order by r.id desc limit 20`,[+req.params.id,req.uid]))));
const STAMPS=['star','coffee','heart','flower','paw','scissors','pizza','burger','cake','icecream','tshirt','book','lipstick','dumbbell','bag','washer'];
// the review button opens the shop's own Google page; only Google links are accepted so a shop cannot send customers elsewhere
const REVIEW=/^https:\/\/(g\.page|maps\.app\.goo\.gl|goo\.gl|g\.co|(www\.|maps\.|search\.)?google\.[a-z.]{2,6})\/\S*$/i;
/* the few numbers each card type needs. Unknown keys are dropped; missing ones get the defaults */
const int=(v,lo,hi,d)=>{v=Math.floor(+v);return v>=lo&&v<=hi?v:d};
function cardCfg(type,c){c=c&&typeof c==='object'?c:{};const t=v=>String(v||'').trim().slice(0,80);
  switch(type){
    case 'points':return{per:int(c.per,1,10000,10),rewards:(Array.isArray(c.rewards)?c.rewards:[]).slice(0,8).map(x=>({title:t(x?.title),cost:int(x?.cost,1,1e6,0)})).filter(x=>x.title.length>1&&x.cost)};
    case 'prepaid':return{bonus:int(c.bonus,0,50,0)};
    case 'membership':return{months:[1,3,6,12].includes(+c.months)?+c.months:1,price:int(c.price,0,1e7,0),perk:t(c.perk)};
    case 'pack':return{visits:int(c.visits,2,100,10),price:int(c.price,0,1e7,0)};
    case 'coupon':return{offer:t(c.offer)||'20% off your next visit',days:int(c.days,1,365,30)};
    case 'stamp':return{per:int(c.per,1,1e7,0)}; // 0 = 1 stamp a visit whatever the bill
    default:return{}}}
const TYPES=['stamp','points','levels','prepaid','membership','pack','coupon'];
app.put('/api/shop/card-type',S,h(async(req,res)=>{const t=req.body?.card_type;if(!TYPES.includes(t))throw err(400,'Pick a card type');
  // balances mean different things per type (money, points, visits): never carry one over into another
  if(await one("select 1 from shops s join cards k on k.shop_id=s.id where s.id=$1 and s.card_type<>$2 and k.removed_at is null and ((k.balance>0 and s.card_type<>'coupon') or k.valid_until>=current_date) limit 1",[req.uid,t]))
    throw err(409,"Customers still hold points, money, visits or memberships on your card. Change the type once those are used up, or email support@bunkwise.in.");
  // a used coupon (balance 1) must not turn into 1 point or 1 rupee on the new card
  await q(`with c as(update cards k set balance=0,updated_at=now() from shops s where s.id=$1 and k.shop_id=$1 and s.card_type='coupon' and $2<>'coupon' and k.balance>0)
    update shops set card_type=$2,card_cfg=$3,paused=case when card_removed_at is null then paused else false end,card_removed_at=null where id=$1`,[req.uid,t,cardCfg(t,req.body.card_cfg)]);res.json({ok:true})}));
/* remove the card: every customer's card for this shop ends (stamps, balances, waiting rewards and requests), stamping stops.
   The shop adds a new card by saving a card type above, which starts everyone fresh */
app.delete('/api/shop/card',S,h(async(req,res)=>{
  await q(`with k as(update cards set removed_at=now(),stamps=0,balance=0,valid_until=null,updated_at=now() where shop_id=$1 and removed_at is null),
    c as(update claims set status='void' where shop_id=$1 and status='earned'),
    r as(update stamp_requests set status='declined',decided_at=now() where shop_id=$1 and status='pending')
    update shops set card_removed_at=now(),paused=true where id=$1`,[req.uid]);res.json({ok:true})}));
/* the counter on non-stamp cards: one action, checked and applied in ONE statement so two taps never double-spend */
const TX_VISIT=['earn','charge','use','checkin'];
app.post('/api/shop/customers/:id(\\d{1,9})/tx',SC,limit('tx',600,36e5,req=>req.uid),h(async(req,res)=>{
  const s=await one('select card_type,card_cfg,paused,card_removed_at from shops where id=$1',[req.uid]),c=s.card_type,g=s.card_cfg||{},k=String(req.body?.kind||''),amt=Math.floor(+req.body?.amount||0);
  if(s.paused)throw err(409,s.card_removed_at?'You have no card right now. Add one on the Cards page.':'Your program is paused. Resume it first.');
  const need=(lo,hi,what)=>{if(!(amt>=lo&&amt<=hi))throw err(400,what)},days=c==='coupon'?g.days||30:0;
  let d=0,months=0,bill=null,note=null,onlyNew=false;
  switch(c+':'+k){
    case 'points:earn':need(1,1e7,'Enter the bill amount');bill=amt;d=Math.floor(amt/(g.per||10));if(!d)throw err(400,`Bills under ${g.per||10} earn no points`);break;
    case 'points:redeem':{const w=(g.rewards||[])[+req.body.reward];if(!w)throw err(400,'Pick a reward');d=-w.cost;note=w.title;break}
    case 'prepaid:topup':need(1,1e6,'Enter the top-up amount');bill=amt;d=amt+Math.floor(amt*(g.bonus||0)/100);break;
    case 'prepaid:charge':need(1,1e6,'Enter the bill amount');bill=amt;d=-amt;break;
    case 'pack:sell':d=g.visits||10;bill=g.price||null;break;
    case 'pack:use':d=-1;break;
    case 'coupon:use':d=1;onlyNew=true;note=g.offer;break;
    case 'membership:start':months=g.months||1;bill=g.price||null;break;
    case 'membership:checkin':break;
    case 'levels:earn':need(1,1e7,'Enter the bill amount');bill=amt;break; // levels follow total spend (reward_tiers)
    default:throw err(400,'This action is not part of your card type');}
  const visit=TX_VISIT.includes(k),r=await one(`with z as(select (now() at time zone timezone)::date today from shops where id=$2),
    u as(update cards k set balance=balance+$3,visits=visits+$4::boolean::int,last_visit=case when $4 then now() else last_visit end,updated_at=now(),
      spend=spend+case when $9 in('earn','charge') then coalesce($6,0) else 0 end,
      valid_until=case when $5>0 then greatest(coalesce(valid_until,z.today),z.today)+make_interval(months=>$5) else valid_until end
      from z where k.customer_id=$1 and k.shop_id=$2 and k.removed_at is null and balance+$3>=0 and (not $7 or balance=0)
        and ($9<>'checkin' or valid_until>=z.today) and ($11=0 or k.created_at>now()-make_interval(days=>$11)) returning k.balance,k.valid_until),
    o as(select valid_until pu from cards where customer_id=$1 and shop_id=$2),
    t as(insert into card_tx(shop_id,customer_id,kind,amount,balance,bill,note,staff_id,prev_until) select $2,$1,$9,$3,balance,$6,$8,$10,o.pu from u,o returning id)
    select balance::int balance,to_char(valid_until,'YYYY-MM-DD') valid_until,(select id from t) tx from u`,[+req.params.id,req.uid,d,visit,months,bill,onlyNew,note,k,req.staff||null,days]);
  if(!r){const e=await one('select balance,valid_until,created_at from cards where customer_id=$1 and shop_id=$2 and removed_at is null',[+req.params.id,req.uid]);
    throw err(409,!e?'Customer not found':days&&Date.now()-new Date(e.created_at)>days*864e5?`This coupon ran out ${days} days after they joined`:onlyNew?'This coupon was already used':k==='checkin'?'This membership has ended. Renew it first.':c==='points'?'Not enough points':c==='pack'?'No visits left. Sell a new pack.':'Not enough balance')}
  if(bill&&k!=='use')await q(`insert into shop_days(shop_id,day,sales) values($1,${DAY('$1')},$2) on conflict(shop_id,day) do update set sales=shop_days.sales+$2`,[req.uid,bill]);
  res.json({...r,delta:d,kind:k});
}));
/* undo a card action: only the newest one on that card, within 10 minutes, once. Staff undo only their own */
app.post('/api/shop/tx/:id(\\d{1,12})/undo',SC,h(async(req,res)=>{
  const r=await one(`with x as(select * from card_tx t where id=$1 and shop_id=$2 and undone_at is null and created_at>now()-interval '10 minutes'
      and ($3::int is null or staff_id=$3) and id=(select max(id) from card_tx y where y.shop_id=$2 and y.customer_id=t.customer_id)),
    u as(update cards k set balance=k.balance-x.amount,visits=greatest(0,k.visits-(x.kind in('earn','charge','use','checkin'))::int),
      valid_until=case when x.kind='start' then x.prev_until else k.valid_until end,
      spend=greatest(0,k.spend-case when x.kind in('earn','charge') then coalesce(x.bill,0) else 0 end),updated_at=now()
      from x where k.customer_id=x.customer_id and k.shop_id=x.shop_id and k.balance-x.amount>=0 returning k.balance,k.valid_until,x.bill,x.kind),
    d as(update card_tx set undone_at=now() where id=$1 and exists(select 1 from u))
    select balance::int balance,to_char(valid_until,'YYYY-MM-DD') valid_until,bill,kind from u`,[+req.params.id,req.uid,req.staff||null]);
  if(!r)throw err(409,'This can no longer be undone');
  if(r.bill&&r.kind!=='use')await q(`update shop_days set sales=greatest(0,sales-$2) where shop_id=$1 and day=${DAY('$1')}`,[req.uid,r.bill]);
  res.json({balance:r.balance,valid_until:r.valid_until});
}));
// a customer's card history on non-stamp cards (owner)
app.get('/api/shop/customers/:id(\\d{1,9})/tx',SCC,h(async(req,res)=>res.json(await q('select kind,amount,balance,bill,note,created_at,undone_at from card_tx where shop_id=$2 and customer_id=$1 order by id desc limit 20',[+req.params.id,req.uid]))));
app.patch('/api/shop/settings',S,h(async(req,res)=>{
  const b=req.body,str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):null,bool=v=>typeof v==='boolean'?v:null;
  let rv=str(b.review_url,300),ig=str(b.instagram,100),wa=str(b.whatsapp,20);
  if(rv&&!REVIEW.test(rv))throw err(400,'Paste your Google review link (it starts with https://g.page or https://maps.app.goo.gl)');
  if(ig!=null){ig=ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/^@/,'').replace(/[/?#].*$/,'');if(ig&&!/^[A-Za-z0-9._]{1,30}$/.test(ig))throw err(400,'Enter your Instagram username')}
  const g=await region({country:b.country,currency:b.currency,timezone:b.timezone});
  if(wa!=null&&wa){wa=normPhone(wa,g.country||(await one('select country from shops where id=$1',[req.uid])).country)?.slice(1);if(!wa)throw err(400,'Enter a valid WhatsApp number')} // stored without the +, as wa.me wants it
  // stamp colour: '#rrggbb', or '' for the default blue; not sent = unchanged
  const hex=(v,what)=>{const c=str(v,7)?.toLowerCase()??null;if(c&&!/^#[0-9a-f]{6}$/.test(c))throw err(400,'Pick a '+what);return c};
  const col=hex(b.stamp_color,'stamp colour'),head=hex(b.card_head_color,'card colour');
  const pick=(v,ok,what)=>{if(v==null)return null;if(!ok.includes(+v))throw err(400,'Pick a value for '+what);return +v};
  await q(`update shops set name=coalesce($2,name),phone=coalesce($3,phone),address=coalesce($4,address),hours=coalesce($5,hours),card_size=coalesce($6::int,card_size), -- $6 unused: card size now follows the rewards
    auto_approve=coalesce($7,auto_approve),multi_per_day=coalesce($8,multi_per_day),stamp_icon=coalesce($9,stamp_icon),
    review_url=case when $10::text is null then review_url else nullif($10,'') end,instagram=case when $11::text is null then instagram else nullif($11,'') end,
    whatsapp=case when $12::text is null then whatsapp else nullif($12,'') end,stamp_color=case when $13::text is null then stamp_color else nullif($13,'') end,
    card_head_color=case when $14::text is null then card_head_color else nullif($14,'') end,
    country=coalesce($15,country),currency=coalesce($16,currency),timezone=coalesce($17,timezone),fraud_limits=coalesce($18,fraud_limits),
    stamp_expiry_months=case when $19::int is null then stamp_expiry_months else nullif($19,0) end,welcome_stamps=coalesce($20,welcome_stamps),birthday_stamps=coalesce($21,birthday_stamps),
    referral_stamps=coalesce($22,referral_stamps),referral_max=coalesce($23,referral_max) where id=$1`,
    [req.uid,str(b.name,80)||null,str(b.phone,20),str(b.address,200),str(b.hours,60),null,null,bool(b.multi_per_day),STAMPS.includes(b.stamp_icon)?b.stamp_icon:null,rv,ig,wa,col,head,g.country,g.currency,g.timezone,bool(b.fraud_limits),pick(b.stamp_expiry_months,[0,1,2,3,6],'stamp expiry'),pick(b.welcome_stamps,[0,1,2,3,4,5],'welcome stamps'),pick(b.birthday_stamps,[0,1,2,3,4,5],'birthday stamps'),pick(b.referral_stamps,[0,1,2,3,4,5],'friend bonus'),pick(b.referral_max,[5,10,20,50,100],'friends per customer')]);
  // birthday gift: none, stamps (birthday_stamps), one of the shop's rewards, or its own text
  if(b.bday_kind==null&&b.birthday_stamps!=null)b.bday_kind=+b.birthday_stamps>0?'stamps':'none'; // older dashboards send only the stamps
  if(b.bday_kind!=null){const k=b.bday_kind;if(!['none','stamps','reward','own'].includes(k))throw err(400,'Pick a birthday gift');
    const rw=k==='reward'?+b.bday_reward:null,tx=k==='own'?str(b.bday_text,60):null;
    if(k==='reward'&&!await one('select 1 from rewards where id=$1 and shop_id=$2 and active',[rw,req.uid]))throw err(400,'Pick one of your rewards');
    if(k==='own'&&!tx)throw err(400,'Write the birthday gift, like "20% off your bill"');
    if(k==='stamps'&&!(+b.birthday_stamps>0))throw err(400,'Pick how many birthday stamps');
    await q('update shops set bday_kind=$2,bday_reward=$3,bday_text=$4,birthday_stamps=case when $2=\'stamps\' then birthday_stamps else 0 end where id=$1',[req.uid,k,rw,tx])}
  res.json({ok:true});
}));
// pause switch: stops stamps, approvals and redemptions until the shop resumes. Waiting requests are closed
app.post('/api/shop/pause',S,h(async(req,res)=>{
  const p=req.body.paused===true;
  if(!p&&(await one('select card_removed_at from shops where id=$1',[req.uid]))?.card_removed_at)throw err(409,'Add a card first.');
  await q(`with a as(update stamp_requests set status='declined',decided_at=now() where shop_id=$1 and status='pending' and $2) update shops set paused=$2 where id=$1`,[req.uid,p]);
  res.json({ok:true,paused:p});
}));
// logo: the shop's browser shrinks it to a small WebP first, so the server only checks type and size (no image processing)
const IMG=[['image/webp',b=>b.length>12&&b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'],['image/png',b=>b.slice(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))],['image/jpeg',b=>b[0]===255&&b[1]===216&&b[2]===255]];
app.put('/api/shop/logo',S,limit('logo',20,864e5,req=>req.uid),express.raw({type:()=>true,limit:'60kb'}),h(async(req,res)=>{
  const b=Buffer.isBuffer(req.body)?req.body:Buffer.alloc(0),t=IMG.find(([,ok])=>ok(b));if(!t)throw err(400,'Use a JPG, PNG or WebP image');
  const r=await one(`with l as(insert into shop_logos values($1,$2,$3) on conflict(shop_id) do update set type=excluded.type,img=excluded.img)
    update shops set logo_ver=logo_ver+1 where id=$1 returning logo_ver`,[req.uid,t[0],b]);
  res.json({logo_ver:r.logo_ver});
}));
// reward pictures: same rules as the logo (shrunk in the browser, type + size checked here), one per reward of THIS shop
app.put('/api/shop/rewards/:id(\\d{1,9})/image',S,limit('rimg',60,864e5,req=>req.uid),express.raw({type:()=>true,limit:'60kb'}),h(async(req,res)=>{
  const b=Buffer.isBuffer(req.body)?req.body:Buffer.alloc(0),t=IMG.find(([,ok])=>ok(b));if(!t)throw err(400,'Use a JPG, PNG or WebP image');
  const r=await one(`with w as(select id from rewards where id=$1 and shop_id=$2 and active),
    i as(insert into reward_images select id,$3,$4 from w on conflict(reward_id) do update set type=excluded.type,img=excluded.img)
    update rewards set img_ver=img_ver+1 where id=(select id from w) returning img_ver`,[+req.params.id,req.uid,t[0],b]);
  if(!r)throw err(404,'Reward not found');res.json({img_ver:r.img_ver});
}));
app.delete('/api/shop/rewards/:id(\\d{1,9})/image',S,h(async(req,res)=>{
  await q('with i as(delete from reward_images where reward_id=(select id from rewards where id=$1 and shop_id=$2)) update rewards set img_ver=0 where id=$1 and shop_id=$2',[+req.params.id,req.uid]);res.json({ok:true})}));
app.get('/api/reward-img/:id(\\d{1,9})',h(async(req,res)=>{
  const l=await one('select type,img from reward_images where reward_id=$1',[+req.params.id]);if(!l)return res.status(404).end();
  res.set('Cache-Control','public, max-age=31536000, immutable').type(l.type).send(l.img);
}));
app.delete('/api/shop/logo',S,h(async(req,res)=>{await q('with l as(delete from shop_logos where shop_id=$1) update shops set logo_ver=0 where id=$1',[req.uid]);res.json({ok:true})}));
app.post('/api/shop/requests/:id(\\d{1,9})/:act(approve|decline)',SC,h(async(req,res)=>{const ok=req.params.act==='approve',d=await decide(+req.params.id,req.uid,ok,ok?money(req.body?.amount):0,req.staff);
  // the counter shows the result with Undo, and REWARD READY when a reward was reached
  res.json(ok?{ok:true,request_id:+req.params.id,stamps:d.stamps,earned:d.rewards,waiting:await waitingRewards(d.customer_id,req.uid)}:{ok:true})}));
app.post('/api/shop/requests/approve-all',SC,h(async(req,res)=>{
  const ids=await q("select id from stamp_requests where shop_id=$1 and status='pending' order by id limit 200",[req.uid]);let n=0;
  for(const r of ids)await decide(r.id,req.uid,true,0,req.staff).then(()=>n++,()=>{});res.json({approved:n});
}));
/* ---- the counter: the shop gives a stamp by the customer's phone number (creates the customer if new) or by scanning
   their card QR. Same limits as a scan (one a day unless the shop allows more). A customer's waiting scan is approved instead ---- */
const waitingRewards=(c,s)=>q("select id,title,code from claims where customer_id=$1 and shop_id=$2 and status='earned' order by id",[c,s]);
/* the counter's Camera and phone search: who is it and what is on their card. Changes nothing: the stamp or reward is a second tap */
app.post('/api/shop/find',SC,limit('find',900,36e5,req=>req.uid),h(async(req,res)=>{const b=req.body||{},s=await one('select id,country,card_size from shops where id=$1',[req.uid]);let c;
  if(b.qr!=null)c=await custFromQr(b.qr);
  else{const p=normPhone(b.phone,s.country);if(!p)throw err(400,'Enter a valid mobile number');c=await one('select id,name,status,birthday is not null bday from customers where phone=$1',[p]);
    if(!c)throw err(404,'New customer: enter their name to create the card','NEW')}
  if(!c||c.status!=='active')throw err(404,c?'This customer account is blocked or deleted':'Customer not found');
  const k=await one("select stamps,visits,balance::int balance,to_char(valid_until,'YYYY-MM-DD') valid_until from cards where customer_id=$1 and shop_id=$2 and removed_at is null",[c.id,s.id]);
  res.json({customer:{id:c.id,name:c.name,new:!k,bday:!!c.bday},card:k,card_size:s.card_size,waiting:await waitingRewards(c.id,s.id)})}));
app.post('/api/shop/stamp',SC,limit('give',600,36e5,req=>req.uid),h(async(req,res)=>{
  const b=req.body||{},s=await one('select * from shops where id=$1',[req.uid]),amt=money(b.amount);
  if(s.paused)throw err(409,s.card_removed_at?'You have no card right now. Add one on the Cards page.':'Your program is paused. Resume it to give stamps.');
  let c,src;
  if(b.qr!=null){src='qr';c=await custFromQr(b.qr)}
  else{src='phone';const p=normPhone(b.phone,s.country);if(!p)throw err(400,'Enter a valid mobile number');
    c=await one('select id,name,status,birthday is not null bday from customers where phone=$1',[p]);
    if(!c){const name=cleanName(b.name);if(name.length<2)throw err(404,'New customer: enter their name to create the card','NEW');
      c=await one('insert into customers(phone,name) values($1,$2) on conflict(phone) do update set phone=excluded.phone returning id,name,status',[p,name])}}
  if(!c||c.status!=='active')throw err(404,c?'This customer account is blocked or deleted':'Customer not found');
  // bad Wi-Fi: the phone resends a tap with the same key. A key already seen = answer with that tap's stamp, never stamp twice
  const key=b.key&&'idem:'+req.uid+':'+String(b.key).slice(0,40);
  if(key&&!await one("insert into rate_limits values($1,1,now()+interval '1 day') on conflict(k) do nothing returning 1",[key])){
    const k=await one(`select q.id,c.stamps from stamp_requests q join cards c on c.customer_id=q.customer_id and c.shop_id=q.shop_id
      where q.shop_id=$1 and q.customer_id=$2 and q.status='approved' and q.${NOT_BONUS} and q.decided_at>now()-interval '10 minutes' order by q.id desc limit 1`,[s.id,c.id]);
    return res.json({status:k?'approved':'already_today',request_id:k?.id,customer:{id:c.id,name:c.name},stamps:k?.stamps??0,card_size:s.card_size,earned:[],waiting:await waitingRewards(c.id,s.id)})}
  try{
  const r=await requestStamp(c.id,s,src),id=r.id||r.pid,who={id:c.id,name:c.name,new:!!r.joined,bday:!!c.bday};
  if(!stampy(s))return res.json({status:'member',customer:who,card:await one("select balance::int balance,to_char(valid_until,'YYYY-MM-DD') valid_until,visits from cards where customer_id=$1 and shop_id=$2",[c.id,s.id])});
  if(!id){const k=await one('select stamps from cards where customer_id=$1 and shop_id=$2',[c.id,s.id]);
    return res.json({status:r.full?'full':'already_today',customer:who,stamps:k?.stamps??0,card_size:s.card_size,waiting:await waitingRewards(c.id,s.id)})}
  const d=await decide(id,s.id,true,amt,req.staff);
  res.json({status:'approved',request_id:id,customer:who,stamps:d.stamps,card_size:s.card_size,earned:d.rewards,waiting:await waitingRewards(c.id,s.id)});
  }catch(e){if(key)await q('delete from rate_limits where k=$1',[key]);throw e} // failed: the retry may try again
}));
// undo a stamp: the counter's Undo button, or later from the customer's history (with a reason). Not possible once its reward
// was given, once the card was finished and a new one started, or after 7 days
const undoStamp=(id,shopId,reason,staff)=>one(`with r as(update stamp_requests q set status='undone',undo_reason=$3 where id=$1 and shop_id=$2 and status='approved' and ($4::int is null or decided_by=$4)
      and decided_at>now()-interval '7 days' and cycle=(select cycles from cards c where c.customer_id=q.customer_id and c.shop_id=$2)
      and not exists(select 1 from claims where request_id=$1 and status='redeemed')
      returning customer_id,n,source in('scan','qr','phone') visit,decided_at),
    p as(delete from purchases where request_id=$1 and shop_id=$2 and exists(select 1 from r) returning amount),
    cl as(update claims set status='void',updated_at=now() where request_id=$1 and shop_id=$2 and status='earned' and exists(select 1 from r) returning id),
    x as(select coalesce((select sum(amount) from p),0)::int amt,(select count(*) from cl)::int nc),
    u as(update cards c set stamps=greatest(c.stamps-r.n,0),spend=greatest(c.spend-x.amt,0),visits=greatest(c.visits-r.visit::int,0),
      earned=greatest(c.earned-x.nc,0),updated_at=now() from r,x where c.customer_id=r.customer_id and c.shop_id=$2),
    d as(update shop_days set stamps=greatest(stamps-r.n,0),earned=greatest(earned-x.nc,0),sales=greatest(sales-x.amt,0)
      from r,x where shop_id=$2 and day=(r.decided_at at time zone ${TZ('$2')})::date)
    select r.customer_id,r.visit from r`,[id,shopId,reason,staff]);
// a friend's only visit was undone: take back the inviter's bonus (unless it already paid for a reward), so it pays again on a real visit
async function unpayReferral(shopId,friend){
  const f=await one(`select referrer_id,rewarded_at from referrals f where shop_id=$1 and friend_id=$2 and rewarded_at is not null
    and not exists(select 1 from stamp_requests where customer_id=$2 and shop_id=$1 and status='approved' and ${NOT_BONUS})`,[shopId,friend]);
  if(!f)return;
  // ponytail: the bonus is found as the inviter's referral stamp given closest to rewarded_at (no link column); add referrals.bonus_id if two land at once
  const b=await one(`select id from stamp_requests where shop_id=$1 and customer_id=$2 and source='referral' and status='approved'
    order by abs(extract(epoch from decided_at-$3::timestamptz)) limit 1`,[shopId,f.referrer_id,f.rewarded_at]);
  if(b&&await undoStamp(b.id,shopId,"The friend's stamp was undone",null))await q('update referrals set rewarded_at=null where shop_id=$1 and friend_id=$2',[shopId,friend]);
}
app.post('/api/shop/stamps/:id(\\d{1,9})/undo',SC,h(async(req,res)=>{
  const reason=String(req.body?.reason||'').trim().slice(0,200)||null;
  const r=await undoStamp(+req.params.id,req.uid,reason,req.staff);
  if(r?.visit)await unpayReferral(req.uid,r.customer_id).catch(e=>console.error('referral undo:',e.message));
  if(!r)throw err(409,'This stamp can no longer be undone: its reward was already given, the card was finished, or it is older than 7 days');
  res.json({ok:true});
}));
// the shop's private note about a customer
// the counter adds a birthday the customer never gave (optional, next to the bill). Never overwrites one: only the customer changes it
app.post('/api/shop/customers/:id(\\d{1,9})/birthday',SC,h(async(req,res)=>{const v=birthday(req.body?.birthday);if(!v)throw err(400,'Enter the birthday');
  const c=await one(`update customers c set birthday=$3::date,birthday_set_at=now(),birthday_by='shop' where id=$1 and birthday is null
    and exists(select 1 from cards k where k.customer_id=c.id and k.shop_id=$2) returning id`,[+req.params.id,req.uid,v]);
  if(!c)throw err(409,'This customer already has a birthday');await q('update cards set updated_at=now() where customer_id=$1',[+req.params.id]);res.json({ok:true,birthday:v})}));
app.patch('/api/shop/customers/:id(\\d{1,9})',SCC,h(async(req,res)=>{
  const n=String(req.body?.note??'').trim().slice(0,500);
  if(!await one("update cards set note=nullif($3,''),updated_at=now() where customer_id=$1 and shop_id=$2 returning 1",[+req.params.id,req.uid,n]))throw err(404,'Customer not found');
  res.json({ok:true});
}));
/* ---- staff logins (owner only). The cap follows the plan; logins above it after a downgrade keep working ---- */
app.post('/api/shop/staff',S,limit('acct',10,9e5,req=>req.uid),h(async(req,res)=>{
  const b=req.body||{},name=cleanName(b.name),email=shopEmail(b.email),pw=String(b.password||'');
  if(name.length<2)throw err(400,'Enter their name');if(pwProblem(pw))throw err(400,'Password must be '+pwProblem(pw));
  const L=await limitsOf(req.uid);if((await one('select count(*)::int n from shop_staff where shop_id=$1',[req.uid])).n>=L.staff)throw err(402,`Your ${L.plan[0].toUpperCase()+L.plan.slice(1)} plan includes ${L.staff} staff login${L.staff>1?'s':''}. See Plan & billing for more.`);
  if(await one('select 1 from shops where email=$1',[email]))throw err(409,'This email belongs to a shop account. Use another email for staff.');
  try{await q('insert into shop_staff(shop_id,name,email,pass_hash,can_customers) values($1,$2,$3,$4,$5)',[req.uid,name,email,await hashPw(pw),b.can_customers===true])}
  catch(e){if(e.code==='23505')throw err(409,'This email is already used by a staff login');throw e}
  res.json({ok:true});
}));
// turn access off/on, or set a new password: both sign the staff member out everywhere at once
app.patch('/api/shop/staff/:id(\\d{1,9})',S,h(async(req,res)=>{
  const b=req.body||{},off=typeof b.disabled==='boolean'?b.disabled:null,pw=b.password!=null?String(b.password):null,cu=typeof b.can_customers==='boolean'?b.can_customers:null;
  if(pw!=null&&pwProblem(pw))throw err(400,'Password must be '+pwProblem(pw));
  const r=await one(`update shop_staff set disabled=coalesce($3,disabled),pass_hash=coalesce($4,pass_hash),can_customers=coalesce($5,can_customers),
    token_ver=token_ver+case when $3::boolean is null and $4::text is null then 0 else 1 end where id=$1 and shop_id=$2 returning id`,
    [+req.params.id,req.uid,off,pw&&await hashPw(pw),cu]);
  if(!r)throw err(404,'Staff not found');res.json({ok:true});
}));
async function rewardTier(req){const t=req.body.tier_id;if(t==null||t==='')return null;
  const r=await one('select id from reward_tiers where id=$1 and shop_id=$2',[+t||0,req.uid]);if(!r)throw err(400,'That customer level does not exist');return r.id}
async function rewardBody(req){
  const title=String(req.body.title||'').trim().slice(0,80),n=Math.floor(+req.body.stamps_required);
  if(title.length<2)throw err(400,'Describe the reward');
  if(!(n>=1&&n<=30))throw err(400,'Stamps required must be between 1 and 30');
  return [title,n];
}
// the card always has as many stamps as the biggest active reward
const fitCard=id=>q('update shops set card_size=coalesce((select max(stamps_required) from rewards where shop_id=$1 and active),card_size) where id=$1',[id]);
app.post('/api/shop/rewards',S,h(async(req,res)=>{await q('insert into rewards(shop_id,title,stamps_required,tier_id) values($1,$2,$3,$4)',[req.uid,...await rewardBody(req),await rewardTier(req)]);await fitCard(req.uid);res.json({ok:true})}));
app.patch('/api/shop/rewards/:id(\\d{1,9})',S,h(async(req,res)=>{await q('update rewards set title=$3,stamps_required=$4,tier_id=case when $6 then $5::int else tier_id end where id=$1 and shop_id=$2',[+req.params.id,req.uid,...await rewardBody(req),await rewardTier(req),'tier_id' in req.body]);await fitCard(req.uid);res.json({ok:true})}));
app.delete('/api/shop/rewards/:id(\\d{1,9})',S,h(async(req,res)=>{await q('update rewards set active=false where id=$1 and shop_id=$2',[+req.params.id,req.uid]);await fitCard(req.uid);res.json({ok:true})}));
/* ---- spend levels (max 4). The lowest level is everyone below the first tier and has no name ---- */
const BADGES=['silver','gold','platinum','diamond','rose','emerald'];
// the badge is the level: its name is the badge's name, and each badge is used once per shop
const tierBody=async req=>{const min=money(req.body.min_spend),badge=req.body.badge;
  if(!BADGES.includes(badge))throw err(400,'Pick a badge');if(!min)throw err(400,'Enter the total spend that starts this level');
  if(await one('select 1 from reward_tiers where shop_id=$1 and badge=$2 and id<>$3',[req.uid,badge,+req.params.id||0]))throw err(409,'You already have a '+badge[0].toUpperCase()+badge.slice(1)+' level');
  return [min,badge]};
const tierClash=e=>{if(e.code==='23505')throw err(409,'Another level already starts at this amount');throw e};
app.post('/api/shop/tiers',S,h(async(req,res)=>{const b=await tierBody(req);
  const r=await one('insert into reward_tiers(shop_id,min_spend,badge) select $1,$2,$3 where (select count(*) from reward_tiers where shop_id=$1)<4 returning id',[req.uid,...b]).catch(tierClash);
  if(!r)throw err(400,'You can have up to 4 levels');res.json({ok:true})}));
app.patch('/api/shop/tiers/:id(\\d{1,9})',S,h(async(req,res)=>{await q('update reward_tiers set min_spend=$3,badge=$4 where id=$1 and shop_id=$2',[+req.params.id,req.uid,...await tierBody(req)]).catch(tierClash);res.json({ok:true})}));
// a level with rewards cannot be removed: its rewards would silently become everyone's
app.delete('/api/shop/tiers/:id(\\d{1,9})',S,h(async(req,res)=>{
  if(await one('select 1 from rewards where tier_id=$1 and shop_id=$2 and active',[+req.params.id,req.uid]))throw err(400,'This level still has rewards. Change or remove them first.');
  await q('delete from reward_tiers where id=$1 and shop_id=$2',[+req.params.id,req.uid]);res.json({ok:true})}));
/* ---- bills: logged with a stamp (approve) or on their own. The customer never sees amounts ---- */
app.post('/api/shop/customers/:id(\\d{1,9})/purchases',SCC,limit('purchase',300,36e5,req=>req.uid),h(async(req,res)=>{
  const a=money(req.body.amount);if(!a)throw err(400,'Enter the bill amount');
  const r=await one(`with k as(update cards set spend=spend+$3,updated_at=now() where customer_id=$1 and shop_id=$2 and removed_at is null returning customer_id),
    p as(insert into purchases(shop_id,customer_id,amount) select $2,customer_id,$3 from k returning id),
    d as(insert into shop_days(shop_id,day,sales) select $2,${DAY("$2")},$3 from k on conflict(shop_id,day) do update set sales=shop_days.sales+excluded.sales)
    select (select id from p) id`,[+req.params.id,req.uid,a]);
  if(!r?.id)throw err(404,'Customer not found');res.json({ok:true});
}));
app.get('/api/shop/customers/:id(\\d{1,9})/purchases',SCC,h(async(req,res)=>res.json(await q('select id,amount,created_at from purchases where shop_id=$2 and customer_id=$1 order by id desc limit 20',[+req.params.id,req.uid]))));
// a wrong amount: delete it, the total and that day's sales go back down
app.delete('/api/shop/purchases/:id(\\d{1,9})',S,h(async(req,res)=>{
  const r=await one(`with p as(delete from purchases where id=$1 and shop_id=$2 returning customer_id,amount,created_at),
    k as(update cards c set spend=greatest(0,c.spend-p.amount),updated_at=now() from p where c.customer_id=p.customer_id and c.shop_id=$2),
    d as(update shop_days sd set sales=greatest(0,sd.sales-p.amount) from p where sd.shop_id=$2 and sd.day=(p.created_at at time zone ${TZ("$2")})::date)
    select amount from p`,[+req.params.id,req.uid]);
  if(!r)throw err(404,'Already deleted');res.json({ok:true});
}));
/* ---- card background photo and own stamp picture: shrunk in the shop's browser, checked here like the logo ---- */
const CARD_VER={body:'card_body_ver',stamp:'stamp_img_ver'};
app.put('/api/shop/card-image/:kind(body|stamp)',S,limit('cimg',30,864e5,req=>req.uid),express.raw({type:()=>true,limit:'120kb'}),h(async(req,res)=>{
  const b=Buffer.isBuffer(req.body)?req.body:Buffer.alloc(0),t=IMG.find(([,ok])=>ok(b));if(!t)throw err(400,'Use a JPG, PNG or WebP image');const v=CARD_VER[req.params.kind];
  const r=await one(`with i as(insert into shop_card_images values($1,$2,$3,$4) on conflict(shop_id,kind) do update set type=excluded.type,img=excluded.img)
    update shops set ${v}=${v}+1 where id=$1 returning ${v} ver`,[req.uid,req.params.kind,t[0],b]);
  res.json({ver:r.ver});
}));
app.delete('/api/shop/card-image/:kind(body|stamp)',S,h(async(req,res)=>{const v=CARD_VER[req.params.kind];
  await q(`with i as(delete from shop_card_images where shop_id=$1 and kind=$2) update shops set ${v}=0 where id=$1`,[req.uid,req.params.kind]);res.json({ok:true})}));
app.get('/api/card-img/:id(\\d{1,9})/:kind(body|stamp)',h(async(req,res)=>{
  const l=await one('select type,img from shop_card_images where shop_id=$1 and kind=$2',[+req.params.id,req.params.kind]);if(!l)return res.status(404).end();
  res.set('Cache-Control','public, max-age=31536000, immutable').type(l.type).send(l.img);
}));
/* ---- WhatsApp templates: up to 12 { name, text }; null = back to the built-in ones ---- */
app.put('/api/shop/wa-templates',S,h(async(req,res)=>{
  const t=req.body.templates;let v=null;
  if(t!=null){if(!Array.isArray(t)||t.length>12)throw err(400,'Keep up to 12 templates');
    v=t.map(x=>({name:String(x?.name||'').trim().slice(0,30),text:String(x?.text||'').trim().slice(0,1000)}));
    if(v.some(x=>!x.name||!x.text))throw err(400,'Every template needs a name and a message')}
  await q('update shops set wa_templates=$2::jsonb where id=$1',[req.uid,v&&JSON.stringify(v)]);res.json({ok:true,templates:v});
}));
// redeem by tapping in the list, or by scanning the customer's reward QR (which carries the code as a check)
app.post('/api/shop/claims/:id(\\d{1,9})/redeem',SC,h(async(req,res)=>{
  const code=req.body&&typeof req.body.code==='string'?req.body.code:null;
  const r=await one(`with l as(update claims set status='redeemed',redeemed_at=now(),updated_at=now(),redeemed_by=$4 where id=$1 and shop_id=$2 and status='earned'
      and ($3::text is null or code=$3) and exists(select 1 from shops where id=$2 and not paused) returning customer_id,cycle),
    z as(select card_size from shops where id=$2),
    k as(update cards set redeemed=redeemed+1,updated_at=now(),stamps=case when l.cycle=cards.cycles and cards.stamps>=z.card_size then 0 else cards.stamps end,
      cycles=cards.cycles+(l.cycle=cards.cycles and cards.stamps>=z.card_size)::int from l,z where cards.customer_id=l.customer_id and cards.shop_id=$2),
    d as(insert into shop_days(shop_id,day,redeemed) select $2,${DAY("$2")},1 from l on conflict(shop_id,day) do update set redeemed=shop_days.redeemed+1)
    select customer_id from l`,[+req.params.id,req.uid,code,req.staff]);
  if(!r)throw err(404,'Reward not available (already redeemed, or the program is paused)');res.json({ok:true});
}));
// add one or many customers (typed in, or from a CSV/Excel list): creates their cards automatically
app.post('/api/shop/customers/import',S,limit('import',30,36e5,req=>req.uid),h(async(req,res)=>{
  const rows=Array.isArray(req.body.rows)?req.body.rows:[];if(!rows.length)throw err(400,'No customers to add');if(rows.length>2000)throw err(400,'Please import 2000 customers or fewer at a time');
  const sh=await one('select card_size,country from shops where id=$1',[req.uid]),seen=new Set(),ok=[],bad=[];
  rows.forEach((r,i)=>{const p=r.phone?normPhone(r.phone,sh.country):null,e0=cleanEmail(r.email),e=EMAIL.test(e0)?e0:null,n=cleanName(r.name)||'Customer',st=Math.min(Math.max(parseInt(r.stamps)||0,0),sh.card_size-1),row=r.row||i+1;
    if(r.phone&&!p&&!e)bad.push({row,reason:'Invalid mobile number'});else if(!p&&!e)bad.push({row,reason:'No valid phone or email'});
    else if(seen.has(p)||seen.has(e))bad.push({row,reason:'Duplicate in the list'});else{if(p)seen.add(p);if(e)seen.add(e);ok.push([p,e,n,st])}});
  if(!ok.length)return res.json({total:rows.length,cards_added:0,already:0,invalid:bad});
  // a row matches an existing customer by phone OR email; one card per customer even if two rows point at them
  const r=await one(`with input as(select * from unnest($1::text[],$5::text[],$2::text[],$3::int[]) as t(phone,email,name,stamps)),
    ins as(insert into customers(phone,email,name) select phone,email,name from input i
      where not exists(select 1 from customers c where c.phone=i.phone or c.email=i.email) on conflict do nothing returning id,phone,email),
    allc as(select id,phone,email from ins union select c.id,c.phone,c.email from customers c join input i on i.phone=c.phone or i.email=c.email where c.status='active'),
    cd as(insert into cards(customer_id,shop_id,stamps,visits) select distinct on(a.id) a.id,$4,i.stamps,i.stamps from allc a join input i on i.phone=a.phone or i.email=a.email
      on conflict(customer_id,shop_id) do update set removed_at=null,stamps=excluded.stamps,updated_at=now() where cards.removed_at is not null returning customer_id),
    nd as(insert into shop_days(shop_id,day,new_customers) select $4,${DAY("$4")},count(*) from cd having count(*)>0
      on conflict(shop_id,day) do update set new_customers=shop_days.new_customers+excluded.new_customers)
    select (select count(*) from cd)::int cards_added`,[ok.map(x=>x[0]),ok.map(x=>x[2]),ok.map(x=>x[3]),req.uid,ok.map(x=>x[1])]);
  // whether a number already used the app is NOT returned: that would leak other shops' customers
  res.json({total:rows.length,cards_added:r.cards_added,already:ok.length-r.cards_added,invalid:bad});
}));
// remove = hide the card and clear its stamps. Rewards already given stay in the shop's history
app.delete('/api/shop/customers/:id(\\d{1,9})',S,h(async(req,res)=>{
  await q(`with a as(update stamp_requests set status='declined',decided_at=now() where customer_id=$1 and shop_id=$2 and status='pending')
    update cards set removed_at=now(),stamps=0,updated_at=now() where customer_id=$1 and shop_id=$2`,[+req.params.id,req.uid]);
  res.json({ok:true});
}));
/* ---- account ---- */
const reauth=async(req)=>{const s=await one('select * from shops where id=$1',[req.uid]);if(!await checkPw(String(req.body.current||''),s.pass_hash))throw err(401,'Current password is wrong');return s};
app.post('/api/shop/password',S0,limit('acct',10,9e5,req=>req.uid),h(async(req,res)=>{
  await reauth(req);const pw=String(req.body.password||'');if(pwProblem(pw))throw err(400,'New password must be '+pwProblem(pw));
  // bumping token_ver signs out every other device; this one gets a fresh cookie
  startSession(res,'shop',await one('update shops set pass_hash=$2,token_ver=token_ver+1 where id=$1 returning id,token_ver',[req.uid,await hashPw(pw)]));res.json({ok:true});
}));
app.post('/api/shop/email',S0,limit('acct',10,9e5,req=>req.uid),h(async(req,res)=>{
  await reauth(req);const email=shopEmail(req.body.email);
  if(await one('select 1 from shops where email=$1 and id<>$2',[email,req.uid]))throw err(409,'This email is already registered');
  res.json(await sendCode('shop_email',req.uid,email,{ip:req.ip,newEmail:email})); // the new address must be confirmed first
}));
app.post('/api/shop/email/verify',S0,h(async(req,res)=>{
  const r=await useCode(req.body.ticket,req.body.code,'shop_email');if(r.subject_id!==req.uid)throw err(400,'This code has expired. Ask for a new one.');
  try{await q('update shops set email=$2 where id=$1',[req.uid,r.email])}catch(e){if(e.code==='23505')throw err(409,'This email is already registered');throw e}
  res.json({ok:true});
}));
// delete the shop: a code goes to the login email; entering it erases the shop and everything it holds (cards, staff, history).
// Customers keep their own accounts. A Paddle subscription that still renews must be cancelled first: we never touch it from here
const renewing=async s=>{if(!PADDLE||!s.paddle_sub)return false;const sub=await paddle('/subscriptions/'+encodeURIComponent(s.paddle_sub));
  return ['active','trialing','past_due'].includes(sub.status)&&sub.scheduled_change?.action!=='cancel'};
const RENEWING='Cancel your subscription first (Plan → Manage subscription). You can delete your account once it is cancelled.';
app.post('/api/shop/delete',S0,limit('acct',10,9e5,req=>req.uid),h(async(req,res)=>{
  const s=await one('select id,name,email,paddle_sub from shops where id=$1',[req.uid]);if(await renewing(s))throw err(409,RENEWING);
  res.json(await sendCode('shop_delete',s.id,s.email,{ip:req.ip,subjectLine:`Confirm deleting your ${BRAND} account`,
    body:c=>`Your code to delete the ${BRAND} account for ${s.name} is ${c}\n\nThis permanently deletes your card, customer list, rewards, staff logins and history. It works for 15 minutes.\n\nIf you did not ask for this, do not share the code, and change your password.`}));
}));
app.post('/api/shop/delete/confirm',S0,h(async(req,res)=>{
  const r=await useCode(req.body.ticket,req.body.code,'shop_delete');if(r.subject_id!==req.uid)throw err(400,'This code has expired. Ask for a new one.');
  const s=await one('select id,name,email,paddle_sub from shops where id=$1',[req.uid]);if(!s)throw err(404,'Account not found');if(await renewing(s))throw err(409,RENEWING);
  await q('delete from shops where id=$1',[s.id]); // every shop table cascades
  await q(`delete from email_codes where subject_id=$1 and purpose like 'shop%'`,[s.id]);
  clear(res,'shop');clear(res,'staff');
  await sendMail(s.email,`Your ${BRAND} account is deleted`,`The ${BRAND} account for ${s.name} and all its data have been deleted. Copies in our backups are removed within 90 days.\n\nThank you for using ${BRAND}.`).catch(e=>console.error('delete mail',e.message));
  res.json({ok:true});
}));
// an existing shop accepts the current Terms + DPA (the one-time "I agree" screen). The version must match, so an old open tab cannot accept an older text
app.post('/api/shop/agree',S0,h(async(req,res)=>{if(req.body?.version!==LEGAL_VER)throw err(409,'The agreement was updated. Reload the page to read the latest version.');
  await agree(req,req.uid,'prompt');res.json({ok:true,version:LEGAL_VER})}));
app.post('/api/shop/logout-all',S0,h(async(req,res)=>{startSession(res,'shop',await one('update shops set token_ver=token_ver+1 where id=$1 returning id,token_ver',[req.uid]));res.json({ok:true})}));
/* ---- notifications composer: who can be reached, and sending (owner only). 2 a week, never at night (shop's time 9:00 to 21:00) ---- */
// who gets a message. pick = the customers the shop chose ($2, a list of ids). active/lapsed/ready: messages planned before Design D
const AUD={all:'true',away:"coalesce(k.last_visit,k.created_at)<=now()-interval '30 days'",
  close:"(select s.card_type='stamp' and s.card_size-k.stamps between 1 and 2 from shops s where s.id=k.shop_id)",new:"k.created_at>now()-interval '30 days'",
  reg:"k.visits>=3 and k.last_visit>now()-interval '60 days'",pick:'k.customer_id=any($2::int[])',
  active:"k.last_visit>now()-interval '30 days'",lapsed:"coalesce(k.last_visit,k.created_at)<=now()-interval '30 days'",
  ready:"exists(select 1 from claims l where l.customer_id=k.customer_id and l.shop_id=k.shop_id and l.status='earned')"};
const AUD_D=['all','away','close','new','reg','pick'];
// push one payload to many phones in batches of 100; dead subscriptions are removed. Returns how many phones got it
async function pushMany(subs,payload){let ok=0;
  // ponytail: one request sends to all phones; a queue is needed past ~20k subscribers (Vercel time limit)
  for(let i=0;i<subs.length;i+=100)await Promise.all(subs.slice(i,i+100).map(p=>webpush.sendNotification({endpoint:p.endpoint,keys:{p256dh:p.p256dh,auth:p.auth}},payload,{TTL:86400,timeout:5000})
    .then(()=>ok++,e=>(e.statusCode===404||e.statusCode===410)&&q('delete from customer_push where endpoint=$1',[p.endpoint]))));
  return ok}
async function sendMsg(m,name){
  const subs=await q(`select p.endpoint,p.p256dh,p.auth ${REACH.replace('from cards k','from cards k join customer_push p on p.customer_id=k.customer_id')} and ${AUD[m.audience]} limit 20000`,[m.shop_id,m.ids||[]]);
  const ok=await pushMany(subs,JSON.stringify({t:'msg',title:m.title?name+': '+m.title:name,body:m.body,url:'/card#card/'+m.shop_id}));
  await q("update shop_messages set reached=$2,status='sent' where id=$1",[m.id,ok]);return ok}
/* automatic messages: each rule picks customers by a condition; k makes each occasion unique, so nobody gets the same one twice.
   A customer gets at most one automatic message every 3 days (all rules together) */
const AUTO={
  welcome:{t:'Welcome',b:'Thanks for joining! Your card is on your phone now.',w:"k.created_at>now()-interval '2 days'",k:"'1'"},
  winback:{t:'We miss you',b:'It has been a while. Come back this week and collect your next stamp.',w:"coalesce(k.last_visit,k.created_at) between now()-interval '60 days' and now()-interval '30 days'",k:"coalesce(k.last_visit,k.created_at)::date::text"},
  close:{t:'Almost there',b:'Just a visit or two more to your next reward.',w:"s.card_type='stamp' and s.card_size-k.stamps between 1 and 2",k:"k.cycles::text"},
  unused:{t:'Your reward is waiting',b:'Show your card at the counter to claim it.',w:"exists(select 1 from claims l where l.customer_id=k.customer_id and l.shop_id=k.shop_id and l.status='earned' and l.earned_at<now()-interval '7 days')",
    k:"(select min(l.id) from claims l where l.customer_id=k.customer_id and l.shop_id=k.shop_id and l.status='earned')::text"},
  birthday:{t:'Happy birthday',b:'Happy birthday! A treat is waiting for you at the counter.',w:"c.birthday is not null and to_char(c.birthday,'MM-DD')=to_char(now() at time zone s.timezone,'MM-DD')",k:"extract(year from now() at time zone s.timezone)::text"}};
// due scheduled messages and automatic messages for one shop. At most every 10 min, only 9:00 to 21:00 shop time, only on a plan with messages
async function msgTick(id){if(!webpush)return;
  const s=await one(`update shops set auto_at=now() where id=$1 and (auto_at is null or auto_at<now()-interval '10 minutes') and status='active' and not paused
    and extract(hour from now() at time zone timezone) between 9 and 20 returning name,auto_msgs`,[id]);
  if(!s||!(await limitsOf(id)).msgs)return;
  for(const m of await q("update shop_messages set status='sent' where shop_id=$1 and status='scheduled' and send_at<=now() returning id,shop_id,title,body,audience,ids",[id]))await sendMsg(m,s.name);
  for(const[r,a]of Object.entries(AUTO)){const o=s.auto_msgs?.[r];if(!o?.on)continue;
    const subs=await q(`with x as(select k.customer_id,${a.k} key from cards k join customers c on c.id=k.customer_id join shops s on s.id=k.shop_id
        where k.shop_id=$1 and k.removed_at is null and c.status='active' and c.marketing_ok and exists(select 1 from customer_push p where p.customer_id=c.id) and ${a.w}
        and not exists(select 1 from auto_sent z where z.shop_id=$1 and z.customer_id=k.customer_id and (z.rule=$2 and z.k=${a.k} or z.created_at>now()-interval '3 days')) limit 1000),
      i as(insert into auto_sent(shop_id,customer_id,rule,k) select $1,customer_id,$2,key from x where key is not null on conflict do nothing returning customer_id)
      select p.endpoint,p.p256dh,p.auth from i join customer_push p on p.customer_id=i.customer_id`,[id,r]);
    if(subs.length)await pushMany(subs,JSON.stringify({t:'msg',title:s.name+': '+a.t,body:o.b||a.b,url:'/card#card/'+id}))}}
app.put('/api/shop/auto',S,h(async(req,res)=>{const b=req.body||{},r=b.rule;if(!AUTO[r])throw err(400,'Unknown message');
  const v={on:!!b.on,b:String(b.b||'').trim().slice(0,160)};
  const m=await one(`update shops set auto_msgs=auto_msgs||jsonb_build_object($2::text,$3::jsonb) where id=$1 returning auto_msgs`,[req.uid,r,JSON.stringify(v)]);res.json({auto:m.auto_msgs})}));
// the shop's own message ideas: up to 12 {name,text}; null puts the built-in ones back
app.put('/api/shop/msg-templates',S,h(async(req,res)=>{const t=req.body?.templates;
  const v=t==null?null:(Array.isArray(t)?t:[]).slice(0,12).map(x=>({name:String(x?.name||'').trim().slice(0,30),text:String(x?.text||'').trim().slice(0,240)})).filter(x=>x.name&&x.text.length>1);
  await q('update shops set msg_templates=$2 where id=$1',[req.uid,v&&JSON.stringify(v)]);res.json({templates:v})}));
app.delete('/api/shop/notify/:id',S,h(async(req,res)=>{
  const m=await one("update shop_messages set status='cancelled' where id=$1 and shop_id=$2 and status='scheduled' returning id",[+req.params.id||0,req.uid]);
  if(!m)throw err(404,'That message was already sent');res.json({ok:true})}));
const REACH=`from cards k join customers c on c.id=k.customer_id where k.shop_id=$1 and k.removed_at is null and c.status='active' and c.marketing_ok
  and exists(select 1 from customer_push p where p.customer_id=c.id)`;
app.get('/api/shop/notify',S,h(async(req,res)=>{const [n,list]=await Promise.all([
  one(`select ${AUD_D.filter(k=>k!=='pick').map(k=>`count(*) filter(where ${AUD[k]})::int "${k}"`).join(',')},(select count(*)::int from cards where shop_id=$1 and removed_at is null) total ${REACH}`,[req.uid]),
  q("select id,title,body,audience,reached,status,send_at,created_at,cardinality(ids) picked from shop_messages where shop_id=$1 and status<>'cancelled' order by id desc limit 10",[req.uid])]);
  const used=list.filter(m=>Date.now()-new Date(m.created_at)<7*864e5).length,L=await limitsOf(req.uid),a=await one('select auto_msgs,timezone from shops where id=$1',[req.uid]);
  res.json({reach:n,list,left:Math.max(0,L.msgs-used),week:L.msgs,plan:L.plan,push:!!webpush,tz:a.timezone,
    auto:Object.entries(AUTO).map(([k,v])=>({k,t:v.t,def:v.b,on:!!a.auto_msgs[k]?.on,b:a.auto_msgs[k]?.b||''}))})}));
app.post('/api/shop/notify',S,limit('notify',10,36e5,req=>req.uid),h(async(req,res)=>{
  const b=req.body||{},title=String(b.title||'').trim().slice(0,50),body=String(b.body||'').trim().slice(0,240),a=AUD_D.includes(b.audience)?b.audience:null;
  if(!webpush)throw err(503,'Notifications are not set up on this server yet.');
  if(body.length<2)throw err(400,'Write the message');if(!a)throw err(400,'Pick who gets it');
  // chosen people: only this shop's own customers count (checked when it is sent: AUD.pick joins on the shop's cards)
  const ids=a==='pick'?[...new Set((Array.isArray(b.ids)?b.ids:[]).map(Number).filter(n=>Number.isInteger(n)&&n>0))].slice(0,5000):null;
  if(a==='pick'&&!ids.length)throw err(400,'Choose at least one person');
  const at=b.send_at?new Date(b.send_at):null;if(at&&!(at>Date.now()&&at<Date.now()+30*864e5))throw err(400,'Pick a time in the next 30 days');
  const s=await one(`select name,extract(hour from coalesce($2::timestamptz,now()) at time zone timezone)::int h,(select count(*)::int from shop_messages where shop_id=$1 and status<>'cancelled' and created_at>now()-interval '7 days') wk from shops where id=$1`,[req.uid,at]);
  const L=await limitsOf(req.uid);if(!L.msgs)throw err(402,'Notifications come with the Growth plan. See Plan & billing.');
  if(s.wk>=L.msgs)throw err(429,`You can send ${L.msgs} messages a week. Customers who get too many turn notifications off.`);
  if(s.h<9||s.h>=21)throw err(409,'Messages can be sent between 9:00 and 21:00 your time, so nobody is woken up.');
  const m=await one('insert into shop_messages(shop_id,title,body,audience,reached,status,send_at,ids) values($1,$2,$3,$4,0,$5,$6,$7) returning id,shop_id,title,body,audience,ids',[req.uid,title,body,a,at?'scheduled':'sent',at,ids]);
  if(at)return res.json({scheduled:true});
  res.json({reached:await sendMsg(m,s.name)});
}));
// the shop's spot on the map: both numbers, or both null to remove it
app.put('/api/shop/location',S,h(async(req,res)=>{const{lat,lng}=req.body||{};
  if(lat===null&&lng===null){await q('update shops set lat=null,lng=null where id=$1',[req.uid]);return res.json({ok:true})}
  if(!(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180))throw err(400,'Pick your shop on the map');
  await q('update shops set lat=$2,lng=$3 where id=$1',[req.uid,+lat.toFixed(6),+lng.toFixed(6)]);res.json({ok:true})}));
app.post('/api/shop/push',SC0,limit('push',20,36e5,req=>req.uid),h(async(req,res)=>{
  const b=req.body||{},e=String(b.endpoint||''),k=b.keys||{};
  if(!webpush||e.length>800||!PUSH_HOST.test(e)||!/^[\w-]{20,200}$/.test(k.p256dh||'')||!/^[\w-]{8,100}$/.test(k.auth||''))throw err(400,'Notifications are not available');
  await q(`with a as(insert into push_subs(endpoint,shop_id,p256dh,auth) values($1,$2,$3,$4) on conflict(endpoint) do update set shop_id=$2,p256dh=$3,auth=$4)
    delete from push_subs where shop_id=$2 and endpoint<>$1 and endpoint not in(select endpoint from push_subs where shop_id=$2 order by created_at desc limit 9)`,[e,req.uid,k.p256dh,k.auth]);
  res.json({ok:true});
}));

/* ---- daily housekeeping (Vercel Cron calls this once a day; any other scheduler can too) ---- */
app.get('/api/cron/daily',h(async(req,res)=>{
  if(!process.env.CRON_SECRET||req.headers.authorization!==`Bearer ${process.env.CRON_SECRET}`)return res.status(401).end();
  await q(`delete from rate_limits where reset_at<now()`);
  await q(`update password_resets set status='expired',resolved_at=now() where status='pending' and requested_at<now()-interval '2 days'`);
  await q(`delete from email_codes where expires_at<now()-interval '1 day'`);
  await q(`delete from shops where email_verified_at is null and created_at<now()-interval '7 days'`); // sign-ups never confirmed
  await q(`delete from stamp_requests where status='declined' and decided_at<now()-interval '180 days'`);
  // stamp expiry: no visit for the shop's N months = the stamps are wiped and a new card starts. Rewards already earned stay
  const exp=await q(`update cards k set stamps=0,cycles=k.cycles+1,updated_at=now() from shops s where s.id=k.shop_id and s.stamp_expiry_months is not null
    and k.stamps>0 and k.removed_at is null and coalesce(k.last_visit,k.created_at)<now()-make_interval(months=>s.stamp_expiry_months) returning 1`);
  // birthday stamps: once a year, at the start of the birthday week (the 7 days up to the birthday) in the shop's time zone.
  // bday_year = the year of that birthday, so a 2 January birthday given on 28 December is not given again on 1 January
  // the gift is the shop's pick: stamps, one of its rewards or its own text (a reward waits 14 days). The birthday must have been
  // on the card for 30 days, so changing it (or joining "on my birthday") never pays out at once
  await q(`update claims set status='void',updated_at=now() where status='earned' and expires_at<now()`);
  const bd=await q(`with t as(select id,bday_kind kind,birthday_stamps n,(now() at time zone timezone)::date d0 from shops where (bday_kind='stamps' and birthday_stamps>0 or bday_kind='reward' and bday_reward is not null or bday_kind='own' and bday_text is not null)
      and status='active' and not paused and (trial_ends>now() or paid_until>now())),
    x as(select k.customer_id,t.id shop_id,t.n,t.kind,extract(year from g)::int y from t join cards k on k.shop_id=t.id and k.removed_at is null
      join customers c on c.id=k.customer_id and c.status='active' and c.birthday is not null and c.birthday_set_at<now()-interval '30 days'
      cross join lateral generate_series(t.d0,t.d0+6,interval '1 day') g
      where to_char(g,'MM-DD')=to_char(c.birthday,'MM-DD') and k.bday_year is distinct from extract(year from g)::int)
    update cards k set bday_year=x.y from x where k.customer_id=x.customer_id and k.shop_id=x.shop_id returning x.customer_id,x.shop_id,x.n,x.kind`);
  for(const b of bd)await(b.kind==='stamps'?giveBonus(b.shop_id,b.customer_id,b.n,'birthday'):birthdayGift(b.shop_id,b.customer_id)); // ponytail: one by one; batch it if thousands a day
  // messages for shops whose dashboard was not open today (open dashboards run msgTick on sync)
  for(const{id}of await q("select id from shops where auto_msgs<>'{}' or exists(select 1 from shop_messages m where m.shop_id=shops.id and m.status='scheduled' and m.send_at<=now())"))await msgTick(id).catch(e=>console.error('msgTick',id,e.message));
  res.json({ok:true,expired:exp.length,birthdays:bd.length});
}));

/* ================= PAGES (on Vercel these are served by the CDN, see vercel.json) ================= */
const pub=f=>(q,r)=>r.sendFile(path.join(__dirname,'public',f));
// uptime monitors call this: it answers only when the database does
app.get('/healthz',h(async(q,r)=>{await one('select 1');r.set('Cache-Control','no-store').send('ok')}));
// public website = static pages built by site/build.js. App pages: /card (customers), /shop /login /staff /counter (shops), /start (sign-up studio)
app.get(['/card','/s/:slug'],pub('customer.html'));app.get(['/shop','/login','/staff','/counter'],pub('shop.html'));app.get('/start',pub('start.html'));app.get('/privacy',pub('privacy.html'));
// /blog, /for, /features, /card-types are a page AND a folder: serve the page (static would redirect to a folder with no index). Vercel's cleanUrls did this
app.use(express.static(path.join(__dirname,'public'),{maxAge:PROD?'1h':0,extensions:['html']}));
app.use('/api',(q,r)=>r.status(404).json({error:'Not found'}));
app.use((e,req,res,next)=>{if(e.type==='entity.too.large')e=err(413,'That file is too large');if(!e.status)console.error(e);res.status(e.status||500).json({error:e.status?e.message:'Server error. Please try again.',code:e.code})});
if(PROD&&!process.env.BASE_URL)console.warn('BASE_URL is not set: QR codes will use whatever host the request came in on');
module.exports=app;
