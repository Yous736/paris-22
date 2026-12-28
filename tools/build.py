import json,re,os,datetime
P=json.load(open('pois.json'));W=json.load(open('wd_out.json'));C=json.load(open('credits.json'))
Q={int(f['properties']['c_qu']):f['properties']['l_qu'] for f in json.load(open('quart.json'))['features']}
seen=set();core=[];food=[];shop=[]
BAN={'La Résistance de 1814','Pendule de Foucault','Ruines de la Bastille','Galerie de Botanique'}
for p in P:
    w=W.get(p.get('wd'),{}) if p['c'] in('culture','balade','jeu') else {}
    sl=w.get('sl',0); im=w.get('img') if w.get('img') and re.search(r'\.(jpe?g|png|webp)$',w['img'],re.I) else None
    cr=C.get(im) if im else None
    if im and cr and cr[2]<900: im=None
    if p['c']=='culture' and p['s']=='monument' and (sl<4 or p['n'] in BAN): continue
    if p['c']=='balade' and p['s'] in('park','garden') and sl<2 and not p.get('o'): continue
    k=(p['n'].lower(),round(p['la'],3),round(p['lo'],3))
    if k in seen: continue
    seen.add(k)
    if 'wd' in p and p['c'] in('culture','balade','jeu'):
        k2=('wd',p['wd'])
        if k2 in seen: continue
        seen.add(k2)
    d=w.get('d'); 
    if d and len(d)>110: d=None
    row=[p['id'],p['n'],p['c'],p['s'],p['la'],p['lo'],p['q'],p['ar'],p.get('o') or 0,p.get('k') or 0,p.get('h',0),p.get('t',0),p.get('v',0),p.get('f',-1),p.get('w') or 0,p.get('p') or 0,p.get('a') or 0,p.get('pm',0),sl,im or 0,d or 0,w.get('fr') or 0]
    (core if p['c'] in('culture','balade','jeu') else food if p['c'] in('resto','cafe') else shop).append(row)
F=['id','n','c','s','la','lo','q','ar','o','k','h','t','v','f','w','p','a','pm','sl','im','d','fr']
meta={'date':'2026-12-26','src':'OpenStreetMap (ODbL), Wikidata (CC0)','fields':F}
out='data/'
core.sort(key=lambda r:-r[18])
for n,r in(('core',core),('food',food),('shop',shop)):
    nf=len(F) if n=='core' else F.index('sl')
    rows=[]
    for x in r:
        x=x[:nf]
        while x and x[-1]==0: x.pop()
        rows.append(x)
    json.dump({**meta,'rows':rows},open(out+n+'.json','w'),ensure_ascii=False,separators=(',',':'))
    print(n,len(r),os.path.getsize(out+n+'.json'))
json.dump({'q':Q,'credits':{r[19]:C[r[19]][:2] for r in core if r[19] in C}},open(out+'quartiers.json','w'),ensure_ascii=False,separators=(',',':'))
pk=[]
def title(s):
    s=s.lower(); s=re.sub(r"(^|[\s'\-/])([a-zà-ÿ])",lambda m:m[1]+m[2].upper(),s)
    for w in(' De ',' Des ',' Du ',' La ',' Le ',' Les ',' Et ',' L ',' D '): s=s.replace(w,w.lower())
    s=s.replace(' l '," l'").replace(' d '," d'").replace(' L '," l'").replace(' D '," d'")
    for a,b in {'Elysees':'Élysées','Champs Élysées':'Champs-Élysées','Mediterranee':'Méditerranée','Eglise':'Église','Etoile':'Étoile','Republique':'République','Opera':'Opéra','Francois':'François','Ile de':'Île de','Hotel':'Hôtel','Theatre':'Théâtre','Pere':'Père','Madeleine':'Madeleine','Marche':'Marché','Cite':'Cité','Sebastopol':'Sébastopol','Pantheon':'Panthéon','Ecole':'École','Mairie':'Mairie','Trocadero':'Trocadéro','Maubert College':'Maubert Collège','Vehicules Legers':'(véhicules légers)','Vendome':'Vendôme','Lagrange':'Lagrange','Batignolles':'Batignolles','Charlety':'Charléty','Odeon':'Odéon','opera':'Opéra','Bibliotheque':'Bibliothèque','Alesia':'Alésia','Orleans':'Orléans','Sevres':'Sèvres','Chateau':'Château','Universite':'Université','Eme':'ème','Saint Germain des Pres':'Saint-Germain-des-Prés','Saint Antoine':'Saint-Antoine','Saint Sulpice':'Saint-Sulpice','Saint Augustin':'Saint-Augustin','Saint Michel':'Saint-Michel','Saint Martin':'Saint-Martin','Saint Cloud':'Saint-Cloud','Citroen Cevennes':'Citroën Cévennes','Lariboisiere':'Lariboisière','rive Gauche':'rive gauche','Notre Dame':'Notre-Dame','pont Neuf':'Pont-Neuf','Rond Point':'Rond-Point'}.items(): s=re.sub(r'\b'+a+r'\b',b,s)
    return s.replace(' St ',' Saint-').replace(' Ste ',' Sainte-').strip()
for x in json.load(open('park.json')):
    if x['type_usagers']!='tous' or not x['tarif_1h']: continue
    g=[(15,'tf_15mn_e'),(30,'tf_30mn_e'),(60,'tarif_1h'),(90,'tf_1h30_e'),(120,'tarif_2h'),(180,'tarif_3h'),(240,'tarif_4h'),(420,'tf_7h_e'),(480,'tf_8h_e'),(540,'tf_9h_e'),(600,'tf_10h_e'),(660,'tf_11h_e'),(720,'tf_12h_e'),(1440,'tarif_24h')]
    pts=[];
    for m,k in g:
        v=x.get(k)
        if v is not None and (not pts or v>=pts[-1][1]): pts.append([m,v])
    pk.append(dict(id=x['id'],n='Parking '+title(x['nom']),ll=[round(x['ylat'],6),round(x['xlong'],6)],a=re.sub(r',? ?750\d\d,? ?Paris$','',x['adresse'] or '',flags=re.I),ar=int(x['arrdt']),op=x['deleg'],g=pts,hm=x['hauteur_max'] or None,pl=x['nb_places'],ev=x['nb_voitures_electriques'] or 0,pm=x['nb_pmr'] or 0,tel=x['tel'],url=x['url'],hr=x['horaire_na'],maj=x['mis_a_jour'][:10]))
json.dump({'maj':'2026-06-01','src':'Ville de Paris, Stationnement en ouvrage (ODbL)','rows':pk},open(out+'parkings.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(pk),[p['n'] for p in pk][:12]); print(sum(1 for r in core if r[19]),len(C))
