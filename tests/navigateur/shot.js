const { chromium, devices } = require('playwright');
const [,, theme='light', list='accueil', ...rest] = process.argv;
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,colorScheme:theme,locale:'fr-FR',serviceWorkers:'block'});
const p=await c.newPage();p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('!',m.text().slice(0,300))});p.on('pageerror',e=>console.log('PAGEERR',e.stack.slice(0,500)));
await p.addInitScript(()=>{window.__noop=1});
await p.goto('http://localhost:8123/index.html');await p.waitForTimeout(2500);
if(list.includes('bienvenue'))await p.screenshot({path:`shots/${theme}-bienvenue.png`});
await p.evaluate(()=>{const f=document.querySelector('form[data-f=wel]');if(f){f.n.value='Camille';f.requestSubmit()}});await p.waitForTimeout(600);
for(const r of list.split(',')){if(r==='bienvenue')continue;const[h,full]=r.split('+');await p.goto('http://localhost:8123/index.html#/'+h);await p.waitForTimeout(h.match(/carte|sortie|mobil/)?5500:3000);
const ov=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(ov>0)console.log('OVERFLOW',h,ov);
await p.screenshot({path:`shots/${theme}-${h.replace(/\//g,'_')}${full?'-full':''}.png`,fullPage:!!full});console.log('ok',h)}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
