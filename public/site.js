/* Public website: small touches only. The pages work without it. */
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const h=$('.hdr');if(h){const f=()=>h.classList.toggle('sc',scrollY>8);addEventListener('scroll',f,{passive:true});f()}
// hero: tap the card to give a stamp
const st=$('#stage .front');
if(st){let n=st.querySelectorAll('.wc-dots i.on').length;const dots=st.querySelectorAll('.wc-dots i'),t=$('#stage .toast'),hint=$('#stage .hint');
  const give=()=>{if(n>=dots.length){dots.forEach((d,i)=>{if(i>=2){d.className=i===dots.length-1?'gift':'';d.innerHTML=i===dots.length-1?GIFT:''}});n=2;const ft=st.querySelector('.wc-foot .r b');if(ft)ft.textContent=(dots.length-n)+' more to a free slice';t.classList.remove('on');return}
    const d=dots[n];d.className='on pressed';d.innerHTML=STAR;n++;
    const kv=st.querySelector('.wc-kv b');if(kv)kv.textContent=n+' / '+dots.length;const ft=st.querySelector('.wc-foot .r b');if(ft)ft.textContent=n===dots.length?'Free slice ready':(dots.length-n)+' more to a free slice';
    if(n===dots.length){t.querySelector('b').textContent='Reward ready!';t.querySelector(':scope>div>span').textContent='Free cake slice. Show this at the counter.'}
    else{t.querySelector('b').textContent='Stamp added';t.querySelector(':scope>div>span').textContent=(dots.length-n)+' more for a free cake slice'}
    t.classList.add('on');clearTimeout(give.t);give.t=setTimeout(()=>t.classList.remove('on'),2200);if(hint)hint.style.opacity=0};
  const STAR=st.dataset.star,GIFT=st.dataset.gift;st.addEventListener('click',give);st.setAttribute('role','button');st.tabIndex=0;st.setAttribute('aria-label','Tap to add a stamp');
  st.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();give()}})}
// card type picker
$$('.types').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  g.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));
  $$('.typeview').forEach(v=>v.hidden=v.dataset.type!==b.dataset.type)}));
// pricing: prices from the server, India or everyone else (guessed from the time zone)
const cur=$('.cur');if(cur)fetch('/api/plans').then(r=>r.json()).then(({prices})=>{
  const show=g=>{cur.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.g===g));
    prices.filter(p=>p.grp===g).forEach(p=>{const e=$(`.pr[data-plan="${p.plan}"]`);if(e)e.innerHTML=new Intl.NumberFormat(g==='IN'?'en-IN':'en-US',{style:'currency',currency:p.currency,maximumFractionDigits:0}).format(p.monthly)+' <small>/ month</small>'})};
  cur.addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.g)});
  show(/Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)?'IN':'INTL')}).catch(()=>{});
// help search: filter questions as you type
const q=$('#hq');if(q)q.addEventListener('input',()=>{const v=q.value.trim().toLowerCase();
  $$('.hgroup details').forEach(d=>{const ok=!v||d.textContent.toLowerCase().includes(v);d.hidden=!ok;if(v&&ok)d.open=true});
  $$('.hgroup').forEach(g=>g.hidden=!g.querySelector('details:not([hidden])'))});
})();
