"""Tiny flat-shaded OBJ renderer: orthographic, painter's order replaced by a z-buffer. Pillow only."""
from PIL import Image
import math
def load(path):
    path=str(path); mats={}; V=[]; F=[]; cur=None; base=path.rsplit('/',1)[0]
    for l in open(path,encoding='utf8',errors='replace'):
        p=l.split()
        if not p: continue
        if p[0]=='mtllib':
            m=None
            try:
                for q in open(base+'/'+l.split(None,1)[1].strip(),encoding='utf8',errors='replace'):
                    r=q.split()
                    if r and r[0]=='newmtl': m=q.split(None,1)[1].strip()
                    elif r and r[0]=='Kd': mats[m]=tuple(float(x) for x in r[1:4])
            except OSError: print('no mtl for',path)
        elif p[0]=='v': V.append(tuple(float(x) for x in p[1:4]))
        elif p[0]=='usemtl': cur=l.split(None,1)[1].strip()
        elif p[0]=='f':
            ix=[int(x.split('/')[0]) for x in p[1:]]; ix=[i-1 if i>0 else len(V)+i for i in ix]
            for k in range(1,len(ix)-1): F.append((ix[0],ix[k],ix[k+1],cur))
    return V,F,mats
def render(model,width,yaw=0,pitch=0,srgb=True,tint=None,pad=1,scale=None):
    V,F,M=model; cy,sy,cp,sp=math.cos(yaw),math.sin(yaw),math.cos(pitch),math.sin(pitch); P=[]
    for x,y,z in V:
        a=x*cy+z*sy; b=-x*sy+z*cy; P.append((a, y*cp-b*sp, y*sp+b*cp))
    x0=min(p[0] for p in P);x1=max(p[0] for p in P);y0=min(p[1] for p in P);y1=max(p[1] for p in P)
    s=scale or (width-2*pad)/(x1-x0); W=int((x1-x0)*s)+2*pad+1; H=int((y1-y0)*s)+2*pad+1
    img=Image.new('RGBA',(W,H)); px=img.load(); Z=[[-1e9]*W for _ in range(H)]; L=(-.35,.75,.56)
    for a,b,c,m in F:
        A,B,C=P[a],P[b],P[c]; u=[B[i]-A[i] for i in range(3)]; v=[C[i]-A[i] for i in range(3)]
        n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]); d=math.sqrt(sum(q*q for q in n)) or 1
        if n[2]<0: n=tuple(-q for q in n)
        lum=.62+.5*max(0,sum(n[i]*L[i] for i in range(3))/d); k=M.get(m,(.6,.6,.6))
        if tint: k=tint(m,k)
        if srgb: k=[q**(1/2.2) for q in k]
        col=tuple(max(0,min(255,int(255*q*lum))) for q in k)+(255,)
        X=[((p[0]-x0)*s+pad,(y1-p[1])*s+pad,p[2]) for p in (A,B,C)]
        det=(X[1][1]-X[2][1])*(X[0][0]-X[2][0])+(X[2][0]-X[1][0])*(X[0][1]-X[2][1])
        if abs(det)<1e-9: continue
        for yy in range(max(0,int(min(q[1] for q in X))),min(H,int(max(q[1] for q in X))+1)):
            for xx in range(max(0,int(min(q[0] for q in X))),min(W,int(max(q[0] for q in X))+1)):
                w0=((X[1][1]-X[2][1])*(xx+.5-X[2][0])+(X[2][0]-X[1][0])*(yy+.5-X[2][1]))/det
                w1=((X[2][1]-X[0][1])*(xx+.5-X[2][0])+(X[0][0]-X[2][0])*(yy+.5-X[2][1]))/det
                if w0<0 or w1<0 or w0+w1>1: continue
                z=w0*X[0][2]+w1*X[1][2]+(1-w0-w1)*X[2][2]
                if z>Z[yy][xx]: Z[yy][xx]=z; px[xx,yy]=col
    return img
