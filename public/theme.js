/* Light or dark, set before the page paints (load this in <head>, not deferred). The user's choice is kept;
   with no choice the phone or computer setting is followed. Any [data-theme-toggle] button switches. */
(()=>{const r=document.documentElement,mq=matchMedia('(prefers-color-scheme: dark)');
let saved=new URLSearchParams(location.search).get('theme');try{saved=saved||localStorage.getItem('theme')}catch(e){}
const set=t=>{r.dataset.theme=t;const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='dark'?'#000000':'#FFFFFF'};
set(saved||(mq.matches?'dark':'light'));
mq.addEventListener('change',e=>{if(!saved)set(e.matches?'dark':'light')});
addEventListener('DOMContentLoaded',()=>set(r.dataset.theme));
document.addEventListener('click',e=>{const b=e.target.closest('[data-theme-toggle]');if(!b)return;
  r.classList.add('switching');saved=r.dataset.theme==='dark'?'light':'dark';set(saved);try{localStorage.setItem('theme',saved)}catch(e){}
  requestAnimationFrame(()=>requestAnimationFrame(()=>r.classList.remove('switching')))});
})();
