/* One-off: create the Stampwise product and its 3 monthly prices in Paddle, then write paddle-prices.json.
   Run again only to change prices (it makes new prices; old subscribers keep theirs).
     node scripts/paddle-setup.js          uses PADDLE_API_KEY and PADDLE_ENV (sandbox|live) from .env
   Each price: EUR base (same as migrations/018) before tax, plus a local price for every country whose currency Paddle supports,
   converted at today's rate and rounded up the same way as the pricing page. Countries with other currencies pay EUR. */
require('dotenv').config();
const fs=require('fs'),path=require('path');
const {COUNTRIES}=require('../public/countries.js'),{roundUp}=require('../public/plans.js');
const ENV=process.env.PADDLE_ENV==='live'?'live':'sandbox',KEY=process.env.PADDLE_API_KEY;
if(!KEY)throw new Error('Set PADDLE_API_KEY in .env');
const API=ENV==='live'?'https://api.paddle.com':'https://sandbox-api.paddle.com';
const PADDLE_CUR=['USD','EUR','GBP','JPY','AUD','CAD','CHF','HKD','SGD','SEK','ARS','BRL','CLP','CNY','COP','CZK','DKK','HUF','ILS','INR','KRW','MXN','NOK','NZD','PEN','PLN','THB','TRY','TWD','UAH','VND','ZAR'];
const EUR=[25,45,75]; // starter, growth, premium per month before tax; keep in step with plan_prices
const NO_CENTS=new Set(['JPY','KRW','CLP','VND']); // Paddle amounts are in the smallest unit; these have none
const call=async(p,body)=>{const r=await fetch(API+p,{method:'POST',headers:{Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();if(!r.ok)throw new Error(p+' '+r.status+' '+JSON.stringify(j.error||j));return j.data};
(async()=>{
  const rates=(await (await fetch('https://open.er-api.com/v6/latest/EUR')).json()).rates;
  const amounts={EUR:EUR};
  for(const c of PADDLE_CUR)if(c!=='EUR'&&rates[c])amounts[c]=amounts.EUR.map(u=>roundUp(u*rates[c]));
  const byCur={};for(const {cc,cur} of COUNTRIES)if(amounts[cur]&&cur!=='EUR')(byCur[cur]=byCur[cur]||[]).push(cc);
  const minor=(c,v)=>String(NO_CENTS.has(c)?v:v*100);
  const product=await call('/products',{name:'Stampwise',tax_category:'saas',description:'Digital loyalty cards for small shops'});
  const ids={};
  for(const [i,plan] of ['starter','growth','premium'].entries())ids[plan]=(await call('/prices',{product_id:product.id,name:plan[0].toUpperCase()+plan.slice(1),
    description:`${plan} monthly`,tax_mode:'external',billing_cycle:{interval:'month',frequency:1},
    unit_price:{amount:minor('EUR',amounts.EUR[i]),currency_code:'EUR'},
    unit_price_overrides:Object.entries(byCur).map(([c,ccs])=>({country_codes:ccs,unit_price:{amount:minor(c,amounts[c][i]),currency_code:c}}))})).id;
  const f=path.join(__dirname,'..','paddle-prices.json'),all=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};
  all[ENV]={product:product.id,ids,amounts,made:new Date().toISOString().slice(0,10)};fs.writeFileSync(f,JSON.stringify(all,null,1)+'\n');
  console.log(ENV,'prices',ids,'\nwritten to paddle-prices.json; commit it');
})().catch(e=>{console.error(e.message);process.exit(1)});
