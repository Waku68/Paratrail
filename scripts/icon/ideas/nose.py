"""23番「機首のドアップ」の派生（103〜）。丸・窓・尾翼・翼の4つの部品だけで、構図・窓・影・ふたりを変える。
  python scripts/icon/ideas/nose.py <書き出すフォルダ>   → <番号>.svg と一覧の nose.svg
部品は、丸のまんなかを (0,0)、丸の半径を 400 として置く（23番と同じ形）。"""
import os, sys, math
import numpy as np
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import affinity
from plane3d import rnd
from icons import path, clipped, cloud, bg, curve, _g, NAVY, WHITE, SKY, PINK
from others import flat, circ
from simple import sheet

C0 = circ(0, 0, 400)
ALL = box(-3000, -3000, 3000, 3000)
def el(cx, cy, rx, ry): return affinity.scale(Point(cx, cy).buffer(1, quad_segs=96), rx, ry)
BAND = rnd((circ(0, 20, 330) - affinity.scale(circ(0, 75, 330), 1.12, .8)) & box(-512, -830, 512, -110), 14)
def windows(gap=18, n=4):       # 操縦席の窓（左から順に）
    cuts = {4: [(0, 0), (-176, -8), (176, 8)], 2: [(0, 0)], 1: []}[n]
    g = BAND
    for x, a in cuts: g = g - affinity.rotate(box(x-gap/2, -900, x+gap/2, 300), a, origin=(x, -230))
    return sorted([rnd(p, 8) for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.area > 500], key=lambda p: p.centroid.x)
FIN = rnd(Polygon([(-38, -340), (38, -340), (28, -700), (-28, -700)]), 18)
WL, WR = [Polygon([(0, -30), (0, 80), (s*1200, -224), (s*1200, -233)]) for s in (-1, 1)]
def place(k=1, cx=512, cy=830, rot=0):
    return lambda g: affinity.translate(affinity.rotate(affinity.scale(g, k, k, origin=(0, 0)), rot, origin=(0, 0)), cx, cy)
def plane(T, body=NAVY, win=SKY, line=WHITE, e=26, ws=None, wings=(1, 1), fin=True, b=C0, wing=None):   # 23番と同じ描き方（白い縁つき）
    parts = [T(g) for g, on in ((FIN, fin), (WL, wings[0]), (WR, wings[1])) if on]; B = T(b); o = ''
    W = [T(w) for w in (windows() if ws is None else ws)]; u = unary_union(parts) if parts else Polygon()
    if line: o += path((u | B).buffer(e), line) + path(u, wing or body) + path(B.buffer(e*.62), line)
    else: o += path(u - B.buffer(e*.8), wing or body)
    o += path(B, body)
    return o + (''.join(path(w, c) for w, c in zip(W, win)) if isinstance(win, (list, tuple)) else ''.join(path(w, win) for w in W))
def ball(a0, a1, e0, e1, yaw, pitch, r=400, n=24):    # 丸い機首に貼った四角（横の角度・縦の角度）を、向きを変えて見る
    P = [(a0+(a1-a0)*k/n, e0) for k in range(n+1)] + [(a1+(a0-a1)*k/n, e1) for k in range(n+1)]; q = []
    for a, e in P:
        a, e, t = math.radians(a+yaw), math.radians(e), math.radians(pitch); x, y, z = math.sin(a)*math.cos(e), math.sin(e), math.cos(a)*math.cos(e)
        y, z = y*math.cos(t)+z*math.sin(t), z*math.cos(t)-y*math.sin(t); q.append((r*x, -r*y))
    return rnd(Polygon(q).buffer(0), 8)

START = 103; O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w
# ── 構図
@comp('a', 'かたむける', '旋回するところ。翼が枠を斜めに横切る')
def _(): return bg() + plane(place(.92, 470, 690, -24))
@comp('a', '角からのぞく', '左下から、ぬっと入ってくる')
def _(): return bg('#BFDDF5', '#F2C4CE') + plane(place(1.32, 250, 860, 26), e=22)
@comp('a', 'もっと寄る', '枠いっぱいの丸と窓だけ。尾翼も翼もなし')
def _(): return bg() + plane(place(1.36, 512, 760), wings=(0, 0), fin=False, e=22)
@comp('a', '横を向く', '丸に貼った窓を回して、ななめ前から見た顔に')
def _():
    T = place(1.0, 440, 640); yaw, pit = 25, 26; ws = [ball(a, b, 4, 33, yaw, pit) for a, b in ((-62, -35), (-31, -1.6), (1.6, 31), (35, 56))]
    fin = rnd(Polygon([(-300, -250), (-60, -380), (-250, -640), (-330, -640)]), 20); wg = Polygon([(-240, 60), (-330, 200), (-1100, 330), (-1100, 250)])
    o = bg('#7FB4EA', '#F6C3CF'); u = T(fin) | T(wg); far = T(Polygon([(300, -40), (300, 60), (760, -60), (760, -90)])); B = T(C0)
    return o + path((u | far | B).buffer(24), WHITE) + path(u | far, NAVY) + path(B.buffer(16), WHITE) + path(B, NAVY) + ''.join(path(T(w), SKY) for w in ws)
