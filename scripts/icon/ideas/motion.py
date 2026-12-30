"""少ない図形のプロペラ機に、影と動きを足した案（58〜）。
  python scripts/icon/ideas/motion.py <書き出すフォルダ>   → <番号>.svg と一覧の sheet4.svg
影：光の向きを決めて、胴体の影の側・翼に落ちる影・地面に落ちる影を3Dで計算する。
動き：旋回・宙返りの道すじを3Dで置き、機体と同じカメラで撮る（遠近がそろう）。"""
import os, sys
import numpy as np
from plane3d import *
from icons import path, clipped, curve
from others import flat, circ, ell, poly
import stencil as st
from stencil import soft, big, shapes, lay, blade

def unit(v): v = np.array(v, float); return v/np.linalg.norm(v)
SPAN = {'low': 4.6, 'race': 4.3}; WZ = {'low': (-.32, .45), 'race': (-.2, .2)}; WX = {'low': (1.15, -.55, .7, -.3), 'race': (1.15, -.55, .4, -.5)}
def past(R, phi, roll=0):
    """上（機体の背中の側）へ曲がる道の、phi だけ前の位置に点を移す"""
    c, s, a, b = math.cos(phi), math.sin(phi), math.cos(roll), math.sin(roll)
    def f(p):
        x, y, z = p; y, z = a*y-b*z, b*y+a*z; z -= R
        return (c*x + s*z, y, -s*x + c*z + R)
    return f

