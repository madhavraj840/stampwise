/* One-off: create the Stampwise product and its 3 monthly prices in Paddle, then write paddle-prices.json.
   Run again only to change prices (it makes new prices; old subscribers keep theirs).
     node scripts/paddle-setup.js          uses PADDLE_API_KEY and PADDLE_ENV (sandbox|live) from .env
   Each price: USD base (same as migrations/022), TAX INCLUDED (the shop pays exactly the price shown; Paddle takes tax out of it),
   plus a local price for every country whose currency Paddle supports, converted at today's rate and rounded up the same way
   as the pricing page. Countries with other currencies pay USD. Re-uses the product already in paddle-prices.json. */
require('dotenv').config();
const fs=require('fs'),path=require('path');
const {COUNTRIES}=require('../public/countries.js'),{roundUp}=require('../public/plans.js');
const ENV=process.env.PADDLE_ENV==='live'?'live':'sandbox',KEY=process.env.PADDLE_API_KEY;
if(!KEY)throw new Error('Set PADDLE_API_KEY in .env');
const API=ENV==='live'?'https://api.paddle.com':'https://sandbox-api.paddle.com';
const PADDLE_CUR=['USD','EUR','GBP','JPY','AUD','CAD','CHF','HKD','SGD','SEK','ARS','BRL','CLP','CNY','COP','CZK','DKK','HUF','ILS','INR','KRW','MXN','NOK','NZD','PEN','PLN','THB','TRY','TWD','UAH','VND','ZAR'];
const USD=[30,54,90]; // starter, growth, premium per month, tax included (25/45/75 + 20%); keep in step with plan_prices
const NO_CENTS=new Set(['JPY','KRW','CLP','VND']); // Paddle amounts are in the smallest unit; these have none
const call=async(p,body)=>{const r=await fetch(API+p,{method:'POST',headers:{Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();if(!r.ok)throw new Error(p+' '+r.status+' '+JSON.stringify(j.error||j));return j.data};
(async()=>{
  // a safe rate, not today's: the weakest rate of the last 30 days (ECB, via Frankfurter), else today's + 5%; INR fixed at 100 per USD.
  // So after tax the shop's price still covers the USD price on a bad day.
  const today=(await (await fetch('https://open.er-api.com/v6/latest/USD')).json()).rates,to=new Date(),from=new Date(to-30*864e5),d=x=>x.toISOString().slice(0,10);
  const hist=(await (await fetch(`https://api.frankfurter.dev/v1/${d(from)}..${d(to)}?base=USD`)).json()).rates,days=Object.values(hist);
  const FIXED={INR:100},rates={};
  for(const c of PADDLE_CUR)rates[c]=FIXED[c]||Math.max(0,...days.map(r=>r[c]||0))||(today[c]&&today[c]*1.05);
  const amounts={USD};
  for(const c of PADDLE_CUR)if(c!=='USD'&&rates[c])amounts[c]=amounts.USD.map(u=>roundUp(u*rates[c]));
  const byCur={};for(const {cc,cur} of COUNTRIES)if(amounts[cur]&&cur!=='USD')(byCur[cur]=byCur[cur]||[]).push(cc);
  const minor=(c,v)=>String(NO_CENTS.has(c)?v:v*100);
  const f=path.join(__dirname,'..','paddle-prices.json'),all=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};
  const product=all[ENV]?.product?{id:all[ENV].product}:await call('/products',{name:'Stampwise',tax_category:'saas',description:'Digital loyalty cards for small shops'});
  const ids={};
  for(const [i,plan] of ['starter','growth','premium'].entries())ids[plan]=(await call('/prices',{product_id:product.id,name:plan[0].toUpperCase()+plan.slice(1),
    description:`${plan} monthly`,tax_mode:'internal',billing_cycle:{interval:'month',frequency:1},
    unit_price:{amount:minor('USD',amounts.USD[i]),currency_code:'USD'},
    unit_price_overrides:Object.entries(byCur).map(([c,ccs])=>({country_codes:ccs,unit_price:{amount:minor(c,amounts[c][i]),currency_code:c}}))})).id;
  all[ENV]={product:product.id,ids,amounts,made:new Date().toISOString().slice(0,10)};fs.writeFileSync(f,JSON.stringify(all,null,1)+'\n');
  console.log(ENV,'prices',ids,'\nwritten to paddle-prices.json; commit it');
})().catch(e=>{console.error(e.message);process.exit(1)});
