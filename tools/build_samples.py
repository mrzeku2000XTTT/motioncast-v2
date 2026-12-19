import argparse, math, json, struct
from pathlib import Path

parser=argparse.ArgumentParser(description="Generate original MotionCast sample GLB meshes.")
parser.add_argument("output",type=Path,nargs="?",default=Path(__file__).resolve().parents[1]/"src"/"sample-assets")
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
raw=bytearray()
views=[]
accessors=[]
primitives=[]
materials=[]
pack=lambda *n: struct.pack('<'+'I'*len(n),*n)
def add(tris,color):
    points=[p for tri in tris for p in tri]
    b=struct.pack('<'+'f'*len(points)*3,*(x for p in points for x in p))
    views.append({'buffer':0,'byteOffset':len(raw),'byteLength':len(b)})
    raw.extend(b)
    accessors.append({'bufferView':len(views)-1,'componentType':5126,'type':'VEC3','count':len(points),
       'min':[min(p[i] for p in points) for i in range(3)],'max':[max(p[i] for p in points) for i in range(3)]})
    materials.append({'pbrMetallicRoughness':{'baseColorFactor':[*color,1.0],'metallicFactor':0,'roughnessFactor':0.7}})
    primitives.append({'attributes':{'POSITION':len(accessors)-1},'material':len(materials)-1})
def solid(p,color):
    faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    add([(p[a],p[b],p[c]) for a,b,c,d in faces]+[(p[a],p[c],p[d]) for a,b,c,d in faces],color)
