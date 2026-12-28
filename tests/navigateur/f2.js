const L=require('./lib');L.run(async()=>{const{p,go,st,shot,ok}=await L.open({dark:true});
await go('assistant');const say=async(t,w=3500)=>{await p.fill('#aq',t);await p.click('.cbar button[aria-label=Envoyer]');await p.waitForTimeout(w);const m=(await st()).chat.at(-1);console.log('   >',t,'\n   <',m.t.replace(/\n/g,' '),m.opts?m.opts.length+' options':'')};
await say("On a 20 min de retard",1200);await say("mets le dîner à 20h15",1200);await say("autre chose à la place de la patinoire",1500);await say("ajoute un café",2500);await say("supprime le café",1000);await say("optimise",3000);await shot('g-chat1');
await say("samedi après-midi au Marais, musée et café",5000);await say("ce soir à deux, dîner halal près de Bastille",4000);await say("blabla",800);await shot('g-chat2');
let s=await st();ok('sorties',s.outings.length===4,s.outings.map(o=>o.title).join(' | '));
});
