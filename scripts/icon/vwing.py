import sys, math; sys.path.insert(0, '.')
from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import unary_union
from shapely import affinity
from flat import rnd
def C(x, y, r): return Point(x, y).buffer(r, quad_segs=128)
def vwing(vx=512, vy=600, span=400, rise=290, t=70, f=0.52, r=110, kind='ring', hole=0.52, gap=20, join='mitre',
          fus=0, fin=0, curve=0, tilt=0, near=1.0, taper=1.0, tipcap='round'):
    """front view: V = wings (dihedral), O = engines hung under each wing. near>1 enlarges the left engine (bank)."""
    parts, discs = [], []
    arms = []
    for s in (-1, 1):
        tip = (vx + s*span, vy - rise)
        if curve:   # gull wing: arc through vertex and tip, bulging downward
            pts = []
            for k in range(41):
                u = k/40
                x = vx + s*span*u; y = vy - rise*u + curve*math.sin(math.pi*u)*0.5 - curve*u*(1-u)*0
                y = vy - rise*(u**1.6) if curve > 0 else y
                pts.append((x, y))
            arm = LineString(pts)
        else:
            arm = LineString([(vx, vy), tip])
        arms.append(arm)
        # engine hangs below the wing at fraction f (perpendicular to the local wing direction)
        p = arm.interpolate(f, normalized=True); q = arm.interpolate(min(f + 0.01, 1), normalized=True)
        dx, dy = q.x - p.x, q.y - p.y; L = math.hypot(dx, dy); dx, dy = dx/L, dy/L
        nx, ny = (-dy, dx) if s < 0 else (dy, -dx)
        if ny < 0: nx, ny = -nx, -ny               # point downward
        rr = r*(near if s < 0 else 1.0)
        cx, cy = p.x + nx*(t/2 + gap + rr*0.9), p.y + ny*(t/2 + gap + rr*0.9)
        D = C(cx, cy, rr); discs.append(D)
        if kind == 'ring': parts.append(D - C(cx - 0.06*rr, cy - 0.08*rr, rr*hole))
        else: parts.append(D)
    js = {'mitre': 2, 'round': 1}[join]
    V = LineString(list(arms[0].coords)[::-1] + list(arms[1].coords)[1:]).buffer(t/2, cap_style=1 if tipcap == 'round' else 2, join_style=js, mitre_limit=10)
    extra = []
    if fus: extra.append(C(vx, vy - fus*0.35, fus))
    if fin: extra.append(rnd(Polygon([(vx - 24, vy - t*0.2), (vx + 24, vy - t*0.2), (vx + 10, vy - t*0.2 - fin), (vx - 18, vy - t*0.2 - fin)]), 10))
    body = unary_union([V] + extra)
    body = body - unary_union(discs).buffer(gap)
    m = unary_union([body] + parts)
    if tilt: m = affinity.rotate(m, tilt, origin=(vx, vy))
    return m
def fitc(m, target=760, cy=512):
    x0, y0, x1, y1 = m.bounds; k = target/max(x1-x0, y1-y0)
    m = affinity.translate(m, -(x0+x1)/2, -(y0+y1)/2); m = affinity.scale(m, k, k, origin=(0, 0))
    return affinity.translate(m, 512, cy)

