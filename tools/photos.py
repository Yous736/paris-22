import json,urllib.request,urllib.parse,time,io,os,re
from PIL import Image
d=json.load(open('data/core.json'));F=d['fields'];R=[dict(zip(F,r)) for r in d['rows']]
want=[r for r in R if r.get('im')]
pick=want[:46]+[r for r in want if r['s']=='passage'][:9]+[r for r in want if r['s'] in('park','garden','viewpoint')][:14]
seen=set();ok={}
O='img/lieux/'
UA={'User-Agent':'paris-outing-app-build/1.0 (static dataset build)'}
for r in pick:
    if r['id'] in seen: continue
    seen.add(r['id']); fn=O+r['id']+'.webp'
    if os.path.exists(fn): ok[r['id']]=1; continue
    u='https://commons.wikimedia.org/wiki/Special:FilePath/'+urllib.parse.quote(r['im'])+'?width=960'
    for k in range(4):
        try:
            b=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30).read()
            im=Image.open(io.BytesIO(b)).convert('RGB'); im.thumbnail((1100,1100)); im.save(fn,'WEBP',quality=74,method=6); ok[r['id']]=1; print(r['n'],im.size,os.path.getsize(fn),flush=True); break
        except Exception as e:
            print('  ',r['n'],e,flush=True); time.sleep(25*(k+1))
            if '404' in str(e): break
    time.sleep(7)
print('DONE',len(ok))
