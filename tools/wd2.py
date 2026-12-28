import json,urllib.parse,time,re,html,sys
src=open('../wd.py').read().split("P=json.load")[0]; exec(src)
P=json.load(open('pois.json')); out=json.load(open('wd_out.json'))
ids=[i for i in sorted({p['wd'] for p in P if 'wd' in p and p['c'] in('culture','balade','jeu') and p['wd'][0]=='Q' and p['wd'][1:].isdigit()}) if i not in out]
for i in range(0,len(ids),50):
    d=get('https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode(dict(action='wbgetentities',ids='|'.join(ids[i:i+50]),props='claims|sitelinks|descriptions',languages='fr',format='json')))
    for k,e in d.get('entities',{}).items():
        im=None
        for x in e.get('claims',{}).get('P18',[]):
            try: im=x['mainsnak']['datavalue']['value'];break
            except KeyError: pass
        out[k]=dict(img=im,sl=len(e.get('sitelinks',{})),fr=e.get('sitelinks',{}).get('frwiki',{}).get('title'),d=e.get('descriptions',{}).get('fr',{}).get('value'))
    time.sleep(3)
json.dump(out,open('wd_out.json','w'),ensure_ascii=False); print('wd',len(out),flush=True)
fs=sorted({v['img'] for v in out.values() if v['img'] and v['sl']>=3})
cr={}
for i in range(0,len(fs),50):
    d=get('https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(action='query',titles='|'.join('File:'+f for f in fs[i:i+50]),prop='imageinfo',iiprop='extmetadata|size',iiextmetadatafilter='Artist|LicenseShortName',format='json',formatversion=2)))
    nm={n['to']:n['from'] for n in d.get('query',{}).get('normalized',[])}
    for p in d.get('query',{}).get('pages',[]):
        ii=(p.get('imageinfo') or [None])[0]
        if not ii: continue
        m=ii.get('extmetadata',{}); a=re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',m.get('Artist',{}).get('value','')))).strip()[:50]
        cr[nm.get(p['title'],p['title'])[5:]]=[a,m.get('LicenseShortName',{}).get('value',''),ii['width'],ii['height']]
    json.dump(cr,open('credits.json','w'),ensure_ascii=False); print(i,len(cr),flush=True); time.sleep(3)
print('DONE')
