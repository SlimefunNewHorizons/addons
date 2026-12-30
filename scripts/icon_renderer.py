"""Draw item icons from Minecraft resource pack models (elements, layers, gui display) and find which model belongs to each Slimefun item."""
import collections,io,json,math,re,zipfile
import numpy as np
from PIL import Image
class Pack:
    def __init__(s,p,overlays):
        s.z=zipfile.ZipFile(p); s.n=set(s.z.namelist()); s.ov=overlays+['']
    def find(s,path):
        for o in s.ov:
            q=(o+'/' if o else '')+path
            if q in s.n: return q
    def js(s,path):
        q=s.find(path)
        if not q: return None
        try: return json.loads(s.z.read(q).decode('utf-8-sig'))
        except Exception as e:
            try: return json.loads(re.sub(r',\s*([}\]])',r'\1',s.z.read(q).decode('utf-8-sig')))
            except Exception: return None
def text(o):
    if isinstance(o,str): return o
    if isinstance(o,list): return ''.join(map(text,o))
    if isinstance(o,dict): return o.get('text','')+''.join(map(text,o.get('extra',[])))
    return ''
def index(p):
    ids,names={},collections.defaultdict(list)
    mats={re.sub(r'^.*assets/minecraft/items/','',n)[:-5] for n in p.n if 'assets/minecraft/items/' in n and n.endswith('.json')}
    def walk(o,mat):
        if isinstance(o,dict):
            if isinstance(o.get('cases'),list):
                for c in o['cases']:
                    w=c.get('when')
                    for x in (w if isinstance(w,list) and 'custom_name' not in str(o.get('component')) else [w]):
                        if isinstance(x,dict) and 'PublicBukkitValues' in x:
                            i=x['PublicBukkitValues'].get('slimefun:slimefun_item')
                            if i: ids.setdefault(i,(mat,c['model']))
                        elif 'custom_name' in str(o.get('component')): names[text(x).strip()].append((mat,c['model']))
            for v in o.values(): walk(v,mat)
        elif isinstance(o,list):
            for v in o: walk(v,mat)
    for m in sorted(mats): walk(p.js(f'assets/minecraft/items/{m}.json'),m)
    return ids,names
S=64; SS=3
def loc(r,kind,ext):
    ns,p=r.split(':',1) if ':' in r else ('minecraft',r)
    return f'assets/{ns}/{kind}/{p}.{ext}'
CUBES={'cube_all':dict.fromkeys(('up','down','north','south','east','west'),'#all'),
 'cube_column':{'up':'#end','down':'#end',**dict.fromkeys(('north','south','east','west'),'#side')},
 'cube_bottom_top':{'up':'#top','down':'#bottom',**dict.fromkeys(('north','south','east','west'),'#side')},
 'cube_top':{'up':'#top','down':'#side',**dict.fromkeys(('north','south','east','west'),'#side')},
 'orientable':{'up':'#top','down':'#top','north':'#front','south':'#side','east':'#side','west':'#side'},
 'orientable_with_bottom':{'up':'#top','down':'#bottom','north':'#front','south':'#side','east':'#side','west':'#side'},
 'orientable_vertical':{'up':'#front','down':'#side',**dict.fromkeys(('north','south','east','west'),'#side')},
 'cube':{k:'#'+k for k in('up','down','north','south','east','west')}}
