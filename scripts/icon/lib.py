from shapely.geometry import Point, Polygon, box, LineString
from shapely import affinity
from shapely.ops import unary_union
import math

NAVY = '#16204F'; PINK = '#F2C4CE'; PAPER = '#FBF1EF'; ACCENT = '#F74D7E'

class Sketch:
    """Shapes built from circles/ellipses; remembers construction guides."""
    def __init__(self):
        self.guides = []  # svg snippets
    def circle(self, cx, cy, r, guide=True):
        if guide: self.guides.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}"/>')
        return Point(cx, cy).buffer(r, quad_segs=256)
    def ellipse(self, cx, cy, rx, ry, rot=0, guide=True):
        if guide: self.guides.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" transform="rotate({rot} {cx:.1f} {cy:.1f})"/>')
        e = affinity.scale(Point(0, 0).buffer(1, quad_segs=256), rx, ry, origin=(0, 0))
        e = affinity.rotate(e, rot, origin=(0, 0))
        return affinity.translate(e, cx, cy)
    def line(self, x1, y1, x2, y2):
        self.guides.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
    def halfplane(self, x1, y1, x2, y2, guide=True):
        """Region to the LEFT of directed line (x1,y1)->(x2,y2) in screen coords (y down)."""
        if guide:
            dx, dy = x2-x1, y2-y1; L = math.hypot(dx, dy); ux, uy = dx/L, dy/L
            self.line(x1-ux*2000, y1-uy*2000, x2+ux*2000, y2+uy*2000)
        dx, dy = x2-x1, y2-y1; L = math.hypot(dx, dy); ux, uy = dx/L*5000, dy/L*5000
        nx, ny = uy, -ux  # left normal (screen)
        return Polygon([(x1-ux, y1-uy), (x2+ux, y2+uy), (x2+ux+nx, y2+uy+ny), (x1-ux+nx, y1-uy+ny)])
    def lens_circle(self, b, tipL, tipR, guide=True):
        """circle through two tip points and a point b=(x,y) (3-point circle)."""
        (x1, y1), (x2, y2), (x3, y3) = tipL, tipR, b
        d = 2*(x1*(y2-y3)+x2*(y3-y1)+x3*(y1-y2))
        ux = ((x1*x1+y1*y1)*(y2-y3)+(x2*x2+y2*y2)*(y3-y1)+(x3*x3+y3*y3)*(y1-y2))/d
        uy = ((x1*x1+y1*y1)*(x3-x2)+(x2*x2+y2*y2)*(x1-x3)+(x3*x3+y3*y3)*(x2-x1))/d
        r = math.hypot(x1-ux, y1-uy)
        return self.circle(ux, uy, r, guide)

def path_d(geom):
    polys = [geom] if geom.geom_type == 'Polygon' else list(getattr(geom, 'geoms', []))
    out = []
    for p in polys:
        if p.is_empty or p.geom_type != 'Polygon': continue
        for ring in [p.exterior, *p.interiors]:
            pts = list(ring.coords)
            out.append('M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in pts[:-1]) + 'Z')
    return ' '.join(out)

def svg(mark, sk, *, bg=PINK, fg=NAVY, guides=False, ghost=False, transform='', size=1024, rounded=True, extra=''):
    rx = size*0.225 if rounded else 0
    g = ''
    if guides:
        g = f'<g transform="{transform}" fill="none" stroke="{fg}" stroke-width="3" opacity=".9">{"".join(sk.guides)}</g>'
    op = '.18' if ghost else '1'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="{size}" height="{size}">'
            f'<defs><clipPath id="c"><rect width="1024" height="1024" rx="{1024*0.225 if rounded else 0}"/></clipPath></defs>'
            f'<g clip-path="url(#c)"><rect width="1024" height="1024" fill="{bg}"/>'
            f'<g transform="{transform}"><path d="{path_d(mark)}" fill="{fg}" fill-rule="evenodd" opacity="{op}"/></g>{g}{extra}</g></svg>')

class Frame:
    """Local coordinate frame: rotate(a) then translate(tx,ty). Wraps a Sketch."""
    def __init__(self, sk, tx=0, ty=0, a=0, s=1):
        self.sk, self.tx, self.ty, self.a, self.s = sk, tx, ty, a, s
    def _g(self, geom):
        geom = affinity.scale(geom, self.s, self.s, origin=(0, 0))
        geom = affinity.rotate(geom, self.a, origin=(0, 0))
        return affinity.translate(geom, self.tx, self.ty)
    def _wrap(self, n0):
        new = self.sk.guides[n0:]
        del self.sk.guides[n0:]
        self.sk.guides.append(f'<g transform="translate({self.tx:.1f} {self.ty:.1f}) rotate({self.a}) scale({self.s})">' + ''.join(new) + '</g>')
    def circle(self, *a, **k):
        n0 = len(self.sk.guides); g = self.sk.circle(*a, **k); self._wrap(n0); return self._g(g)
    def ellipse(self, *a, **k):
        n0 = len(self.sk.guides); g = self.sk.ellipse(*a, **k); self._wrap(n0); return self._g(g)
    def lens_circle(self, *a, **k):
        n0 = len(self.sk.guides); g = self.sk.lens_circle(*a, **k); self._wrap(n0); return self._g(g)
    def halfplane(self, *a, **k):
        n0 = len(self.sk.guides); g = self.sk.halfplane(*a, **k); self._wrap(n0); return self._g(g)
    def poly(self, pts):
        return self._g(Polygon(pts))
    def pt(self, x, y):
        from shapely.geometry import Point as P
        p = self._g(P(x, y)); return (p.x, p.y)

def fit(mark, target=760, cx=512, cy=512):
    x0, y0, x1, y1 = mark.bounds
    k = target / max(x1-x0, y1-y0)
    return f'translate({cx} {cy}) scale({k:.4f}) translate({-(x0+x1)/2:.2f} {-(y0+y1)/2:.2f})'

def clean(m, min_area=300):
    from shapely.geometry import MultiPolygon
    polys = [m] if m.geom_type == 'Polygon' else list(m.geoms)
    keep = []
    for p in polys:
        if p.area < min_area: continue
        holes = [h for h in p.interiors if Polygon(h).area >= min_area]
        keep.append(Polygon(p.exterior, holes))
    return unary_union(keep)
