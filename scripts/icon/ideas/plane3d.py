"""かんたんな3Dの旅客機を、いろんな画角のカメラで撮って、平らな形（shapely）にする。
座標：x＝機首の向き、y＝左の翼、z＝上。az=0 は正面、90 は左の真横、180 は真うしろ。el は見下ろす角度（マイナスは見上げ）。"""
import math
import numpy as np
from shapely.geometry import MultiPoint, Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import affinity

R = 0.66
def fus_ring(x):
    nose, tail = 4.6, -4.9
    if x > 3.0:
        u = (x - 3.0)/(nose - 3.0); r = R*math.sqrt(max(0, 1 - u**2.1)); z = -0.16*u*u
    elif x < -1.6:
        u = (-1.6 - x)/(-1.6 - tail); r = R*(1 - 0.80*u**1.5); z = 0.42*u**1.5
    else: r, z = R, 0
    return r, z
def fus_pt(x, th):     # th：上から左へはかる角度
    r, z = fus_ring(x); return (x, r*math.sin(th), z + r*math.cos(th))
def ring(x, r, y=0, z=0, n=64):
    return [(x, y + r*math.sin(2*math.pi*k/n), z + r*math.cos(2*math.pi*k/n)) for k in range(n)]

def slab(a, b):   # a, b：(前縁x, 後縁x, y, z, 厚み)
    return [(x, y, z + s*t/2) for (x0, x1, y, z, t) in (a, b) for x in (x0, x1) for s in (-1, 1)]
def model(chunk=1.0, eng_r=0.44):
    """部品 → 凸の点の集まりのリスト"""
    m = {}
    xs = [4.6 - 1.6*(k/24)**2 for k in range(25)] + [0.5, -1.6] + [-1.6 - 3.3*k/16 for k in range(1, 17)]
    rs = [[fus_pt(x, 2*math.pi*k/64) for k in range(64)] for x in xs]
    m['fus'] = [a + b for a, b in zip(rs, rs[1:])]
    for n, s in (('L', 1), ('R', -1)):
        m['wing'+n] = [slab((1.45, -1.05, s*0.35, -0.30, 0.34*chunk), (-1.55, -2.35, s*4.7, 0.32, 0.14*chunk))]
        m['stab'+n] = [slab((-3.45, -4.55, s*0.1, 0.35, 0.2*chunk), (-4.55, -5.05, s*1.85, 0.52, 0.12*chunk))]
        ey, ez = s*1.75, -0.78
        prof = [(1.75, .93), (1.55, 1), (0.9, 1), (0.2, .72)]
        er = [ring(x, eng_r*k, ey, ez) for x, k in prof]
        m['eng'+n] = [a + b for a, b in zip(er, er[1:])]
        m['in'+n] = [ring(1.76, eng_r*0.62, ey, ez)]
        m['ex'+n] = [ring(0.19, eng_r*0.45, ey, ez)]
    m['fin'] = [[(x, s*0.1*chunk, z) for x, z in ((-2.75, 0.6), (-4.5, 0.4), (-4.45, 2.45), (-5.15, 2.45)) for s in (-1, 1)]]
    return m

class Cam:
    def __init__(s, az, el, dist=30, roll=0, aim=(0, 0, 0)):
        a, e = math.radians(az), math.radians(el)
        d = np.array([math.cos(e)*math.cos(a), math.cos(e)*math.sin(a), math.sin(e)])
        s.aim = np.array(aim, float); s.pos = s.aim + d*dist; f = -d
        up = np.array([0, 0, 1.]) if abs(el) < 89 else np.array([math.copysign(1, el), 0, 0.])
        r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f)
        c, q = math.cos(math.radians(roll)), math.sin(math.radians(roll))
        s.r, s.u, s.f, s.k = c*r + q*u, c*u - q*r, f, dist
    def p(s, v):
        v = np.array(v, float) - s.pos; z = v @ s.f
        assert z > 0.15, 'カメラのうしろ'
        return (100*s.k*(v @ s.r)/z, -100*s.k*(v @ s.u)/z)
    def far(s, pts): return float(np.linalg.norm(np.mean(np.array(pts, float), axis=0) - s.pos))
    def sees(s, pt, n): return (s.pos - np.array(pt, float)) @ np.array(n, float) > 0.02*np.linalg.norm(s.pos - np.array(pt, float))
    def hull(s, pts): return MultiPoint([s.p(v) for v in pts]).convex_hull

def rnd(g, r): return g.buffer(-r).buffer(2*r).buffer(-r) if r else g
def shoot(cam, chunk=1.0, eng_r=0.44, r=5, order=None, skip=()):
    """[(名前, 形)] を奥から手前の順で返す"""
    m = model(chunk, eng_r); out = []
    for n, hs in m.items():
        if n in skip or n[:2] in ('in', 'ex'): continue
        g = rnd(unary_union([cam.hull(h) for h in hs]), r)
        out.append((n, g, cam.far(sum(hs, []))))
    out.sort(key=lambda t: -t[2])
    if order: out.sort(key=lambda t: order.index(t[0]))
    res = [(n, g) for n, g, _ in out]
    for n in 'LR':     # エンジンの穴
        for k, nx in (('in', 1), ('ex', -1)):
            if 'eng'+n in skip or k+n in skip: continue
            pts = m[k+n][0]
            if cam.sees(np.mean(pts, axis=0), (nx, 0, 0)):
                i = [q[0] for q in res].index('eng'+n); res.insert(i+1, ('hole'+n, cam.hull(pts)))
    return res
def patch(cam, x0, x1, t0, t1, n=16):
    """胴体の表面に貼った四角（窓）。裏がわなら None"""
    pts = [(x0+(x1-x0)*k/n, t0) for k in range(n+1)] + [(x1, t0+(t1-t0)*k/n) for k in range(1, n+1)] + \
          [(x1+(x0-x1)*k/n, t1) for k in range(1, n+1)] + [(x0, t1+(t0-t1)*k/n) for k in range(1, n)]
    good = [cam.p(fus_pt(x, math.radians(t))) for x, t in pts
            if cam.sees(fus_pt(x, math.radians(t)), (0.25 if x > 3 else 0, math.sin(math.radians(t)), math.cos(math.radians(t))))]
    if len(good) < 5: return None
    g = Polygon(good).buffer(0); return g if g.area > 1 else None
def trail(cam, y, z, x0, x1, r0, r1, n=40):
    """エンジンのうしろにのびる飛行機雲"""
    hs = [ring(x0+(x1-x0)*(k/n)**1.5, r0+(r1-r0)*(k/n), y, z, 24) for k in range(n+1)]
    return unary_union([cam.hull(a+b) for a, b in zip(hs, hs[1:])])
