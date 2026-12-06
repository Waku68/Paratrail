from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import unary_union
from shapely import affinity
import math
def rnd(g, r):
    return g.buffer(-r, join_style=1).buffer(r, join_style=1) if r else g
def mirror(pts): return [Polygon(pts), Polygon([(-x, y) for x, y in pts])]
def top_plane(fw=40, ew=34, eng=(120, -128, -14), gap=13, r=9, wing=((0, -52), (300, 112), (300, 150), (0, 84)),
              tail=((0, 196), (118, 252), (118, 274), (0, 254)), length=(-262, 252), engines=True):
    """Ultra-simple top view, nose up (-y). Returns (body, engines)."""
    fus = LineString([(0, length[0]), (0, length[1])]).buffer(fw, quad_segs=32)
    body = unary_union([fus, *mirror(wing), *mirror(tail)])
    E = Polygon()
    if engines:
        ex, y0, y1 = eng
        E = unary_union([LineString([(s*ex, y0 + ew), (s*ex, y1 - ew*0.2)]).buffer(ew, quad_segs=32) for s in (1, -1)])
        body = body - E.buffer(gap)
    return rnd(body, r), E
def place(g, x, y, ang, s):
    """rotate by ang (deg, nose-up frame -> screen) then scale and move"""
    g = affinity.scale(g, s, s, origin=(0, 0)); g = affinity.rotate(g, ang, origin=(0, 0))
    return affinity.translate(g, x, y)
def ring_arc(cx, cy, r, w, t0, t1, n=200):
    """constant-width arc from t0 to t1 (radians) with round ends"""
    pts = [(cx + r*math.cos(t0 + (t1-t0)*k/n), cy + r*math.sin(t0 + (t1-t0)*k/n)) for k in range(n+1)]
    return LineString(pts).buffer(w/2, quad_segs=32)
def taper_arc(cx, cy, r, w0, w1, t0, t1, n=240):
    """arc whose width goes from w0 to w1 (polygon from offset curves, round start cap)"""
    outer, inner = [], []
    for k in range(n+1):
        u = k/n; t = t0 + (t1-t0)*u; w = w0 + (w1-w0)*u
        outer.append((cx + (r + w/2)*math.cos(t), cy + (r + w/2)*math.sin(t)))
        inner.append((cx + (r - w/2)*math.cos(t), cy + (r - w/2)*math.sin(t)))
    poly = Polygon(outer + inner[::-1]).buffer(0)
    return poly | Point(cx + r*math.cos(t0), cy + r*math.sin(t0)).buffer(w0/2, quad_segs=32)
