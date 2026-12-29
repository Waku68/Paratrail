"""旅客機いがいの案（紙飛行機・プロペラ機・気球など）。色も案ごとに変える。番号は icons.py の続き（26〜）。
  python scripts/icon/ideas/others.py <書き出すフォルダ>   → <番号>.svg と一覧の sheet2.svg"""
import os, sys, math
from plane3d import *
from icons import d, path, bg, clipped, cloud, curve
START = 26
W = '#FFFFFF'
def flat(c): return f'<rect width="1024" height="1024" fill="{c}"/>'
def circ(x, y, r): return Point(x, y).buffer(r, quad_segs=64)
def poly(*p, r=0): return rnd(Polygon(p), r) if r else Polygon(p)
def line(*p, w=10): return LineString(p).buffer(w, quad_segs=24)
def ell(x, y, a, b, rot=0): return affinity.rotate(affinity.scale(circ(x, y, 1), a, b), rot)
def grp(s, x=0, y=0, k=1, rot=0): return f'<g transform="translate({x} {y}) rotate({rot}) scale({k})">{s}</g>'

# ── 3D：部品は (名前, 凸の点の集まりのリスト, 色, 角の丸み)
def tube(prof, y=0, n=48):   # prof：(x, 半径, 中心z)
    rs = [ring(x, r, y, z, n) for x, r, z in prof]; return [a+b for a, b in zip(rs, rs[1:])]
def wing(x0, x1, y, z, t, tx0=None, tx1=None, tz=None, y0=0):
    tx0 = x0 if tx0 is None else tx0; tx1 = x1 if tx1 is None else tx1; tz = z if tz is None else tz
    return [slab((x0, x1, y0, z, t), (tx0, tx1, y, tz, t*.6))]
def disc(x, r, y=0, z=0): return [ring(x, r, y, z, 64)]
def rod(a, b, r=.05): return [[tuple(p[i]+s*(r if i == j else 0) for i in range(3)) for p in (a, b) for j in range(3) for s in (-1, 1)]]
def wheel(x, y, z, r=.34, t=.12): return [[(x+r*math.cos(a), y+s*t, z+r*math.sin(a)) for a in [2*math.pi*k/32 for k in range(32)] for s in (-1, 1)]]

def draw3(parts, cam, w, cx, cy, rot=0, order=None, edge=0, line_=W, gap=0, gapc=None):
    """部品を奥から順に。gap は重なりのすき間、edge は外の縁"""
    out = []
    for n, hs, c, r in parts:
        g = unary_union([cam.hull(h) for h in hs]); g = rnd(g, r) if r else g
        out.append([n, affinity.rotate(g, rot, origin=(0, 0)), c, cam.far(sum(hs, []))])
    out.sort(key=lambda t: -t[3])
    if order: out.sort(key=lambda t: next((i for i, o in enumerate(order) if t[0].startswith(o)), 50))
    x0, y0, x1, y1 = unary_union([t[1] for t in out]).bounds; k = w/max(x1-x0, y1-y0)
    T = lambda g: affinity.translate(affinity.scale(affinity.translate(g, -(x0+x1)/2, -(y0+y1)/2), k, k, origin=(0, 0)), cx, cy)
    for t in out: t[1] = T(t[1])
    s = path(unary_union([t[1] for t in out]).buffer(edge), line_) if edge else ''
    acc = []
    for n, g, c, _ in out:
        if gap:
            cut = g.buffer(gap); acc = [(a-cut, b) for a, b in acc]
        acc.append((g, c))
    return s + ''.join(path(g, c) if not isinstance(c, tuple) else path(g, c[0], c[1]) for g, c in acc if not g.is_empty)