CUBES['leaves']=CUBES['cube_all']; CUBES['cube_mirrored_all']=CUBES['cube_all']; CUBES['cube_column_horizontal']=CUBES['cube_column']
BLOCKGUI={'rotation':[30,225,0],'translation':[0,0,0],'scale':[.625]*3}
class Renderer:
    def __init__(s,pack): s.p=pack; s.tc={}; s.fail=collections.Counter()
    def tex(s,r):
        if r in s.tc: return s.tc[r]
        q=s.p.find(loc(r,'textures','png')); im=None
        if q:
            try:
                im=Image.open(io.BytesIO(s.p.z.read(q))).convert('RGBA')
                if im.height>im.width: im=im.crop((0,0,im.width,im.width))
                im=np.asarray(im)
            except Exception: im=None
        else: s.fail['texture '+r.split('/')[0]]+=1
        s.tc[r]=im; return im
    def flat(s,m):
        """Resolve item model definitions to a list of model paths as shown in the inventory."""
        if not isinstance(m,dict): return []
        t=str(m.get('type','')).split(':')[-1]
        if t=='model': return [m['model']]
        if t=='composite': return [x for y in m.get('models',[]) for x in s.flat(y)]
        if t=='condition': return s.flat(m.get('on_false'))
        if t=='range_dispatch': return s.flat(m.get('fallback') or (m.get('entries') or [{}])[0].get('model'))
        if t=='select':
            for c in m.get('cases',[]):
                if c.get('when')=='gui' or (isinstance(c.get('when'),list) and 'gui' in c['when']): return s.flat(c['model'])
            return s.flat(m.get('fallback') or (m.get('cases') or [{}])[0].get('model'))
        s.fail['type '+t]+=1; return []
    def model(s,r):
        tx,el,disp,seen={},None,{},0; base=None
        while r and seen<12:
            seen+=1; name=r.split(':')[-1]; j=s.p.js(loc(r,'models','json'))
            short=name.split('/')[-1]
            if j is None:
                if 'block/' in name and short in CUBES:
                    el=el or [{'from':[0,0,0],'to':[16,16,16],'faces':{k:{'texture':v} for k,v in CUBES[short].items()}}]; disp.setdefault('gui',BLOCKGUI)
                elif name.endswith('block/block') : disp.setdefault('gui',BLOCKGUI)
                elif short in('generated','handheld','handheld_rod','handheld_mace','template_music_disc') : base='layers'
                elif short in('cross','tinted_cross'): base='layers'; tx.setdefault('layer0',tx.get('cross'))
                else: s.fail['parent '+name]+=1
                break
            for k,v in (j.get('textures') or {}).items(): tx.setdefault(k,v.get('sprite') if isinstance(v,dict) else v)
            if el is None and j.get('elements'): el=j['elements']
            for k,v in (j.get('display') or {}).items(): disp.setdefault(k,v)
            r=j.get('parent')
        return tx,el,disp,base
    def icon(s,refs):
        out=None
        for r in refs:
            tx,el,disp,base=s.model(r)
            im=s.d3(tx,el,disp) if el else s.layers(tx) if base=='layers' or 'layer0' in tx else None
            if im is not None: out=im if out is None else Image.alpha_composite(out,im)
        return out if out is not None and out.getbbox() else None
    def ref(s,tx,v):
        for _ in range(8):
            if not isinstance(v,str): return None
            if not v.startswith('#'): return s.tex(v)
            v=tx.get(v[1:])
    def layers(s,tx):
        out=None
        for i in range(8):
            if f'layer{i}' not in tx: break
            a=s.ref(tx,'#layer%d'%i)
            if a is None: continue
            im=Image.fromarray(a); im=im.resize((S,S),Image.NEAREST if im.width<=S else Image.LANCZOS)
            out=im if out is None else Image.alpha_composite(out,im)
        return out
    def d3(s,tx,els,disp):
        g=disp.get('gui') or {}; rx,ry,rz=[math.radians(x) for x in g.get('rotation',[0,0,0])]; sc=np.array(g.get('scale',[1,1,1]),float); tr=np.array(g.get('translation',[0,0,0]),float)
        cx,sx,cy,sy,cz,sz=math.cos(rx),math.sin(rx),math.cos(ry),math.sin(ry),math.cos(rz),math.sin(rz)
        R=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
        quads=[]
        for e in els:
            (x1,y1,z1),(x2,y2,z2)=e['from'],e['to']
            C={'north':[(x2,y2,z1),(x1,y2,z1),(x1,y1,z1),(x2,y1,z1)],'south':[(x1,y2,z2),(x2,y2,z2),(x2,y1,z2),(x1,y1,z2)],
               'west':[(x1,y2,z1),(x1,y2,z2),(x1,y1,z2),(x1,y1,z1)],'east':[(x2,y2,z2),(x2,y2,z1),(x2,y1,z1),(x2,y1,z2)],
               'up':[(x1,y2,z1),(x2,y2,z1),(x2,y2,z2),(x1,y2,z2)],'down':[(x1,y1,z2),(x2,y1,z2),(x2,y1,z1),(x1,y1,z1)]}
            D={'north':(16-x2,16-y2,16-x1,16-y1),'south':(x1,16-y2,x2,16-y1),'west':(z1,16-y2,z2,16-y1),'east':(16-z2,16-y2,16-z1,16-y1),'up':(x1,z1,x2,z2),'down':(x1,16-z2,x2,16-z1)}
            rot=e.get('rotation'); M=None
            if rot:
                o=np.array(rot.get('origin',[8,8,8]),float)
                def ax(k,a):
                    c,q=math.cos(math.radians(a)),math.sin(math.radians(a))
                    return np.array({'x':[[1,0,0],[0,c,-q],[0,q,c]],'y':[[c,0,q],[0,1,0],[-q,0,c]],'z':[[c,-q,0],[q,c,0],[0,0,1]]}[k])
                M=ax(rot['axis'],rot['angle']) if 'axis' in rot else ax('z',rot.get('z',0))@ax('y',rot.get('y',0))@ax('x',rot.get('x',0))
            for f,d in (e.get('faces') or {}).items():
                if f not in C: continue
                t=s.ref(tx,d.get('texture'))
                if t is None: continue
                P=np.array(C[f],float)
                if M is not None: P=(P-o)@M.T+o
                n=np.cross(P[1]-P[0],P[3]-P[0]); 
                P=((P-8)*sc)@R.T+tr
                N=np.cross(P[1]-P[0],P[3]-P[0])
                u=d.get('uv') or D[f]; uv=[(u[0],u[1]),(u[2],u[1]),(u[2],u[3]),(u[0],u[3])]; k=int(d.get('rotation',0))//90
                uv=uv[-k:]+uv[:-k] if k else uv
                if N[2]>=-1e-9 and (x1!=x2 and y1!=y2 and z1!=z2): continue   # corners run clockwise, so a visible face has a negative cross product
                a=np.abs(n); shade=.8 if a[2]>=max(a[0],a[1]) else .62 if a[0]>=a[1] else 1.
                quads.append((P,uv,t,shade))
        if not quads: return None
        W=S*SS; buf=np.zeros((W,W,4),float); zb=np.full((W,W),-1e9); k=W/16
        for P,uv,t,shade in quads:
            X=(P[:,0]+8)*k; Y=(8-P[:,1])*k
            e1=np.array([X[1]-X[0],Y[1]-Y[0]]); e2=np.array([X[3]-X[0],Y[3]-Y[0]]); det=e1[0]*e2[1]-e1[1]*e2[0]
            if abs(det)<1e-6: continue
            a0,a1=max(0,int(X.min())),min(W,int(X.max())+2); b0,b1=max(0,int(Y.min())),min(W,int(Y.max())+2)
            if a0>=a1 or b0>=b1: continue
            gx,gy=np.meshgrid(np.arange(a0,a1)+.5-X[0],np.arange(b0,b1)+.5-Y[0])
            u=(gx*e2[1]-gy*e2[0])/det; v=(gy*e1[0]-gx*e1[1])/det; ins=(u>=0)&(u<1)&(v>=0)&(v<1)
            if not ins.any(): continue
            z=P[0,2]+u*(P[1,2]-P[0,2])+v*(P[3,2]-P[0,2])
            U=uv[0][0]+u*(uv[1][0]-uv[0][0])+v*(uv[3][0]-uv[0][0]); V=uv[0][1]+u*(uv[1][1]-uv[0][1])+v*(uv[3][1]-uv[0][1])
            h,w=t.shape[:2]; px=t[np.clip((V/16*h).astype(int),0,h-1),np.clip((U/16*w).astype(int),0,w-1)].astype(float)
            sl=zb[b0:b1,a0:a1]; ok=ins&(z>sl+1e-4)&(px[...,3]>20); px[...,:3]*=shade
            tgt=buf[b0:b1,a0:a1]; al=px[...,3:4]/255; ta=tgt[...,3:4]/255; oa=al+ta*(1-al)
            mix=np.concatenate([(px[...,:3]*al+tgt[...,:3]*ta*(1-al))/np.maximum(oa,1e-6),oa*255],-1)
            tgt[ok]=mix[ok]; sl[ok&(px[...,3]>200)]=z[ok&(px[...,3]>200)]
        im=Image.fromarray(np.clip(buf,0,255).astype('uint8'))
        bb=im.getbbox()
        if not bb: return None
        w,h=bb[2]-bb[0],bb[3]-bb[1]
        if max(w,h)<W*.8 or max(w,h)>=W*.99:   # small or oversized 3D models: fit to the tile
            c=im.crop(bb); q=max(w,h); m=Image.new('RGBA',(q,q)); m.paste(c,((q-w)//2,(q-h)//2)); im=m
        prem=np.asarray(im).astype(float); prem[...,:3]*=prem[...,3:]/255
        r=np.asarray(Image.fromarray(prem.astype('uint8')).resize((S,S),Image.LANCZOS if im.width>S else Image.NEAREST)).astype(float); a=np.maximum(r[...,3:],1); r[...,:3]=np.clip(r[...,:3]*255/a,0,255)
        return Image.fromarray(r.astype('uint8'))