def box(x,y,z,a,h,l,c):
    solid([(x+i*a/2,y,z+j*l/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]+
          [(x+i*a/2,y+h,z+j*l/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]], c)
def wheel(x,y,z,w,r,c):
    verts=lambda side:[(x+side*w/2,y+r*math.cos(i*math.tau/12),z+r*math.sin(i*math.tau/12)) for i in range(12)]
    A,B=verts(-1),verts(1); tris=[]
    for i in range(12):
        j=(i+1)%12
        tris += [(A[i],B[i],B[j]),(A[i],B[j],A[j]),((x-w/2,y,z),A[i],A[j]),((x+w/2,y,z),B[j],B[i])]
    add(tris,c)
def write(name):
    j={'asset':{'version':'2.0','generator':'MotionCast QA fixture'},'scene':0,'scenes':[{'nodes':[0]}],
       'nodes':[{'mesh':0}],'meshes':[{'primitives':primitives}],'materials':materials,'accessors':accessors,'bufferViews':views,'buffers':[{'byteLength':len(raw)}]}
    data=json.dumps(j,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    (args.output/name).write_bytes(pack(0x46546c67,2,28+len(data)+len(raw))+pack(len(data),0x4e4f534a)+data+pack(len(raw),0x004e4942)+raw)
    for seq in (raw,views,accessors,primitives,materials): seq.clear()

red=(0.67,0.055,0.03)
box(0,0.30,0,1.75,.55,3.8,red)
box(0,.84,-.95,1.65,.17,.95,red)
solid([(-.78,.85,-.65),(.78,.85,-.65),(.78,.85,1.05),(-.78,.85,1.05),
       (-.60,1.40,-.23),(.60,1.40,-.23),(.60,1.40,.78),(-.60,1.40,.78)],(.07,.16,.23))
for x in (-.88,.88):
    for z in (-1.20,1.20):
        wheel(x,.34,z,.32,.34,(.04,.04,.045))
        wheel(x*1.15,.34,z,.08,.16,(.52,.53,.57))
for x in (-.61,.61):
    box(x,.60,-1.92,.32,.16,.045,(1,.89,.51))
    box(x,.58,1.92,.30,.18,.04,(.55,.015,.025))
write('Red-rover.glb')
box(0,0,0,.87,.70,.87,(.16,.56,.43))
for x in (-.35,.35):
    box(x,.70,0,.10,.08,.9,(.09,.23,.19))
write('Mint-crate.glb')

# Original peaceful utility shuttle, nose toward model-space -Z.
navy=(.035,.19,.29); ice=(.48,.78,.84); grey=(.19,.30,.38); orange=(.76,.36,.08)
solid([(-.65,.22,-1.27),(.65,.22,-1.27),(.88,.22,1.62),(-.88,.22,1.62),
       (-.45,.80,-1.06),(.45,.80,-1.06),(.65,.80,1.49),(-.65,.80,1.49)],ice)
solid([(-.21,.36,-2.31),(.21,.36,-2.31),(.65,.22,-1.27),(-.65,.22,-1.27),
       (-.13,.53,-2.19),(.13,.53,-2.19),(.45,.80,-1.06),(-.45,.80,-1.06)],ice)
solid([(-.43,.76,-1.0),(.43,.76,-1.0),(.49,.76,.45),(-.49,.76,.45),
       (-.27,1.08,-.63),(.27,1.08,-.63),(.40,1.10,.34),(-.40,1.10,.34)],navy)
for sign in (-1,1):
   x=.62*sign
   solid([(x,.31,-.18),(2.14*sign,.31,.75),(2.34*sign,.31,1.36),(x,.31,1.10),
          (x,.48,-.18),(2.14*sign,.40,.75),(2.34*sign,.42,1.36),(x,.56,1.10)],ice)
   box(1.28*sign,.26,1.0,.40,.46,1.24,grey)
   box(1.28*sign,.34,1.66,.28,.28,.07,orange)
   box(.49*sign,0,.55,.13,.23,1.05,grey)
   box(2.14*sign,.40,1.23,.16,.09,.21,orange)
box(0,.78,1.29,.15,.55,.52,grey)
write('Blue-shuttle.glb')

red=(.87,.032,.045)
burgundy=(.45,.023,.027)
highlight=(.98,.064,.069)
tint=(.075,.113,.151)
vent=(.031,.043,.047)
rim=(.41,.43,.46)
def bands(slices,colors):
    # The longitudinal slices each carry z and scaled transverse x/y profile points.
    for (z,a),(z2,b) in zip(slices,slices[1:]):
        for i in range(len(a)):
            j=(i+1)%len(a)
            add([((*a[i],z),(*a[j],z),(*b[j],z2)),((*a[i],z),(*b[j],z2),(*b[i],z2))],colors[i%len(colors)])
    for z,profile in (slices[0],slices[-1]):
        x=sum(x for x,y in profile)/len(profile); y=sum(y for x,y in profile)/len(profile)
        add([((x,y,z),(*profile[i],z),(*profile[(i+1)%len(profile)],z)) for i in range(len(profile))],colors[0])
def lower(z,w,y,low):
    return (z,[(-w*.80,low),(w*.80,low),(w,low+.16),(w,y-.13),(w*.88,y),(-w*.88,y),(-w,y-.13),(-w,low+.16)])
bands([lower(-2.32,.80,.68,.40),lower(-2.12,.94,.77,.30),lower(-1.38,.94,.86,.33),lower(-.63,.949,.89,.31),
       lower(.96,.943,.89,.31),lower(1.6,.927,.83,.32),lower(2.25,.845,.75,.37)],
      [burgundy,red,red,red,highlight,red,red,red])
def quad(a,b,c,d,col):
    add([(a,b,c),(a,c,d)],col)
# Low roofline, sloped glass and red framing.
bottom=[(-.775,.85,-1.03),(.775,.85,-1.03),(.773,.89,1.30),(-.773,.89,1.30)]
top=[(-.611,1.31,-.50),(.611,1.31,-.50),(.609,1.30,.68),(-.609,1.30,.68)]
for i in range(4):
    j=(i+1)%4
    quad(bottom[i],bottom[j],top[j],top[i],tint if i!=2 else (.079,.106,.132))
quad(*top,red)
for x in (-1,1):
    for z in (-1.40,1.37):
        wheel(x*.901,.331,z,.22,.331,(.025,.026,.032))
        wheel(x*1.023,.331,z,.026,.198,rim)
        wheel(x*1.039,.331,z,.014,.108,(.15,.16,.171))
    box(x*.63,.63,-2.316,.33,.056,.018,(.80,.89,.93))
    box(x*.65,.635,2.248,.34,.060,.017,(.70,.019,.045))
    box(x*.83,.88,-.63,.17,.085,.21,red)
    # narrow red pillars and a thin belt line emphasize a sedan, not an off-road truck
    y=.945
    box(x*.778,y,.59,.018,.035,.43,burgundy)
box(0,.415,-2.320,1.20,.139,.024,vent)
box(0,.566,-2.325,.71,.029,.012,vent)
box(0,.505,-2.34,.26,.060,.015,(.65,.68,.67))
box(0,.545,2.262,.29,.07,.020,(.65,.68,.67))
write('Red-parking-sedan.glb')