@comp('a', '見上げる', '下から見上げて、機首の先が手前にふくらむ')
def _():
    T = place(1, 512, 610); b = el(0, 0, 400, 430); ws = [affinity.translate(affinity.scale(w, 1, .72, origin=(0, -230)), 0, -92) for w in windows()]
    o = bg('#F6C3CF', '#7FB4EA'); w = unary_union([Polygon([(0, 40), (0, 230), (s*900, 60), (s*900, 0)]) for s in (-1, 1)])
    o += path((T(w) | T(b)).buffer(24), WHITE) + path(T(w), NAVY) + path(T(b).buffer(16), WHITE) + path(T(b), NAVY) + ''.join(path(T(x), SKY) for x in ws)
    return o + path((T(b) - T(el(0, -70, 440, 420))), '#33438C')
# ── 窓
@comp('b', '窓を1枚に', '仕切りをなくして、部品は4つだけ')
def _(): return bg() + plane(place(1.05, 512, 800), ws=windows(n=1))
@comp('b', '窓に夕焼け', '窓だけに空の色。ななめの光が横切る')
def _():
    T = place(1.12, 512, 800); o = flat('#F2C4CE') + plane(T, win='#FF8A5C', wings=(1, 1)); W = unary_union([T(w) for w in windows()])
    return o + path(W & box(0, 0, 1024, 548), '#FFC46B') + path(W & unary_union([Polygon([(x, 300), (x+w, 300), (x+w-260, 800), (x-260, 800)]) for x, w in ((520, 70), (625, 26), (880, 60))]), '#FFF1D0')
@comp('b', '窓にふたり', 'まんなかの窓に、並んで座るふたり')
def _():
    T = place(1.3, 512, 830); ws = [affinity.scale(w, 1, 1.5, origin=(0, -330)) for w in windows()]; W = [T(w) for w in ws]; o = bg() + plane(T, win='#FFF4DC', ws=ws, e=22)
    for i, x, c in ((1, 512-118, '#EE8FA6'), (2, 512+118, '#5E9FE0')):
        p = circ(x, 520, 48) | circ(x, 676, 88); o += path(p & W[i], c)
    return o
@comp('b', '窓に2本の雲', '窓に、2本の飛行機雲がうつる')
def _():
    T = place(1.3, 512, 830); ws = [affinity.scale(w, 1, 1.4, origin=(0, -330)) for w in windows()]; W = unary_union([T(w) for w in ws]); o = flat('#BFDDF5') + plane(T, win='#5E9FE0', ws=ws, e=22)
    for dy, c in ((0, '#F7B9C6'), (62, WHITE)):
        t = curve([(60+900*k/60, 752+dy-330*math.sin(math.pi*(k/60)*.56)) for k in range(61)], 20, 9); o += path(t & W, c)
    return o
@comp('b', '夜の窓あかり', '夜空に、窓だけがともる')
def _():
    T = place(1.05, 512, 800); o = flat('#0E1538'); 
    for x, y, r in ((150, 170, 9), (300, 330, 6), (830, 130, 10), (700, 280, 6), (910, 390, 7), (110, 430, 6), (390, 120, 5)): o += path(circ(x, y, r), '#FFF1C9')
    return o + plane(T, body='#24306B', win='#FFD774', line=None, e=26) + path(T(circ(0, -712, 17)), '#FF6B6B')
# ── 影と色（58番の描き方で）
def lit(T, li, da, win, e=20, sh=(-150, -130), k=1.0):      # 白い縁なし。光の側と影の側の2色
    B = T(C0); g = B.buffer(e); L = B & T(affinity.scale(affinity.translate(C0, *sh), k, k)); D = B - L; W = [T(w) for w in windows()]; hf = T(box(-3000, -3000, 0, 3000))
    o = path((T(FIN) & hf) - g, li) + path((T(FIN) - hf) - g, da) + path(T(WL) - g, li) + path(T(WR) - g, da) + path(B, da) + path(L, li)
    return o + ''.join(path(w, win) for w in W)
