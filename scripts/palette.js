/* Palette from one main colour (HSB / HSV):
   accent = hue - 137.5°, brightness 95%              (same saturation)
   light  = saturation × (1 - 0.618), brightness 81%  (same hue)
   dark   = brightness × 0.382                         (same hue and saturation)
   paper  = light mixed 10% into white (page background)
   node scripts/palette.js "#8A1D3D"          → show the colours
   node scripts/palette.js "#8A1D3D" --write  → put them everywhere (theme.css, favicons, default card colour) and rebuild the website */
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');
const hex=process.argv[2]||'#0F61FF',[r,g,b]=[0,2,4].map(i=>parseInt(hex.replace('#','').slice(i,i+2),16)/255);
const v=Math.max(r,g,b),d=v-Math.min(r,g,b),s=v?d/v:0,h=((d?v===r?((g-b)/d)%6:v===g?(b-r)/d+2:(r-g)/d+4:0)*60+360)%360;
const out=(h,s,v)=>{h=((h%360)+360)%360;const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};
  return '#'+[5,3,1].map(n=>Math.round(f(n)*255).toString(16).padStart(2,'0')).join('').toUpperCase()};
const light=out(h,s*(1-.618),.81),mix=c=>'#'+[1,3,5].map(i=>Math.round(255-.1*(255-parseInt(c.slice(i,i+2),16))).toString(16).padStart(2,'0')).join('').toUpperCase();
const P={brand:out(h,s,v),pop:out(h-137.5,s,.95),sand:light,deep:out(h,s,v*.382),paper:mix(light)};
console.log(`hue ${h.toFixed(1)}° sat ${(s*100).toFixed(1)}% bright ${(v*100).toFixed(1)}%`,P);
if(process.argv.includes('--write')){
  const T=path.join(R,'public/theme.css'),css=fs.readFileSync(T,'utf8'),old={};
  // text on main-colour buttons: white or the dark colour, whichever reads better (contrast ratio)
  const lum=c=>[1,3,5].map(i=>{const x=parseInt(c.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((t,x,i)=>t+x*[.2126,.7152,.0722][i],0);
  const on=(1.05/(lum(P.brand)+.05))>=((lum(P.brand)+.05)/(lum(P.deep)+.05))?'#fff':'var(--p-deep)';
  fs.writeFileSync(T,css.replace(/--on-acc:[^;]+;/,'--on-acc:'+on+';'));console.log('text on buttons:',on);
  for(const k in P)old[k]=(css.match(new RegExp(`--p-${k}:(#[0-9A-Fa-f]{6})`))||[])[1];
  const files=['public/theme.css','site/build.js','public/cards.js','public/customer.html','public/shop.html','public/start.html','public/privacy.html','app.js'];
  for(const f of files){let t=fs.readFileSync(path.join(R,f),'utf8');
    for(const k in P)if(old[k]&&old[k].toUpperCase()!==P[k])t=t.replace(new RegExp('(#|%23)'+old[k].slice(1),'gi'),(m,p)=>p+P[k].slice(1));
    fs.writeFileSync(path.join(R,f),t)}
  require('child_process').execFileSync(process.execPath,[path.join(R,'site/build.js')],{stdio:'inherit'});console.log('written');
}