def prop_plane(body, wingc, dark, glass, accent, high=True, bi=False, floats=False, wheels=True, spin=20):
    p = [('fus', tube([(2.1, .56, 0), (.6, .62, 0), (-.8, .55, .02), (-4.0, .13, .2)]), body, 6),
         ('cowl', tube([(2.55, .36, 0), (2.4, .5, 0), (1.7, .58, 0)]), accent, 5),
         ('spin', tube([(2.95, .03, 0), (2.8, .13, 0), (2.55, .2, 0)]), dark, 0),
         ('fin', [[(x, s*.06, z) for x, z in ((-2.7, .25), (-4.0, .2), (-3.65, 1.45), (-4.2, 1.45)) for s in (-1, 1)]], accent, 12)]
    zt = .78 if high else -.3
    if not bi:
        p.append(('cab', [[(x, y, z) for x, z, w in ((1.25, .4, .4), (.7, 1.0 if not high else .8, .38), (-.7, 1.0 if not high else .8, .38), (-1.5, .4, .3)) for y in (-w, w)]], glass, 6))
    for n, s in (('L', 1), ('R', -1)):
        p.append(('wing'+n, wing(1.05, -.45, s*4.3, zt, .2, .9, -.35, zt+.12), wingc, 16))
        if bi:
            p.append(('up'+n, wing(1.45, -.1, s*4.5, 1.5, .3, 1.3, 0, 1.55), accent, 10))
            for k, y in enumerate((1.3, 3.3)): p.append((f'strut{n}{k}', rod((.9, s*y, -.25), (1.1, s*y, 1.45), .05) + rod((-.1, s*y, -.25), (.2, s*y, 1.45), .05), dark, 0))
        p.append(('stab'+n, wing(-3.0, -3.9, s*1.45, .3, .12, -3.25, -3.95), wingc, 12))
        if floats:
            p.append(('float'+n, [[(x, s*1.1+q*.24, z) for x, z in ((2.7, -1.25), (2.2, -1.65), (-1.6, -1.6), (-2.0, -1.25), (1.6, -1.12)) for q in (-1, 1)]], accent, 6))
            p.append(('leg'+n, rod((.9, s*.4, -.4), (1.0, s*1.1, -1.25), .06) + rod((-.4, s*.4, -.4), (-.5, s*1.1, -1.25), .06), dark, 0))
        elif wheels:
            p.append(('wheel'+n, wheel(1.2, s*.95, -1.1), dark, 0)); p.append(('leg'+n, rod((.9, s*.35, -.4), (1.2, s*.9, -1.05), .06), dark, 0))
    a = math.radians(spin)
    p.append(('blur', disc(2.75, 1.35), (W, .45), 0))
    p.append(('blade', [[(2.76, .12*q*math.cos(a)+r*math.sin(a), r*math.cos(a)-.12*q*math.sin(a)) for r in (-1.3, 1.3) for q in (-1, 1)]], dark, 5))
    return p
PF = ['floatR', 'legR', 'wheelR']   # 奥の足

def paper(a, b, c, e):   # 紙飛行機：左の翼・右の翼・折り目の左右
    N, L, R_, K, IL, IR = (3, 0, 0), (-2.2, 1.9, .35), (-2.2, -1.9, .35), (-1.9, 0, -1.0), (-2.2, .28, .1), (-2.2, -.28, .1)
    return [('L', [[N, L, IL]], a, 0), ('R', [[N, R_, IR]], b, 0), ('kL', [[N, IL, K]], c, 0), ('kR', [[N, IR, K]], e, 0)]

O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w

# ── 紙飛行機
@comp('E', '紙飛行機', 'いちばん単純な飛行機。折り目の影だけで立体に')
def _(): return flat('#FF6F59') + draw3(paper('#FFFFFF', '#FFE3DB', '#F2B3A5', '#D98877'), Cam(238, 30, 9), 860, 500, 520, rot=-14, order=['R', 'kR', 'kL', 'L'])
@comp('E', '紙飛行機の寄り道', '点線の軌跡が、旅のメモのよう')
def _():
    q = lambda t: (350 + 62*t - 165*math.sin(t), 620 - 180*math.cos(t))
    pts = [(-60, 798)] + [q(-math.pi*1.0 + 7.0*k/220) for k in range(221)]
    x, y = pts[-1]; u, v = x-pts[-2][0], y-pts[-2][1]; m = math.hypot(u, v)   # 終わりの向きから、なめらかに飛行機へ
    A, B, Z = (x, y), (x+u/m*110, y+v/m*110), (690, 470)
    pts += [tuple((1-w)**2*A[i]+2*w*(1-w)*B[i]+w*w*Z[i] for i in (0, 1)) for w in [k/30 for k in range(1, 31)]]
    ln = LineString(pts); o = flat('#FFC93C'); k = 0
    while k*82+40 < ln.length:
        a, m, b = (ln.interpolate(k*82+t) for t in (0, 20, 40)); o += path(line((a.x, a.y), (m.x, m.y), (b.x, b.y), w=14), '#1E3A5F'); k += 1
    return o + draw3(paper('#FFFFFF', '#EAF0F6', '#B9C8D8', '#8FA5BC'), Cam(238, 30, 9), 520, 700, 330, rot=-20, order=['R', 'kR', 'kL', 'L'])
