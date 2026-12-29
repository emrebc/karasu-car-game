"""Clip native OSM & Overture geometry before the OpenCities build."""
import json, gzip, sys
from pathlib import Path
import shapely as sh
from shapely.geometry import Polygon, LineString, Point, shape
from shapely import STRtree
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT/'.local/atlas-gis'
CACHE.mkdir(parents=True,exist_ok=True)
SOURCE=Path(__file__).resolve().parent/'source'
sys.path.insert(0,str(ROOT/'tools/gis'))
from heights import assign_heights
from roof import apply as colors

def raw(name):
    return json.load(gzip.open(SOURCE/(name+'.gz')))
def meter(lon,lat):
    return (83995*(lon-30.69),111063*(41.11-lat))
def ll(x,z):
    return [30.69+x/83995,41.11-z/111063]
def geo(coords):
    return [dict(zip(('lon','lat'),ll(x,z))) for x,z in coords]
def pts(seq):
    return [[round(x,2),round(z,2)] for x,z in seq]
def save(name,data):
    (CACHE/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
def parts(geometry,kind):
    return [g for g in sh.get_parts(geometry) if g.geom_type==kind]
def polygon(r):
    return Polygon([meter(x,y) for x,y in r])
def biggest(geometry):
    return max(parts(geometry,'Polygon'),key=lambda p:p.area,default=Polygon())
source=raw('ways.json')
boundary=raw('boundary.json')['features'][0]
assert boundary['properties']['osm_id']==11174169 and 'remark' not in source
region=polygon(shape(boundary['geometry']).exterior.coords)
assert region.is_valid and 5e6<region.area<5.5e6
ways=[]; extra=[]; roadlines=[]; coast=[]; ground=[]; houses=[]; trees=[]; places=[]; features=[]; zones=[]
widths=dict(residential=6,unclassified=6,service=5,trunk=12,primary=11,secondary=11,tertiary=9,living_street=5,pedestrian=5)
def addplace(q,point):
    tags=q['tags']
    if tags.get('name') and region.covers(point):
        place=dict(x=round(point.x,2),z=round(point.y,2),source='osm:'+q['type']+'/'+str(q['id']), name=tags['name'],kind=next((tags[k] for k in ('amenity','tourism','shop','leisure','place','building') if k in tags),'map'))
        if q['type']=='way' and tags.get('building'):place['buildingId']=q['id']
        places.append(place)
def element(q,coords):
    return dict(type='way',id=q['id'],tags=q['tags'],geometry=geo(coords))
def house(q,p):
    tags=q.get('tags',{})
    record=dict(id=q['id'],points=pts(p.exterior.coords[:-1]),height=0,source='OSM' if q['id']>0 else 'Overture:Microsoft')
    if tags.get('building') not in ('yes',None):record['kind']=tags['building']
    if 'name' in tags:record['name']=tags['name']
    if tags.get('height'):
        record.update(height=float(tags['height'].split()[0]),heightSource='OSM',estimated=False)
    if tags.get('building:levels','').isdigit():
        n=int(tags['building:levels'])
        record.update(levels=n,levelsSource='OSM')
        if not record['height']:record.update(height=n*3.1,heightSource='OSM:levels',estimated=True)
    houses.append(record)

for e in source['elements']:
    t=e.get('tags',{}); key=e['id']
    if e['type']=='node':
        p=Point(meter(e['lon'],e['lat']))
        if not region.covers(p):continue
        addplace(e,p)
        if t.get('natural')=='tree':
            ground.append(e)
            features.append(dict(kind='tree',id=key,points=pts(p.coords)))
        if t.get('highway') in ('traffic_signals','crossing','give_way','stop'):
            features.append(dict(kind=t['highway'],id=key,points=pts(p.coords)))
        continue
    if e['type']!='way':continue
    points=[meter(q['lon'],q['lat']) for q in e['geometry'] if q]
    if len(points)<2:continue
    line=LineString(points)
    if t.get('natural')=='coastline':
        coast.append(line)
        ground.append(e)
        continue
    kind=t.get('highway','')
    if kind in widths or kind.endswith('_link') or (kind in ('footway','cycleway') and t.get('bridge')=='yes' and t.get('name')):
        if t.get('area')=='yes' or t.get('service') in ('parking_aisle','driveway','drive-through'):continue
        for path in parts(line.intersection(region),'LineString'):
            if path.length<1:continue
            ways.append(element(e,path.coords))
            if kind not in ('footway','cycleway'):
                roadlines.append(path.buffer(widths.get(kind,7)/2+.72,cap_style=2))
        continue
    if t.get('waterway')=='drain':
        if 'tunnel' in t:continue
        for path in parts(line.intersection(region),'LineString'):
            width=float(t.get('width',3))
            features.append(dict(kind='channel',width=width,id=key,points=pts(path.coords)))
            water=element(e,path.buffer(width/2,cap_style=2).exterior.coords)
            water['tags']=dict(natural='water',water='canal')
            ground.append(water)
        continue
    if not line.is_ring:continue
    p=Polygon(points)
    if not p.is_valid:continue
    if not region.intersects(p):continue
    if not t.get('building'):addplace(e,p.representative_point())
    inside=p if region.covers(p) else biggest(p.intersection(region))
    if inside.area<12:continue
    q=element(e,inside.exterior.coords)
    if t.get('building') and t['building'] not in ('roof','no') and region.covers(p.representative_point()):
        extra.append(q)
        house(e,inside)
        addplace(e,p.representative_point())
        continue
    land=t.get('landuse')
    if land or t.get('amenity')=='school':zones.append((inside,land or 'school',key))
    if t.get('natural') in ('water','wood','beach') or t.get('leisure') in ('garden','park','pitch','playground','swimming_pool','stadium') or land in ('forest','grass','cemetery','meadow','recreation_ground'):
        ground.append(q)
        features.append(dict(id=key,kind=t.get('leisure') or t.get('natural') or land,points=pts(inside.exterior.coords[:-1])))
coast=sh.line_merge(sh.MultiLineString(coast))
assert coast.geom_type=='LineString'
if coast.coords[0][0]>coast.coords[-1][0]:coast=coast.reverse()
assert len(extra)>1000
taken=STRtree([Polygon(h['points']) for h in houses])
street=STRtree(roadlines)
more=[]
for i,piece in enumerate(json.load(gzip.open(SOURCE/'overture.json.gz'))['buildings']):
    p=polygon(piece['ring'])
    if not p.is_valid or not region.covers(p.representative_point()):continue
    p=biggest(p.intersection(region))
    if p.area<18 or len(taken.query(p.buffer(.4),predicate='intersects')):continue
    cut=street.query(p,predicate='intersects')
    if len(cut):
        adjusted=biggest(p.difference(sh.union_all(street.geometries[cut])))
        if adjusted.area<max(18,p.area*.78):continue
        p=adjusted.simplify(.24,preserve_topology=True)
    key=-10000000-i
    more.append({**piece,'ring':[ll(x,z) for x,z in p.exterior.coords[:-1]],'local':key})
    house({'id':key},p)
for h in houses:
    center=Polygon(h['points']).representative_point()
    for z,name,key in zones:
        if z.covers(center):
            h.update(zone=name,zoneId=key)
            break
assign_heights(houses,meter,None,False)
colors(houses)
print('OSM, Overture, roads, ground, POI',len(extra),len(more),len(ways),len(ground),len(places))
save('input.json',dict(snapshot=source['osm3s']['timestamp_osm_base'],ways=ways,ground=ground,footprints=extra,more=more,houses=houses,places=places,features=features,coast=pts(coast.coords),boundary=pts(region.exterior.coords[:-1])))