def vwing2(vx=512, vy=600, span=420, rise=260, t0=96, t1=34, f=0.42, r=115, hole=0.52, gap=20, fus=0, fus_dy=0.0,
           fin=0, kind='ring', tilt=0, near=1.0, tip_r=14):
    """tapered V wings (thick root, thin tip) + engines hung under them; optional fuselage circle at the vertex"""
    parts, discs, wings = [], [], []
    for s in (-1, 1):
        tx, ty = vx + s*span, vy - rise
        dx, dy = tx - vx, ty - vy; L = math.hypot(dx, dy); ux, uy = dx/L, dy/L
        nx, ny = -uy, ux
        W = Polygon([(vx + nx*t0/2, vy + ny*t0/2), (tx + nx*t1/2, ty + ny*t1/2), (tx - nx*t1/2, ty - ny*t1/2), (vx - nx*t0/2, vy - ny*t0/2)])
        wings.append(rnd(W, tip_r))
        # engine below the wing at fraction f
        px, py = vx + dx*f, vy + dy*f
        tw = t0 + (t1 - t0)*f
        dn = (nx, ny) if ny > 0 else (-nx, -ny)
        rr = r*(near if s < 0 else 1.0)
        cx, cy = px + dn[0]*(tw/2 + gap + rr*0.92), py + dn[1]*(tw/2 + gap + rr*0.92)
        D = C(cx, cy, rr); discs.append(D)
        parts.append(D - C(cx - 0.06*rr, cy - 0.08*rr, rr*hole) if kind == 'ring' else D)
    body = unary_union(wings)
    body = body | C(vx, vy, t0/2)      # fill the joint
    F = None
    if fus:
        F = C(vx, vy - fus*fus_dy, fus)
    if fin:
        body = body | rnd(Polygon([(vx - 26, vy - (fus or t0/2)*0.5), (vx + 26, vy - (fus or t0/2)*0.5), (vx + 12, vy - (fus or 40) - fin), (vx - 20, vy - (fus or 40) - fin)]), 12)
    if F is not None:
        body = (body - F.buffer(gap)) | F
    body = body - unary_union(discs).buffer(gap)
    m = unary_union([body] + parts)
    if tilt: m = affinity.rotate(m, tilt, origin=(vx, vy))
    return m

def vwing3(vx=512, vy=600, span=420, rise=260, t0=96, t1=34, f=0.45, r=120, hole=0.52, gap=18, drop=0.45,
           mode='front', kind='ring', fus=0, fin=0, tilt=0, near=1.0, tip_r=14, see_through=False, uniform=False):
    """O overlapping the V. drop = how far the engine centre sits below the wing centre-line, in radii.
    mode: 'front' (O in front, white gap), 'merge' (one shape), 'behind' (V in front, cuts the O)"""
    wings, engs, discs = [], [], []
    for s in (-1, 1):
        tx, ty = vx + s*span, vy - rise
        dx, dy = tx - vx, ty - vy; L = math.hypot(dx, dy); ux, uy = dx/L, dy/L
        nx, ny = -uy, ux
        a, b = (t0, t1) if not uniform else (t0*0.75, t0*0.75)
        W = Polygon([(vx + nx*a/2, vy + ny*a/2), (tx + nx*b/2, ty + ny*b/2), (tx - nx*b/2, ty - ny*b/2), (vx - nx*a/2, vy - ny*a/2)])
        wings.append(rnd(W, tip_r))
        dn = (nx, ny) if ny > 0 else (-nx, -ny)
        rr = r*(near if s < 0 else 1.0)
        cx, cy = vx + dx*f + dn[0]*drop*rr, vy + dy*f + dn[1]*drop*rr
        D = C(cx, cy, rr); H = C(cx - 0.06*rr, cy - 0.08*rr, rr*hole)
        discs.append(D); engs.append((D - H) if kind == 'ring' else D)
    V = unary_union(wings) | C(vx, vy, (t0 if not uniform else t0*0.75)/2)
    if fin: V = V | rnd(Polygon([(vx - 26, vy - (fus or 40)*0.5), (vx + 26, vy - (fus or 40)*0.5), (vx + 12, vy - (fus or 40) - fin), (vx - 20, vy - (fus or 40) - fin)]), 12)
    if fus:
        F = C(vx, vy, fus); V = (V - F.buffer(gap)) | F
    E = unary_union(engs); Dall = unary_union(discs)
    if mode == 'front':
        cut = E.buffer(gap) if see_through else Dall.buffer(gap)
        m = unary_union([V - cut, E])
    elif mode == 'merge':
        m = unary_union([V - (Dall - E) if not see_through else V, E])
        m = unary_union([V, Dall]) - (Dall - E) if kind == 'ring' else unary_union([V, E])
    else:  # behind: V cuts through the rings
        m = unary_union([E - V.buffer(gap), V])
    if tilt: m = affinity.rotate(m, tilt, origin=(vx, vy))
    return m
