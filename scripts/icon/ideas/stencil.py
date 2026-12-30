"""プロペラ機を、重ならない少ない図形だけで描く案（1色。部品の前後は、すき間で見せる）。
  python scripts/icon/ideas/stencil.py <書き出すフォルダ>   → <番号>.svg（46〜）と一覧の sheet3.svg
3Dのプロペラ機を傾けて撮る → 部品ごとの輪かくを直線にまとめる → 手前から順に、奥の部品をすき間のぶん削る → 角を同じ丸みにする。"""
import os, sys
from plane3d import *
from icons import path, clipped
from others import tube, wing, flat
from shapely.geometry import MultiPolygon

def fus(prof): return tube(prof, n=40)
def craft(kind, end=(-1.1, .45, .12)):   # end：操縦席のうしろの端 (x, z, 半分の幅)
    """部品 → 凸の点の集まり。kind：low（低い翼）・high（高い翼）・bi（2枚翼）・race（細い競技機）"""
    race = kind == 'race'; m = {}
    m['fus'] = fus([(2.5, .34, 0), (2.2, .5, 0), (.4, .56, 0), (-4.2, .1, .16)] if not race else [(2.9, .28, 0), (2.4, .42, 0), (.2, .46, 0), (-4.4, .08, .12)])
    m['spin'] = tube([(3.45, .02, 0), (2.85, .27, 0)], n=24)
    a, b = (1.15, -.55); z = {'low': -.32, 'race': -.2, 'high': .66, 'bi': -.42}[kind]; sp = {'low': 4.6, 'race': 4.3, 'high': 4.8, 'bi': 4.0}[kind]
    dz = {'low': .45, 'race': .2, 'high': .1, 'bi': .15}[kind]
    for n, s in (('L', 1), ('R', -1)):
        m['wing'+n] = [slab((a, b, s*(0 if kind == 'high' else .2), z, .16), (a-(.75 if race else .45), b+(.05 if race else .25), s*sp, z+dz, .08))]
        if kind == 'bi': m['up'+n] = [slab((a+.45, b+.45, 0, 1.25, .14), (a+.3, b+.45, s*4.3, 1.35, .08))]
        m['stab'+n] = [slab((-3.1, -4.05, s*.05, .18, .1), (-3.5, -4.15, s*1.65, .22, .06))]
    m['fin'] = [[(x, s*.04, z) for x, z in ((-2.9, .2), (-4.2, .15), (-3.85, 1.55), (-4.4, 1.55)) for s in (-1, 1)]]
    if kind == 'high': m['can'] = [[(x, y, z) for x, z, w in ((1.35, .42, .44), (.85, .62, .42), (-.9, .62, .4), (-1.5, .4, .34), (1.2, .1, .5), (-1.2, .1, .46)) for y in (-w, w)]]
    else: m['can'] = [[(x, y, z) for x, z, w in ((1.15, .44, .36), (.55, .98, .24), (-.35, .98, .22), end) for y in (-w, w)]]
    return m
def blade(ang, r=1.5, w=.17):
    a = math.radians(ang); return [[(2.72, q*w*math.cos(a)+t*math.sin(a), t*math.cos(a)-q*w*math.sin(a)) for t in (-r, r) for q in (-1, 1)]]

def straight(g, tol): return g.convex_hull.simplify(tol) if tol else g
def soft(g, r, r2=None):
    g = g.buffer(-r, join_style=2).buffer(r, quad_segs=16); r2 = r*.7 if r2 is None else r2
    return g.buffer(r2, quad_segs=16, join_style=2).buffer(-r2, quad_segs=16)
def big(g, a): return unary_union([p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > a])

def stencil(kind, az, el, rot, layers, w=820, cx=512, cy=512, dist=13, gap=20, r=11, tol=9, prop=None, spinner=True, amin=900, **c):
    """layers：手前から順に、ひとつにまとめる部品の組。返すのは重ならない図形のリスト"""
    cam = Cam(az, el, dist); m = craft(kind, **c)
    if prop is not None: m['prop'] = blade(prop)
    if not spinner: m.pop('spin')
    S = {n: affinity.rotate(unary_union([cam.hull(h) for h in hs]).simplify(4), rot, origin=(0, 0)) for n, hs in m.items()}
    used = sum(layers, []); x0, y0, x1, y1 = unary_union([S[n] for n in used if n in S]).bounds; k = w/max(x1-x0, y1-y0)
    T = lambda g: affinity.translate(affinity.scale(affinity.translate(g, -(x0+x1)/2, -(y0+y1)/2), k, k, origin=(0, 0)), cx, cy)
    out, front = [], Polygon()
    for L in layers:
        p = 'prop' in L
        g = unary_union([T(S[n]).simplify(0 if p else tol) for n in L if n in S]) - front.buffer(gap, join_style=2, mitre_limit=4)   # 角を丸める前の形で切る（すき間がまっすぐになる）
        if not p: g = g.buffer(-r*.9, join_style=2).buffer(r*.9, join_style=2, mitre_limit=4).simplify(5)   # 細い出っぱりを落とす
        front = front | g; g = big(soft(g, 5 if p else r), 300 if p else amin)
        if not g.is_empty: out.append(g)
    return out
