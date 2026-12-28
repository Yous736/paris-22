const L=require('./lib');const fs=require('fs');L.run(async()=>{const{p,go,st,shot,ok,c}=await L.open();
await go('explorer',1800);await p.fill('#xq','sushi opera');await p.waitForTimeout(900);await shot('h-recherche');await p.fill('#xq','');await p.click('[data-a=xCat][data-v=resto]');await p.waitForTimeout(600);await p.click('[data-a=xFilters]');await p.waitForTimeout(500);await shot('h-filtres');await p.click('[data-a=xT][data-v=halal]');await p.click('.foot [data-a=close]');await p.waitForTimeout(600);await p.click('[data-a=xSort]');await p.waitForTimeout(1500);await shot('h-restos');
await p.click('[data-a=xCat][data-v=event]');await p.waitForTimeout(3500);await shot('h-events');
await go('carte',5000);await p.click('[data-a=mCat][data-v=parking]');await p.waitForTimeout(2500);await p.fill('#mq','musee picasso');await p.waitForTimeout(700);await p.locator('.sres [data-a=mPick]').first().click();await p.waitForTimeout(4000);await shot('h-carte-lieu');await p.click('.mcard [data-a=place]');await p.waitForTimeout(3500);await shot('h-fiche');
await p.click('.shead [data-a=fav]');await p.waitForTimeout(400);ok('favori',Object.keys((await st()).favs).length===1);await p.locator('.stars button').nth(3).click();await p.waitForTimeout(300);ok('note',Object.values((await st()).log)[0].rate===4);
await p.click('.sheet [data-a=addTo]');await p.waitForTimeout(400);await p.locator('[data-a=addIn]').first().click();await p.waitForTimeout(500);ok('ajout',(await st()).outings[0].days[0].steps.length===9);
await p.click('[data-a=mTilt]');await p.click('[data-a=mStyle]');await p.waitForTimeout(5000);await shot('h-sat');
await go('favoris',1200);await shot('h-favoris');
await go('explorer');await p.click('[data-a=importLink]');await p.fill('.sheet input','https://www.google.com/maps/place/Le+Louvre/@48.86,2.33,17z/data=!3d48.8606111!4d2.337644');await p.click('.sheet form .btn');await p.waitForTimeout(900);ok('import',/Louvre/.test(await p.textContent('.sheet h2')),await p.textContent('.sheet h2'));
// partage aller-retour
const hash=await p.evaluate(async()=>{const m=await import('./app/share.js'),s=await import('./app/store.js');return m.encodeOuting(s.S.outings[0])});await go('recu/'+hash,1200);await shot('h-recu');await p.click('[data-a=recKeep]');await p.waitForTimeout(800);ok('partage',(await st()).outings.length===3,'lien '+hash.length+' car.');
});