@comp('c', '光と影', '58番と同じ3色。丸に三日月の影')
def _(): return flat('#FF7A4D') + lit(place(1.05, 512, 760), '#FFF4E6', '#7A1F2B', '#FF7A4D')
@comp('c', '夜にふたりの色', '紺の地に、ピンクの機体と水色の影')
def _(): return flat(NAVY) + lit(place(1.05, 512, 760), '#F7B9C6', '#7FB4EA', NAVY)
@comp('c', 'すき間だけ', '白い縁も影もなし。1色とすき間で')
def _(): return flat('#2F6BFF') + plane(place(1.1, 512, 780), body=WHITE, win='#2F6BFF', line=None, e=30)
@comp('c', 'かたむけて影', '光と影に、旋回のかたむきを足す')
def _(): return flat('#FFD23F') + lit(place(.98, 470, 660, -22), '#FFFFFF', '#1D3557', '#E63946', sh=(-130, -150))
@comp('c', 'プロペラ機の機首', '58番の飛行機を正面から')
def _():
    T = place(1.0, 512, 640, -14); li, da, back = '#FFF4E6', '#7A1F2B', '#FF7A4D'; r = 290; b = circ(0, 0, r); G = b.buffer(20); hf = box(-3000, -3000, 0, 3000)
    can = rnd(Polygon([(-190, -150), (190, -150), (120, -430), (-120, -430)]), 40) - G; w = [Polygon([(0, 60), (0, 170), (s*1100, -60), (s*1100, -100)]) - G for s in (-1, 1)]
    bl = unary_union([affinity.rotate(rnd(Polygon([(-26, 0), (26, 0), (44, -330), (18, -450), (-18, -450), (-34, -330)]), 14), a, origin=(0, 0)) for a in (40, 160, 280)]); cut = bl.buffer(18) | circ(0, 0, 118)
    L = b & circ(-105, -95, r); o = flat(back) + path(T(can & hf)-T(cut), li) + path(T(can - hf)-T(cut), da) + path(T(w[0]-cut), li) + path(T(w[1]-cut), da)
    return o + path(T(L-cut), li) + path(T(b-L-cut), da) + path(T(bl-circ(0, 0, 118)), NAVY) + path(T(circ(0, 0, 98)), NAVY) + path(T(circ(0, 0, 98) - circ(-34, -30, 98)), '#0B1230')
# ── 場面・ふたり
@comp('d', '雲から出る', '雲の上に、機首だけが出たところ')
def _(): return bg('#7FB4EA', '#F6C3CF') + plane(place(1.0, 512, 700), e=24) + cloud(180, 900, 1.5, '#FFE3E8') + cloud(820, 910, 1.5, '#FFE3E8') + cloud(480, 985, 1.9, WHITE) + path(box(-20, 985, 1044, 1044), WHITE)
@comp('d', '朝日を背に', '大きな日の丸の前に、まっすぐ')
def _(): return bg('#FF9A6B', '#FFD9A0') + path(circ(512, 470, 400), '#FFF0C4') + plane(place(.74, 512, 760), line=None, win='#FFD9A0', e=26)
@comp('d', '2機ならんで', 'ピンクと水色が、肩を並べる')
def _(): return flat(NAVY) + plane(place(.82, 800, 600), body='#7FB4EA', win=NAVY, line=NAVY, wings=(0, 1), e=30) + plane(place(.82, 285, 800), body='#F7B9C6', win=NAVY, line=NAVY, wings=(1, 0), e=30)
@comp('d', '重なる2つの丸', '2機の機首が重なった所に、窓がひとつ')
def _():
    a, b = circ(372, 610, 330), circ(652, 610, 330); W = [affinity.translate(affinity.scale(w, .5, .5, origin=(0, 0)), 512, 640) for w in windows()]
    fins = [affinity.translate(affinity.scale(FIN, .72, .72, origin=(0, 0)), x, 610) for x in (372, 652)]
    return flat('#FFF6EA') + path(fins[0]-a.buffer(18), '#F29DB0') + path(fins[1]-b.buffer(18), '#7FB4EA') + path(a-b, '#F29DB0') + path(b-a, '#7FB4EA') + path(a & b, NAVY) + ''.join(path(w, '#FFF6EA') for w in W)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); A = [(START+i, n, f()) for i, (_, n, _, f) in enumerate(O)]
    for n, _, body in A: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'nose', 5, 300)