@comp('E', '紙飛行機がふたつ', '大きさをそろえた2機。ふたりのアプリらしく')
def _():
    o = flat('#0E7C7B')
    for x, y, c in ((590, 345, ('#FFE8D6', '#F6D3B8', '#E0A987', '#C98A66')), (440, 690, ('#FFB5A7', '#F79C8C', '#DB7565', '#BD5B4C'))):
        o += draw3(paper(*c), Cam(238, 30, 9), 560, x, y, rot=-12, order=['R', 'kR', 'kL', 'L'])
    return o
@comp('E', '折り紙の三角', '三角3つだけ。ロゴのように強い')
def _():
    n, l, k, i, r = (860, 170), (120, 470), (470, 880), (400, 600), (640, 820)
    return flat('#2F4BFF') + path(poly(n, l, i), W) + path(poly(n, i, k), '#A9B7FF') + path(poly(n, (500, 690), r), W) + path(poly((400, 600), (500, 690), k), '#6E82FF')

# ── プロペラ機
@comp('F', 'プロペラの正面', '鼻先とプロペラだけ。丸が1つなので顔に見えない')
def _():
    o = flat('#F4B942') + path(poly((-60, 470), (1084, 470), (1084, 560), (-60, 560)), '#B3261E')
    o += path(circ(512, 540, 285), '#D7382D') + path(circ(512, 540, 205), '#8E1B15')
    bl = unary_union([affinity.rotate(rnd(Polygon([(478, 540), (546, 540), (562, 200), (512, 140), (462, 200)]), 24), a, origin=(512, 540)) for a in (25, 145, 265)])
    return o + path(bl, '#FFF6E3') + path(circ(512, 540, 78), '#FFF6E3') + path(circ(512, 540, 40), '#D7382D')
@comp('F', '小さなプロペラ機', '遊覧飛行の2人乗り')
def _(): return flat('#4EA8DE') + cloud(250, 850, 1.1, '#BFE3F7') + draw3(prop_plane('#FFFFFF', '#FFD23F', '#22333B', '#22577A', '#EE4266'), Cam(318, 16, 11), 900, 512, 470, rot=-10, order=PF)
@comp('F', '赤い複葉機', 'むかしの冒険。翼が2枚')
def _(): return flat('#F6E7CB') + path(circ(512, 512, 370), '#F2A541') + draw3(prop_plane('#C1292E', '#E5383B', '#3D1308', '#3D1308', '#F0593E', bi=True, high=False), Cam(318, 22, 11), 900, 505, 505, rot=-8, order=PF+['wingR', 'wingL', 'strut'])
@comp('F', '空の横断幕', '幕を引いて飛ぶ。記念日のお祝い')
def _():
    s = draw3(prop_plane('#FFFFFF', '#FF5D8F', '#3B1F4B', '#3B1F4B', '#FF5D8F'), Cam(300, 24, 12), 640, 660, 330, rot=-12, order=PF)
    top = [(-60+k*8.0, 640+34*math.sin(k/9)-k*1.1) for k in range(86)]
    ban = Polygon(top + [(x, y+230) for x, y in top[::-1]]); h = unary_union([circ(-42, -20, 52), circ(42, -20, 52), rnd(poly((-90, 2), (90, 2), (0, 100)), 4)])
    o = flat('#8FD3E8') + path(line((470, 430), (600, 600), w=6) | line((470, 430), (600, 740), w=6), '#3B1F4B') + path(ban, '#FFFFFF')
    for x, y, c in ((130, 740, '#FF5D8F'), (400, 700, '#3B7DDD')): o += path(affinity.translate(h, x, y), c)
    return o + s