class Fly:
    def __init__(s, kind, az, el, rot, w=800, cx=512, cy=512, dist=11, light=(.2, .5, 1), layers=None, gap=20, r=11, tol=8, prop=None, slices=None, move=None, ref=None, end=(-1.1, .45, .12)):
        s.k, s.gap, s.r, s.light = kind, gap, r, unit(light)
        s.cam = Cam(az, el, dist); m = st.craft(kind, end)
        if prop is not None: m['prop'] = blade(prop)
        if slices:      # 翼のうしろを、流れる線にほどく
            sp = SPAN[kind]; z0, dz = WZ[kind]; x0, x1, tx0, tx1 = WX[kind]
            for n, sg in (('L', 1), ('R', -1)):
                for y0, y1, L in slices:
                    P_ = []
                    for y in (y0, y1):
                        t = (y-.2)/(sp-.2); b = x1+(tx1-x1)*t; P_ += [(b+.3, sg*y, z0+dz*t), (b-L, sg*y, z0+dz*t)]
                    m['wing'+n] = m['wing'+n] + [P_]
        s.m = {n: [[move(p) for p in h] for h in hs] for n, hs in m.items()} if move else m
        s.rot = rot; raw = {n: s.raw(hs) for n, hs in s.m.items()}
        if ref: s.T = ref.T
        else:
            base = {n: s.raw(hs) for n, hs in st.craft(kind, end).items() if n != 'spin'}
            x0, y0, x1, y1 = unary_union(list(base.values())).bounds; k = w/max(x1-x0, y1-y0)
            s.T = lambda g: affinity.translate(affinity.scale(affinity.translate(g, -(x0+x1)/2, -(y0+y1)/2), k, k, origin=(0, 0)), cx, cy)
        s.S = {n: s.T(g) for n, g in raw.items()}
        s.sharp, front = [], Polygon()
        for L in layers or lay(kind, az, el):
            p = 'prop' in L
            g = unary_union([s.S[n].simplify(0 if p else tol) for n in L if n in s.S]) - front.buffer(gap, join_style=2, mitre_limit=4)
            if not p: g = g.buffer(-r*.8, join_style=2).buffer(r*.8, join_style=2, mitre_limit=4).simplify(4)
            front = front | g
            if not g.is_empty: s.sharp.append((p, g, 'spin' in L))
    def raw(s, hs): return affinity.rotate(unary_union([s.cam.hull(h) for h in hs]).simplify(3), s.rot, origin=(0, 0))
    def img(s, hs): return s.T(affinity.rotate(unary_union([s.cam.hull(h) for h in hs]), s.rot, origin=(0, 0)))
    def mark(s): return [g for g in (big(soft(g, 5 if p else s.r), 300 if p else 700) for p, g, _ in s.sharp) if not g.is_empty]
    def shade(s):
        """影になる所（画面の上の形）"""
        l = s.light; out = []; f = s.m['fus']; n = 40
        side = []                       # 胴体：法線が光と反対の面
        for h in f:
            a, b = h[:n], h[n:]
            for k in range(n):
                t = 2*math.pi*(k+.5)/n; q = [a[k], a[(k+1) % n], b[k], b[(k+1) % n]]
                nv = (.0, math.sin(t), math.cos(t))
                if np.dot(nv, l) < 0 and np.dot(nv, s.cam.pos-np.mean(q, axis=0)) > 0: side.append(q)
        cap = [p for k, p in enumerate(f[0][:n]) if np.dot((0, math.sin(2*math.pi*k/n), math.cos(2*math.pi*k/n)), l) <= .02]   # 鼻先の丸も半分は影
        if s.cam.pos[0] > 0 and len(cap) > 2: side.append(cap)
        if side: out.append(s.img(side).buffer(1).simplify(5) & s.S['fus'].buffer(4))
        z0, dz = WZ[s.k]; sp = SPAN[s.k]
        for nm, sg in (('L', 1), ('R', -1)):       # 翼：裏から見ていれば全部影。表なら、胴体の影が落ちる所
            nv = unit((0, -sg*dz/(sp-.2), 1)); w = s.S['wing'+nm] - s.S['fus']; up = np.dot(nv, s.cam.pos) > 0
            if (np.dot(nv, l) > 0) != up: out += [w, s.S['stab'+nm] - s.S['fus']]; continue
            c = np.dot(nv, (0, sg*.2, z0+.08)); hs = []
            for h in f + s.m['can']:
                q = [tuple(np.array(p)-l*((np.dot(nv, p)-c)/np.dot(nv, l))) for p in h if np.dot(nv, p) > c]
                if len(q) > 3: hs.append(q)
            if hs: out.append(s.img(hs).simplify(5) & w)
        for q in s.m['can']:            # 操縦席：光と反対の横の面
            sg = -1 if l[1] > 0 else 1; v = [p for p in q if p[1]*sg > 0]
            if np.dot((0, sg, .3), s.cam.pos) > 0: out.append(s.img([v]))
        sg = -1 if l[1] > 0 else 1
        if sg*s.cam.pos[1] > 0: out.append(s.S['fin'] - s.S['fus'])
        return unary_union(out)
    def tones(s, gap=0):
        """(明るい所, 影の所)。重ならない"""
        sh = s.shade(); L, D = [], []
        for p, g, spin in s.sharp:
            if spin: L.append(soft(g, s.r)); continue      # 小さなスピナーは塗り分けない
            a, b = (g, Polygon()) if p else (g-sh.buffer(gap, join_style=2), g & sh)
            if gap == 0:      # となり合う色どうしは、外の角だけ丸める
                o = soft(g, 5 if p else s.r); a, b = big((o-sh).buffer(-2.5).buffer(2.5), 500), big((o & sh).buffer(-2.5).buffer(2.5), 500)
            else: a, b = big(soft(a, 5 if p else s.r*.8), 700), big(soft(b, s.r*.8), 700)
            if not a.is_empty: L.append(a)
            if not b.is_empty: D.append(b)
        return L, D
    def ground(s, h, skip=()):          # 地面（機体の下 h）に落ちる影
        l = s.light; P_ = lambda p: tuple(np.array(p)-l*((p[2]+h)/l[2]))
        return soft(unary_union([s.img([[P_(p) for p in q] for q in hs]).simplify(4) for n, hs in s.m.items() if n not in ('prop', 'spin', *skip)]), 5)
    def trail(s, y, R, a, b, w0, w1, z=0, x=0, n=70):   # 曲がる道すじ。a〜b はさかのぼる角度
        q = []
        for k in range(n+1):
            t = k/n; f = past(R, a+(b-a)*t); rr = w0+(w1-w0)*t
            q.append([f((x, y+rr*math.cos(c), z+rr*math.sin(c))) for c in [2*math.pi*j/10 for j in range(10)]])
        return s.img([i+j for i, j in zip(q, q[1:])])
    def arcs(s, R, a, w0, w1):          # 翼の先から、同じ中心をまわる2本の弧（手前へ曲がる旋回）
        z0, dz = WZ[s.k]; pt = lambda p: np.array(s.img([[tuple(np.array(p)+np.array(e)*.02) for e in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))]]).centroid.coords[0])
        o, h = pt((0, 0, 0)), pt((2, 0, 0)); h = unit(h-o); C = o + np.array([-h[1], h[0]])*R; out = []
        for g in (1, -1):
            v = pt((WX[s.k][3], g*(SPAN[s.k]-.1), z0+dz))-C; q, t = np.hypot(*v), math.atan2(v[1], v[0])
            out.append(curve([(C[0]+q*math.cos(t-a*k/70), C[1]+q*math.sin(t-a*k/70)) for k in range(4, 71)], w0, w1))
        return out
def fit(groups, w, cx=512, cy=512):      # まとめて枠に合わせる
    x0, y0, x1, y1 = unary_union(sum(groups, [])).bounds; k = w/max(x1-x0, y1-y0)
    return [[affinity.translate(affinity.scale(affinity.translate(g, -(x0+x1)/2, -(y0+y1)/2), k, k, origin=(0, 0)), cx, cy) for g in gs] for gs in groups]
