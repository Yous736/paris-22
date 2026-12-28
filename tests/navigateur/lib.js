const { chromium } = require('playwright');
exports.open=async(o={})=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'fr-FR',serviceWorkers:o.sw?'allow':'block',acceptDownloads:true,geolocation:{latitude:48.8606,longitude:2.3376},permissions:['geolocation'],colorScheme:o.dark?'dark':'light'});if(o.init)await c.addInitScript(o.init);const p=await c.newPage();p.setDefaultTimeout(9000);
p.on('pageerror',e=>console.log('PAGEERR',e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('!',m.text().slice(0,250))});
await p.goto('http://localhost:8123/index.html');await p.waitForSelector('form[data-f=wel]');await p.fill('form[data-f=wel] input','Camille');await p.click('form[data-f=wel] .btn');await p.waitForTimeout(500);
const go=async(h,t=900)=>{await p.evaluate(h=>location.hash='#/'+h,h);await p.waitForTimeout(t)};const st=()=>p.evaluate(()=>JSON.parse(localStorage['paris.v2']));const shot=n=>p.screenshot({path:`shots/${n}.png`});
const ok=(n,v,x='')=>console.log(v?'ok  ':'KO  ',n,x);return{b,c,p,go,st,shot,ok}};
exports.run=f=>f().catch(e=>{console.log('KO   EXC',e.message.slice(0,500));process.exit(1)}).then(()=>process.exit(0));
