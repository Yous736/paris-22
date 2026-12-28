const L=require('./lib');L.run(async()=>{const{p,go,st,shot,ok}=await L.open();
await go('sorties');await p.click('[data-a=newOuting]');await p.waitForTimeout(500);await shot('f-creer');
await p.click('[data-a=cZone]:has-text("Le Marais")');await p.click('[data-a=cMood][data-v=culture]');await p.click('[data-a=cMood][data-v=cafe]');await p.click('[data-a=cGo]');await p.waitForFunction(()=>/sortie\/s/.test(location.hash),null,{timeout:15000});await p.waitForTimeout(5000);await shot('f-composee');
let s=await st(),o=s.outings.at(-1),n=o.days[0].steps;ok('composer',n.length>3,JSON.stringify([o.title,o.days[0].date,...n.map(x=>x.kind[0]+':'+x.name+'/'+x.cat)]));
// glisser
const g=p.locator('.st[data-sid] [data-grip]');const cnt=await g.count();const a=await g.nth(1).boundingBox(),z=await g.nth(2).boundingBox();const ids=n.map(x=>x.id);await g.nth(1).scrollIntoViewIfNeeded();
const a2=await g.nth(1).boundingBox(),z2=await g.nth(2).boundingBox();await p.mouse.move(a2.x+20,a2.y+20);await p.mouse.down();await p.mouse.move(a2.x+20,a2.y+60,{steps:4});await p.mouse.move(z2.x+20,z2.y+z2.height/2+30,{steps:8});await shot('f-drag');await p.mouse.up();await p.waitForTimeout(500);
let n2=(await st()).outings.at(-1).days[0].steps.map(x=>x.id);ok('glisser',n2.join()!==ids.join()&&n2.length===ids.length);
await p.click('#toast button');await p.waitForTimeout(400);ok('annuler',(await st()).outings.at(-1).days[0].steps.map(x=>x.id).join()===ids.join());
await p.click('[data-a=oOpt]');await p.waitForTimeout(3500);ok('optimiser',true,await p.textContent('#toast'));
await p.locator('.st .op').nth(1).click();await p.waitForTimeout(500);await shot('f-etape');const id=(await st()).outings.at(-1).days[0].steps[1].id;await p.fill('.sheet input[type=time]','15:45');await p.dispatchEvent('.sheet input[type=time]','change');await p.waitForTimeout(300);ok('heure',(await st()).outings.at(-1).days[0].steps[1].t===945);
await p.fill('.sheet [data-i=sCost]','12');await p.waitForTimeout(700);ok('prix',(await st()).outings.at(-1).days[0].steps[1].cost===12);
await p.click('[data-a=sSwap]');await p.waitForTimeout(600);await shot('f-remplacer');await p.locator('.sheet [data-a=pSee]').first().click();await p.waitForTimeout(500);await shot('f-lieu');await p.click('[data-a=pickThis]');await p.waitForTimeout(400);const nn=(await st()).outings.at(-1).days[0].steps[1];ok('remplacer',nn.id===id&&nn.name!==n[1].name,nn.name);
await p.click('[data-a=oMore]');await p.waitForTimeout(400);await shot('f-plus');await p.click('.sheet [data-a=oBudget]');await p.waitForTimeout(400);await shot('f-budget');await p.keyboard.press('Escape');await p.waitForTimeout(500);await p.keyboard.press('Escape');await p.waitForTimeout(500);
await p.locator('.lg [data-a=leg]').nth(1).click();await p.waitForTimeout(3500);await shot('f-trajet');await p.keyboard.press('Escape');await p.waitForTimeout(500);
await p.click('[data-a=oMore]');await p.click('[data-a=oDup]');await p.waitForTimeout(600);ok('dupliquer',(await st()).outings.length===4);
await p.click('[data-a=oMore]');await p.click('[data-a=oDel]');await p.waitForTimeout(300);await p.click('[data-a=_yes]');await p.waitForTimeout(600);ok('supprimer',(await st()).outings.length===3);await p.click('#toast button');await p.waitForTimeout(300);ok('restaurer',(await st()).outings.length===4);
});
