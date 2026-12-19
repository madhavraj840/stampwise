/* Public website: small touches only. The pages work without it. */
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const h=$('.hdr');if(h){const f=()=>h.classList.toggle('sc',scrollY>8);addEventListener('scroll',f,{passive:true});f()}
// home: tap the shop poster to give a stamp. The stamp drops, squashes on impact and settles; an ink ring spreads.
// The 10th shows the reward; the next tap starts a new card with 1 stamp.
const po=$('#poster');
if(po){const slots=[...po.querySelectorAll('.slots i')],pc=$('#pc'),still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let n=slots.filter(i=>i.classList.contains('on')).length;
  const show=()=>{slots.forEach((s,i)=>s.classList.toggle('on',i<n));pc.textContent=n;po.classList.toggle('full',n===slots.length)};
  const give=()=>{if(n>=slots.length){n=1;show();return}
    const d=slots[n];n++;show();if(still)return;
    d.animate([{transform:'translateY(-30%) scale(1.7) rotate(-14deg)',opacity:0},{transform:'scale(1.16,.84)',opacity:1,offset:.55},{transform:'scale(.97,1.03)',offset:.78},{transform:'none',opacity:1}],{duration:380,easing:'cubic-bezier(.32,.72,0,1)'});
    const r=document.createElement('b');r.className='ink-ring';d.appendChild(r);
    r.animate([{transform:'scale(.8)',opacity:.5},{transform:'scale(1.7)',opacity:0}],{duration:420,delay:200,easing:'cubic-bezier(.32,.72,0,1)',fill:'both'}).finished.then(()=>r.remove())};
  po.addEventListener('click',give);po.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();give()}})}
// phone menu: closing plays the circle back into the button before the menu really closes
const mn=$('.menu');if(mn)mn.querySelector('summary').addEventListener('click',e=>{if(!mn.open||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  e.preventDefault();mn.classList.add('closing');setTimeout(()=>{mn.open=false;mn.classList.remove('closing')},300)});
// pricing: one price list, converted by the server into the visitor's currency (from their country)
// the list only changes what is shown: Paddle charges in the currency of the country the shop is in
const cs=$('#curs'),loadPrices=c=>fetch('/api/plans'+(c?'?cur='+c:'')).then(r=>r.json()).then(({currency,currencies,prices})=>{const f=new Intl.NumberFormat(undefined,{style:'currency',currency,currencyDisplay:'narrowSymbol',maximumFractionDigits:0});
  prices.forEach(p=>{const e=$(`.pr[data-plan="${p.plan}"]`);if(e)e.innerHTML=f.format(p.monthly)+' <small>/ month</small>'});
  if(!cs.options.length){let n;try{n=new Intl.DisplayNames(undefined,{type:'currency'})}catch(e){}cs.innerHTML=currencies.map(x=>`<option value="${x}">${x}${n?' · '+n.of(x):''}</option>`).join('')}
  cs.value=currency}).catch(()=>{});
if(cs){loadPrices();cs.onchange=()=>loadPrices(cs.value)}
// help search: filter questions as you type
const q=$('#hq');if(q)q.addEventListener('input',()=>{const v=q.value.trim().toLowerCase();
  $$('.hgroup details').forEach(d=>{const ok=!v||d.textContent.toLowerCase().includes(v);d.hidden=!ok;if(v&&ok)d.open=true});
  $$('.hgroup').forEach(g=>g.hidden=!g.querySelector('details:not([hidden])'))});
})();