def P(gs, c): return ''.join(path(g, c) for g in (gs if isinstance(gs, list) else [gs]))
def cut(g, gs, gap=20): return g - unary_union(gs).buffer(gap, join_style=2, mitre_limit=3)
THREE = [['fus', 'wingR', 'stabR', 'fin'], ['wingL'], ['stabL']]

START = 58; O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w
@comp('J', '光と影', '3色だけ。胴体の影が翼に落ちる')
def _():
    f = Fly('low', 318, 40, -46, w=850, light=(.35, .75, .75)); L, D = f.tones(); return flat('#FF7A4D') + P(L, '#FFF4E6') + P(D, '#7A1F2B')
@comp('J', '逆光', '見上げたおなかは影。ふちだけ光る')
def _():
    f = Fly('low', 308, -36, -44, w=860, dist=10, layers=[['spin'], ['wingR', 'wingL', 'fus', 'stabR', 'stabL']]); m = unary_union(f.mark())
    e = m - affinity.translate(m, 26, 30)      # 光が左上から当たるふち
    o = flat('#FFB03A') + path(circ(330, 300, 190), '#FFD983') + P(m, '#3A1230'); return o + P(big(e.buffer(-3).buffer(3), 500), '#FF6B3D')
@comp('J', '地面の影', '低く飛ぶ。離れた影で高さが分かる')
def _():
    f = Fly('low', 318, 46, -34, w=600, cx=600, cy=350, light=(.3, .62, 1), layers=THREE); m = f.mark(); return flat('#F3D9A4') + P(big(cut(f.ground(4.4), m), 3000), '#D59B4B') + P(m, '#1F2A44')
@comp('J', '影はもう1機', '影がとなりを飛ぶ相手になる')
def _():
    f = Fly('low', 322, 52, -50, w=600, cx=375, cy=365, light=(-.55, .5, 1), layers=THREE); m = f.mark(); return flat('#16204F') + P(big(cut(f.ground(5.6), m, 24), 6000), '#7FB4EA') + P(m, '#F7B9C6')
@comp('J', '影が道になる', '影をうしろへ引きのばして、飛んできた道に')
def _():
    f = Fly('low', 316, 40, -48, w=700, cx=600, cy=420, layers=THREE); m = f.mark(); u = unary_union(m); dx, dy = -900, 760
    ex = unary_union([Polygon([a, b, (b[0]+dx, b[1]+dy), (a[0]+dx, a[1]+dy)]).buffer(0) for g in m for p in (g.geoms if hasattr(g, 'geoms') else [g]) for c in [list(p.exterior.simplify(2).coords)] for a, b in zip(c, c[1:])])
    return flat('#1FA7A0') + P(ex-u, '#14807F') + P(m, '#FFF6E0')

@comp('K', '旋回の弧', '翼の先から2本の弧。名前のとおりの2本の軌跡')
def _():
    f = Fly('low', 318, 34, -40, w=660, cx=640, cy=385, layers=THREE); m = f.mark(); t = f.arcs(620, 1.5, 26, 5)
    return flat('#2F4BFF') + P([cut(g, m, 16) for g in t], '#9FB0FF') + P(m, '#FFFFFF')
@comp('K', 'ほどける翼', '翼のうしろが速さの線になる')
def _():
    f = Fly('low', 320, 46, -48, w=720, cx=610, cy=440, layers=THREE, tol=2, gap=24, r=8, slices=[(2.0, 2.65, 3.4), (3.05, 3.7, 5.2), (4.1, 4.6, 2.4)]); return flat('#E8352E') + P(f.mark(), '#FFF1E3')
@comp('K', '残像', 'ひねりながら上がる3コマ')
def _():
    o, acc = flat('#1B1036'), []
    for w, cx, cy, roll, c in ((560, 690, 345, 0, '#FFD9E1'), (430, 400, 610, .5, '#C0578F'), (330, 195, 815, .95, '#6B3490')):
        m = Fly('low', 316, 38, -48, w=w, cx=cx, cy=cy, layers=THREE, gap=15, r=8, move=past(10, 0, roll)).mark()
        o += P([cut(g, acc, 18) for g in m] if acc else m, c); acc = acc+m
    return o
@comp('K', 'せまる翼', '広角でぐっと近く。手前の翼が枠を突きぬける')
def _():
    f = Fly('low', 338, 24, -38, w=1240, cx=470, cy=560, dist=6.4, light=(.3, .9, .5), gap=28, r=14); L, D = f.tones(); return flat('#FFD23F') + P(L, '#1D3557') + P(D, '#E63946')