def shapes(o): return sum(len(g.geoms) if hasattr(g, 'geoms') else 1 for g in o)

# ── 案。N は手前の側、F は奥の側（az が 180 より大きいと右が手前）
def lay(kind, az, el):
    N, F = ('R', 'L') if az > 180 else ('L', 'R'); front = az < 90 or az > 270; body = ['fus', 'stab'+N, 'fin']
    if kind == 'high': L = [['wing'+N, 'wing'+F], ['can'], body, ['stab'+F]]
    elif kind == 'bi': L = [['up'+N, 'up'+F], ['can'], body, ['wing'+N], ['wing'+F], ['stab'+F]]
    elif el < 0: L = [['wing'+N, 'wing'+F, 'fus', 'stab'+N, 'stab'+F], ['fin']]
    else: L = [['can'], body+['wing'+N], ['wing'+F], ['stab'+F]]
    return [['spin'], ['prop']]+L if front else L+[['spin'], ['prop']]
def mark(kind, az, el, rot, layers=None, **k): return stencil(kind, az, el, rot, layers or lay(kind, az, el), **k)
START = 46; O = []
def comp(name, note, back, fore, **opt):
    def w(f): O.append(('I', name, note, lambda: (flat(back) + ''.join(path(g, fore) for g in f())), f)); return f
    return w
@comp('上昇', '機首を上げてのぼる', '#E4E8EA', '#24343D')
def _(): return mark('low', 308, 24, -46, w=800)
@comp('旋回', '翼をかたむけて曲がる', '#F2C4CE', '#16204F')
def _(): return mark('low', 322, 42, -34, w=800)
@comp('上からひねる', '背中を見せて上へ', '#FF6B4A', '#FFF4E8')
def _(): return mark('low', 334, 60, -84, w=790)
@comp('見送る', 'うしろから。遠ざかっていく', '#BFDDF5', '#16204F')
def _(): return mark('low', 212, 56, -46, layers=[['can'], ['fus', 'wingR', 'stabR', 'stabL'], ['wingL'], ['spin']], w=820, end=(-2.1, .33, .12))
@comp('おなかを見上げる', 'いちばん少ない図形。空を見上げた形', '#FFC93C', '#1B2A41')
def _(): return mark('low', 304, -48, -40, layers=[['spin'], ['wingR', 'wingL', 'fus', 'stabR', 'stabL']], w=820)
@comp('高い翼', '翼が胴体の上を通る遊覧機', '#0E7C7B', '#FFE8D6')
def _(): return mark('high', 330, 40, -44, w=840)
@comp('複葉機', '2枚の翼を、ずらした線で', '#C1292E', '#FFF1DC')
def _(): return mark('bi', 324, 34, -30, w=800)
@comp('競技機', '細い機体でするどく', '#16204F', '#F2C4CE')
def _(): return mark('race', 296, 36, -52, w=820)
@comp('プロペラを見せる', '回る羽根を1本の線にした', '#2F4BFF', '#FFFFFF')
def _(): return mark('race', 318, 28, -30, w=830, prop=40)
@comp('はみ出す', '枠を突きぬける大きさ', '#F5F0E6', '#D7382D')
def _(): return mark('low', 322, 46, -42, w=1230, cx=545, cy=505, gap=28, r=15)
@comp('図形3つ', '操縦席も省いて、限界まで', '#D9F25F', '#14281D')
def _(): return mark('low', 316, 38, -52, layers=[['fus', 'wingR', 'stabR', 'fin'], ['wingL'], ['stabL']], w=800, gap=26, r=14, spinner=False)
@comp('2機で飛ぶ', '同じ形をふたつ。ふたりのしるし', '#16204F', None)
def _(): m = O[-2][4](); return [[affinity.translate(affinity.scale(g, .62, .62, origin=(512, 512)), x, y) for g in m] for x, y in ((-140, -150), (150, 155))]
O[-1] = O[-1][:3] + (lambda f=O[-1][4]: flat('#16204F') + ''.join(path(g, c) for o, c in zip(f(), ('#F2C4CE', '#BFDDF5')) for g in o), lambda f=O[-1][4]: f()[0])

def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); cells = []; S = 380
    for i, (_g, name, note, f, sh) in enumerate(O):
        n = i+START; body = clipped(f()); rb = clipped(body, 273); x, y = 20+i % 4*(S+20), 20+i//4*(S+40)
        open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{body}</svg>')
        cells.append(f'<svg x="{x}" y="{y}" width="{S}" height="{S}" viewBox="0 0 1024 1024">{rb}</svg><text x="{x}" y="{y+S+18}" font-size="16">{n} {name}（{shapes(sh())}）</text>')
    H = 20+math.ceil(len(O)/4)*(S+40)
    open(f'{out}/sheet3.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1620" height="{H}"><rect width="1620" height="{H}" fill="#fff"/>{"".join(cells)}</svg>'); print(len(O), H)
if __name__ == '__main__': main()
