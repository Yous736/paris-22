import osmium, json, sys, collections
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
q=json.load(open('quart.json'))['features']
polys=[shape(f['geometry']) for f in q]; tree=STRtree(polys)
FOOD={'restaurant','fast_food'}; CAFE={'cafe','ice_cream'}
SHOP={'clothes','shoes','department_store','mall','furniture','interior_decoration','gift','books','perfumery','jewelry','toys','antiques','art','music','chocolate','concept','variety_store','bag','watches','cosmetics','games','video_games','houseware','collector','anime','comics','tea','fashion_accessories','second_hand','sports','stationery','design','lamps','lighting'}
SWEET={'pastry','bakery','confectionery'}
def cat(t):
    a,s,to,l,h=t.get('amenity'),t.get('shop'),t.get('tourism'),t.get('leisure'),t.get('historic')
    if a in FOOD: return 'resto',a
    if a in CAFE: return 'cafe',a
    if s in SWEET: return 'cafe',s
    if s in SHOP: return 'shop',s
    if to in('museum','gallery'): return 'culture',to
    if a in('theatre','cinema','arts_centre'): return 'culture',a
    if to in('aquarium','zoo','theme_park'): return 'jeu',to
    if l in('bowling_alley','amusement_arcade','escape_game','ice_rink','miniature_golf','trampoline_park'): return 'jeu',l
    if to=='viewpoint': return 'balade','viewpoint'
    if l in('park','garden') and (t.get('wikidata') or t.get('opening_hours')): return 'balade',l
    if t.get('covered')=='yes' and t.get('highway')in('pedestrian','footway') and (t.get('wikidata') or t.get('wikipedia')): return 'balade','passage'
    if t.get('wikidata') and (to=='attraction' or h in('monument','castle','church','cathedral','building','archaeological_site','memorial','palace') or a=='place_of_worship' or a=='marketplace' or t.get('building') in('church','cathedral','palace') or t.get('man_made') in('tower','bridge')) : return 'culture','monument' if a!='marketplace' else 'market'
    return None
out={}
def add(t,lon,lat,oid):
    n=t.get('name')
    if not n or t.get('disused') or t.get('access')=='private': return
    if 'disused:amenity' in t or t.get('opening_hours')=='closed': return
    c=cat(t)
    if not c: return
    p=Point(lon,lat); hit=[i for i in tree.query(p) if polys[i].contains(p)]
    if not hit: return
    f=q[hit[0]]['properties']
    d=dict(id=oid,n=n,c=c[0],s=c[1],la=round(lat,5),lo=round(lon,5),q=int(f['c_qu']),ar=int(f['c_ar']))
    if t.get('opening_hours'): d['o']=t['opening_hours'][:220]
    if t.get('cuisine'): d['k']=t['cuisine'][:60]
    if t.get('diet:halal') in('yes','only') or 'halal' in t.get('cuisine',''): d['h']=2 if t.get('diet:halal')=='only' else 1
    if t.get('diet:vegetarian') in('yes','only'): d['v']=1
    if t.get('outdoor_seating') not in(None,'no'): d['t']=1
    if t.get('fee')=='no': d['f']=0
    elif t.get('fee')=='yes': d['f']=1
    w=t.get('website') or t.get('contact:website')
    if w: d['w']=w[:160]
    ph=t.get('phone') or t.get('contact:phone')
    if ph: d['p']=ph.split(';')[0][:20]
    ad=((t.get('addr:housenumber') or '')+' '+(t.get('addr:street') or '')).strip()
    if t.get('addr:street'): d['a']=ad
    if t.get('wikidata'): d['wd']=t['wikidata'].split(';')[0]
    if t.get('wheelchair')=='yes': d['pm']=1
    out[oid]=d
for o in osmium.FileProcessor('paris.osm.pbf').with_areas().with_filter(osmium.filter.KeyFilter('amenity','shop','tourism','leisure','historic','wikidata')):
    if not o.tags.get('name'): continue
    t={k.k:k.v for k in o.tags}
    if o.is_node(): add(t,o.location.lon,o.location.lat,'n%d'%o.id)
    elif o.is_area():
        xs=[];ys=[]
        for r in o.outer_rings():
            for nd in r: xs.append(nd.lon);ys.append(nd.lat)
        if xs: add(t,(min(xs)+max(xs))/2,(min(ys)+max(ys))/2,('w' if o.from_way() else 'r')+str(o.orig_id()))
    elif o.is_way() and t.get('covered')=='yes' and t.get('highway'):
        ns=[n for n in o.nodes if n.location.valid()]
        if ns: m=ns[len(ns)//2]; add(t,m.lon,m.lat,'w%d'%o.id)
json.dump(list(out.values()),open('pois.json','w'),ensure_ascii=False)
C=collections.Counter
v=out.values();print(len(out),C(x['c'] for x in v),'wd',sum('wd' in x for x in v),'halal',sum('h' in x for x in v),'oh',sum('o' in x for x in v))
print(C(x['s'] for x in v).most_common(50))