@comp('K', '宙返り', '輪の道すじの上を飛ぶ')
def _():
    f = Fly('low', 296, 14, 0, w=430, dist=26, layers=THREE, gap=14, r=7); m = f.mark(); t = [f.trail(0, 4.6, .95, 5.45, .1, .5)]; m, t = fit([m, t], 800)
    return flat('#F2C4CE') + P(cut(t[0], m, 18), '#FFFFFF') + P(m, '#16204F')
@comp('K', '追いかけっこ', '2機がひとつの輪をまわる')
def _():
    f = Fly('low', 316, 42, -20, w=450, cx=655, cy=268, layers=THREE, gap=14, r=8); m = f.mark()
    R_, o = 330, flat('#FFF2DC'); arc = lambda a, b: curve([(512+R_*math.cos(math.radians(a+(b-a)*k/60)), 512+R_*math.sin(math.radians(a+(b-a)*k/60))) for k in range(61)], 24, 5)
    A = cut(arc(260, 150), m, 20); turn = lambda g: affinity.rotate(g, 180, origin=(512, 512)); m2 = [turn(g) for g in m]
    return o + P(cut(A, m2, 20), '#E4572E') + P(m, '#E4572E') + P(cut(turn(A), m, 20), '#17618C') + P(m2, '#17618C')
@comp('L', '光る旋回', '光と影に、2本の弧を足した')
def _():
    f = Fly('low', 318, 38, -42, w=690, cx=630, cy=385, gap=15, light=(.35, .8, .7)); L, D = f.tones(); m = f.mark(); t = f.arcs(620, 1.5, 26, 5)
    return flat('#16204F') + P(cut(t[0], m, 16), '#F2C4CE') + P(cut(t[1], m, 16), '#8EC3F0') + P(L, '#FFFFFF') + P(D, '#6F7FB8')
@comp('L', '海をかすめる', '影と波の線で、低さと速さを出す')
def _():
    f = Fly('low', 304, 20, -14, w=700, cx=560, cy=330, light=(.1, .3, 1), layers=THREE); m = f.mark(); g = big(cut(f.ground(2.7), m), 4000); o = flat('#19B5C4')
    for y, a, b in ((570, -60, 170), (690, -60, 330), (570, 930, 1090), (810, -60, 200), (780, 720, 1090), (890, 620, 830)): o += P(cut(LineString([(a, y), (b, y)]).buffer(15), [g], 26), '#8FE6EC')
    return o + P(g, '#0B6B7F') + P(m, '#FFFFFF')
@comp('L', '光と影の2機', 'ならんで曲がる2機。それぞれに影の色')
def _():
    o = flat('#FFE9D6')
    for cx, cy, a, b in ((365, 340, '#F2788F', '#A52F52'), (655, 690, '#4A90D9', '#1D3F86')):
        f = Fly('low', 318, 40, -46, w=560, cx=cx, cy=cy, gap=13, r=8, light=(.35, .75, .75)); L, D = f.tones(); o += P(L, a) + P(D, b)
    return o
@comp('L', '光と影の追いかけっこ', '68番に影をつけて、今のアイコンの色に')
def _():
    o = flat('#16204F'); turn = lambda g: affinity.rotate(g, 180, origin=(512, 512)); K = dict(w=450, cx=655, cy=268, gap=13, r=8)
    f = Fly('low', 316, 42, -20, light=(.35, .75, .75), **K); L, D = f.tones(); m = f.mark(); m2 = [turn(g) for g in m]
    A = cut(curve([(512+330*math.cos(math.radians(260-110*k/60)), 512+330*math.sin(math.radians(260-110*k/60))) for k in range(61)], 24, 5), m, 20)
    o += P(cut(A, m2), '#F2C4CE') + P(L, '#F7CBD5') + P(D, '#C4728F')
    return o + P(cut(turn(A), m), '#8EC3F0') + P([turn(g) for g in L], '#BFDDF5') + P([turn(g) for g in D], '#5B86C9')
def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); cells = []; S = 380
    for i, (_g, name, note, f) in enumerate(O):
        n = i+START; body = clipped(f()); rb = clipped(body, 273); x, y = 20+i % 4*(S+20), 20+i//4*(S+40)
        open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{body}</svg>')
        cells.append(f'<svg x="{x}" y="{y}" width="{S}" height="{S}" viewBox="0 0 1024 1024">{rb}</svg><text x="{x}" y="{y+S+18}" font-size="16">{n} {name}</text>')
    H = 20+math.ceil(len(O)/4)*(S+40)
    open(f'{out}/sheet4.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1620" height="{H}"><rect width="1620" height="{H}" fill="#fff"/>{"".join(cells)}</svg>'); print(len(O), H)
if __name__ == '__main__': main()