@comp('F', '水上機', '海に降りる。島への旅')
def _():
    o = flat('#FFD9A0') + path(circ(760, 330, 150), '#FF8552')
    wv = lambda y, a, p: Polygon([(-60, 1100)] + [(x, y+a*math.sin(x/70+p)) for x in range(-60, 1090, 10)] + [(1084, 1100)])
    o += path(wv(690, 16, 0), '#1B998B')
    o += draw3(prop_plane('#FFFFFF', '#F6511D', '#1D3557', '#1D3557', '#F6511D', floats=True), Cam(316, 10, 12), 880, 500, 520, rot=-3, order=PF)
    return o + path(wv(790, 16, 2), '#157F74') + path(wv(890, 16, 4), '#0F665D')
@comp('F', '双発プロペラ機', '真上から。島の上を飛ぶ')
def _():
    p = [('fus', tube([(4.0, .1, 0), (3.6, .45, 0), (2.6, .68, 0), (-1, .68, 0), (-4.4, .15, .1)]), '#F1F5F4', 8)]
    for n, s in (('L', 1), ('R', -1)):
        p += [('awing'+n, wing(1.5, -.9, s*5.0, -.2, .2, .1, -.75), '#DCE5EC', 22), ('bstab'+n, wing(-3.2, -4.2, s*1.9, 0, .1, -3.6, -4.2), '#DCE5EC', 14),
              ('ceng'+n, tube([(2.5, .28, 0), (2.3, .42, 0), (.6, .42, 0), (-1.1, .1, 0)], y=s*1.8), '#E4572E', 5),
              ('dprop'+n, [[(x, s*1.8+q*1.05, 0) for q in (-1, 1) for x in (2.6, 2.75)]], '#FFF3D6', 3)]
    p.append(('zwin', [[fx for fx in ((2.75, y, .7) for y in (-.42, .42))] + [(3.2, y, .6) for y in (-.3, .3)]], '#274060', 4))
    return flat('#2EC4B6') + path(ell(150, 900, 330, 250, 20), '#8FE3D9') + path(ell(120, 930, 240, 170, 20), '#FFE8A3') + path(ell(80, 960, 160, 110, 20), '#3F9C5A') + draw3(p, Cam(0, 90, 30), 860, 512, 512, rot=24, order=['a', 'b', 'c', 'd', 'fus', 'z'], gap=9)

# ── 形のちがう飛行機
@comp('G', 'グライダー', '長い翼で音もなく')
def _():
    p = [('fus', tube([(2.6, .05, 0), (2.2, .3, 0), (1.2, .42, 0), (-.8, .2, 0), (-3.6, .09, .1)]), W, 4), ('can', tube([(2.2, .16, .22), (1.6, .3, .28), (.6, .22, .3)]), '#6D2E46', 4),
         ('fin', [[(x, s*.05, z) for x, z in ((-3.0, .1), (-3.7, .1), (-3.4, 1.2), (-3.8, 1.2)) for s in (-1, 1)]], W, 6)]
    for n, s in (('L', 1), ('R', -1)): p += [('wing'+n, wing(.8, -.2, s*7.5, .2, .12, .35, -.05, .6), W, 5), ('stab'+n, wing(-3.4, -3.8, s*1.2, 1.15, .07), W, 4)]
    return bg('#FF9E6D', '#FFD9B8') + path(poly((-60, 860), (260, 640), (470, 790), (720, 560), (1084, 830), (1084, 1100), (-60, 1100)), '#D9596B') + path(poly((-60, 960), (360, 800), (700, 930), (1084, 790), (1084, 1100), (-60, 1100)), '#A23B5B') + draw3(p, Cam(305, 34, 14), 1040, 512, 430, rot=-6)
@comp('G', '超音速機', '細い機首と三角の翼。色の帯で速さを出す')
def _():
    P_ = [(0, -500), (24, -400), (40, -250), (66, -120), (120, 0), (205, 130), (268, 260), (268, 300), (60, 330), (22, 420), (0, 430)]
    g = rnd(Polygon(P_ + [(-x, y) for x, y in P_[::-1]]), 6); T = lambda g: affinity.translate(affinity.rotate(g, 40, origin=(0, 0)), 530, 490)
    o = flat('#5B2A86')
    for a, b, c in ((-150, -50, '#F06BA8'), (-50, 50, '#FF9F6B'), (50, 150, '#FFD66B')): o += path(T(box(a, 250, b, 1400)), c)
    return o + path(T(g), '#E3D5F2') + path(T(ell(0, 0, 38, 480) & g), W) + path(T(box(-60, -400, 60, -362) & g), '#5B2A86')
