import json,urllib.request,urllib.parse,time,gzip
UA={'User-Agent':'paris-outing-app-build/1.0 (static dataset build)','Accept-Encoding':'gzip'}
def get(u):
    for k in range(7):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30);b=r.read()
            return json.loads(gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b)
        except Exception as e: err=e; time.sleep(min(8,1.5*(k+1)))
    print('fail',err); return {}
P=json.load(open('pois.json'))
ids=sorted({p['wd'] for p in P if 'wd' in p and p['c'] in('culture','balade','jeu') and p['wd'][0]=='Q' and p['wd'][1:].isdigit()})
out={}
t0=time.time()
for i in range(0,len(ids),50):
    d=get('https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode(dict(action='wbgetentities',ids='|'.join(ids[i:i+50]),props='claims|sitelinks|descriptions',languages='fr',format='json',maxlag=5)))
    for k,e in d.get('entities',{}).items():
        c=e.get('claims',{}); im=None
        for x in c.get('P18',[]):
            try: im=x['mainsnak']['datavalue']['value'];break
            except KeyError: pass
        out[k]=dict(img=im,sl=len(e.get('sitelinks',{})),fr=e.get('sitelinks',{}).get('frwiki',{}).get('title'),d=e.get('descriptions',{}).get('fr',{}).get('value'))
    if time.time()-t0>100: print('stop at',i);break
json.dump(out,open('wd_out.json','w'),ensure_ascii=False)
print(len(ids),len(out),sum(bool(v['img']) for v in out.values()),time.time()-t0)
top=sorted([p for p in P if p.get('wd') in out],key=lambda p:-out[p['wd']]['sl'])[:60]
print([(p['n'],p['s'],out[p['wd']]['sl']) for p in top])