@comp('G', '三角のジェット', '翼だけの機体。矢印のように上へ')
def _():
    a = poly((512, 130), (900, 790), (700, 720), (512, 860), (324, 720), (124, 790), r=14)
    return flat('#E8FF5A') + path(a, '#14281D') + path(poly((512, 130), (512, 860), (324, 720), (124, 790)) & a, '#2F5D43') + path(poly((512, 330), (556, 450), (512, 520), (468, 450), r=8), '#E8FF5A')
@comp('G', '木のおもちゃ', '丸くて太い積み木の飛行機')
def _():
    f = rnd(box(190, 420, 830, 640), 0).buffer(-109).buffer(109, quad_segs=48)
    tail = rnd(Polygon([(180, 520), (150, 270), (290, 270), (400, 480)]), 34); w = affinity.rotate(box(410, 500, 560, 830).buffer(-74).buffer(74, quad_segs=48), 18); w0 = affinity.rotate(box(470, 250, 590, 480).buffer(-59).buffer(59, quad_segs=48), -18)
    o = flat('#BFE3D0') + path(w0, '#C98B4E') + path(tail, '#E76F51') + path(f, '#E9B872') + path(circ(700, 505, 42), '#6B4226') + path(circ(570, 505, 34), '#6B4226') + path(circ(460, 505, 34), '#6B4226')
    return grp(o.replace('<rect', '<rect x="-600" y="-600"').replace('width="1024" height="1024"', 'width="2400" height="2400"') + path(w, '#F4A261') + path(rnd(box(838, 330, 880, 730), 20), '#E76F51') + path(circ(859, 530, 42), '#6B4226'), 480, 520, 1, -12).replace('scale(1)', 'scale(.94) translate(-512 -530)')

# ── 飛行機いがいの空の乗りもの
def balloon(x, y, k, cols, rope='#5C3A21', basket='#8A5A34'):
    T = lambda g: affinity.translate(affinity.scale(g, k, k, origin=(0, 0)), x, y)
    e = rnd(circ(0, 0, 300) | poly((-262, 146), (262, 146), (78, 420), (-78, 420)), 20)
    o = path(T(line((-70, 410), (-56, 520), w=7) | line((70, 410), (56, 520), w=7)), rope) + path(T(e), cols[0])
    for a, c in ((.68, cols[1]), (.25, cols[2])): o += path(T(affinity.scale(e, a, 1, origin=(0, 0))), c)
    return o + path(T(rnd(box(-76, 508, 76, 610), 16)), basket) + path(T(rnd(box(-84, 400, 84, 432), 10)), cols[1])
@comp('H', '熱気球', '大きく1つ。しま模様が目印')
def _(): return flat('#7BDFF2') + cloud(180, 800, .9, '#D9F6FC') + cloud(900, 330, .7, '#D9F6FC') + balloon(512, 385, .98, ('#F25F5C', '#FFE066', '#F25F5C'))
@comp('H', 'ふたつの気球', 'ならんでのぼる2つ')
def _(): return bg('#FFB997', '#FFE5D4') + balloon(735, 590, .62, ('#0F4C5C', '#5FA8A8', '#0F4C5C')) + balloon(350, 345, .84, ('#E36414', '#FFF1D6', '#E36414'))
@comp('H', '飛行船', 'ゆっくり進む長い旅')
def _():
    b = ell(530, 450, 420, 190); o = flat('#22577A') + path(circ(780, 250, 90), '#C7F9CC')
    fins = [poly((60, 270), (230, 290), (330, 440), (150, 440), r=22), poly((60, 630), (230, 610), (330, 460), (150, 460), r=22)]
    o += ''.join(path(f, '#38A3A5') for f in fins) + path(b, '#80ED99') + path(b & affinity.translate(affinity.scale(b, 1.1, 1), 0, 130), '#57CC99') + path(poly((40, 420), (260, 435), (260, 465), (40, 480), r=8), '#22577A')
    return grp(o.replace('width="1024" height="1024"', 'x="-500" y="-500" width="2400" height="2400"') + path(rnd(box(440, 625, 690, 715), 30), '#C7F9CC') + ''.join(path(rnd(box(x, 645, x+44, 685), 8), '#22577A') for x in (470, 540, 610)), 20, 130, .92, -8)
@comp('H', 'ヘリコプター', '丸い操縦席と長いしっぽ')
def _():
    cab = ell(600, 540, 250, 190); tail = poly((420, 440), (100, 400), (60, 440), (420, 600), r=14)
    o = flat('#F7F052') + path(tail, '#D62246') + path(poly((50, 280), (130, 280), (170, 430), (60, 460), r=16), '#D62246') + path(cab, '#D62246')
    o += path(cab.buffer(-34) & box(610, 0, 1024, 560), '#BEE9FF') + path(rnd(box(572, 260, 628, 380), 10), '#4B1D3F') + path(rnd(box(230, 228, 970, 272), 21), '#4B1D3F')
    o += path(line((470, 700), (450, 810), w=13) | line((700, 710), (720, 810), w=13) | line((330, 815), (850, 815), (905, 775), w=18), '#4B1D3F')
    return o
@comp('H', 'ハンググライダー', '三角の布1枚で飛ぶ')
def _():
    n = (800, 220); o = bg('#3A0CA3', '#F72585')
    o += path(poly((-60, 900), (300, 760), (640, 880), (1084, 720), (1084, 1100), (-60, 1100)), '#240560')
    s = [poly(n, (90, 380), (330, 470)), poly(n, (330, 470), (520, 560)), poly(n, (520, 560), (690, 640)), poly(n, (690, 640), (860, 800))]
    for g, c in zip(s, ('#FFD166', '#FF9F1C', '#FFD166', '#FF9F1C')): o += path(g, c)
    return o + path(line((560, 440), (520, 700), w=6) | line((640, 460), (520, 700), w=6), W) + path(line((400, 740), (560, 690), w=26), W) + path(circ(610, 668, 34), W)
@comp('H', 'ロケット', '思いきり遠くへ')
def _():
    b = (circ(-330, 60, 480) & circ(330, 60, 480)) & box(-300, -500, 300, 260)
    fl = rnd(Polygon([(-80, 270), (80, 270), (60, 430), (0, 560), (-60, 430)]), 20); T = lambda g: affinity.translate(affinity.scale(affinity.rotate(g, 38, origin=(0, 0)), 1.15, 1.15, origin=(0, 0)), 540, 490)
    fins = [Polygon([(s*110, 60), (s*245, 230), (s*245, 370), (s*85, 270)]) for s in (-1, 1)]
    o = flat('#111D4A') + ''.join(path(circ(x, y, r), '#FFF4D6') for x, y, r in ((180, 200, 12), (320, 330, 8), (860, 700, 12), (700, 860, 8), (150, 560, 9), (890, 460, 7)))
    return o + path(T(fl), '#FF9B42') + path(T(affinity.scale(fl, .5, .62, origin=(0, 280))), '#FFE45E') + path(T(rnd(unary_union(fins), 10)), '#FF4D6D') + path(T(b), '#FFF4D6') + path(T(b & box(-300, -500, 300, -130)), '#FF4D6D') + path(T(circ(0, 10, 66)), '#FF4D6D') + path(T(circ(0, 10, 44)), '#7FD8F7')

def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); cells = []; S = 300
    for i, (g, name, note, f) in enumerate(O):
        n = i+START; body = clipped(f()); rb = clipped(body, 273)
        open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{body}</svg>')
        x, y = 20+i % 5*(S+20), 20+i//5*(S+40)
        cells.append(f'<svg x="{x}" y="{y}" width="{S}" height="{S}" viewBox="0 0 1024 1024">{rb}</svg><text x="{x}" y="{y+S+18}" font-size="16">{n} {name}</text>')
    H = 20+math.ceil(len(O)/5)*(S+40)
    open(f'{out}/sheet2.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1620" height="{H}"><rect width="1620" height="{H}" fill="#fff"/>{"".join(cells)}</svg>'); print(len(O), H)
if __name__ == '__main__': main()
