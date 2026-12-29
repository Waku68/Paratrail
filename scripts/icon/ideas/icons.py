"""アイコンの練り直し（2026-12-29）の案。今の正面の飛行機が鳥の顔に見えると言われたので、画角と構図を変えて25案作った。まだ決まっていない。
  python scripts/icon/ideas/icons.py <書き出すフォルダ>   → <番号>.svg（1024）と、一覧の sheet.svg
使うもの：shapely と numpy。飛行機の3Dの形とカメラは plane3d.py。決まったら make.py に移して、このフォルダは消す。"""
import os, sys, math, json
from plane3d import *
import plane3d as P
P.R = 0.78   # アイコン用に胴体を太くする
NAVY, WHITE, SKY, PINK = '#16204F', '#FFFFFF', '#BFDDF5', '#F2C4CE'
ROSE = '#EE8FA6'
F = box(0, 0, 1024, 1024); BIG = box(-60, -60, 1084, 1084)
def d(g):
    ps = [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']
    return ''.join('M'+'L'.join(f'{x:.1f} {y:.1f}' for x, y in list(q.coords)[:-1])+'Z' for p in ps if p.area > 6 for q in [p.exterior, *p.interiors])
def path(g, fill, op=1):
    g = (g & BIG).simplify(0.25)
    return f'<path d="{d(g)}" fill="{fill}" fill-rule="evenodd"' + (f' opacity="{op}"' if op != 1 else '') + '/>'
_g = [0]
def bg(top=PINK, bot=SKY, mid=None):
    _g[0] += 1; i = f'g{_g[0]}'
    m = f'<stop offset=".5" stop-color="{mid}"/>' if mid else ''
    return (f'<defs><linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>{m}<stop offset="1" stop-color="{bot}"/></linearGradient></defs>'
            f'<rect width="1024" height="1024" fill="url(#{i})"/>')
DUSK = ('#7FB4EA', '#F6C3CF'); NIGHT = ('#16204F', '#33438C')

TOP = ['engL', 'engR', 'wingL', 'wingR', 'stabL', 'stabR', 'fus']   # 真上から見たときの重なり
class Shot:
    """撮った飛行機を 1024 の枠に置く"""
    def __init__(s, cam, w=800, cx=512, cy=512, rot=0, chunk=1.6, eng=0.5, r=5, order=None, skip=(), fit=None):
        s.cam = cam; s.parts = shoot(cam, chunk, eng, r, order, skip)
        u = unary_union([affinity.rotate(g, rot, origin=(0, 0)) for n, g in s.parts if not fit or n in fit]); x0, y0, x1, y1 = u.bounds
        k = w/max(x1-x0, y1-y0); a, b = (x0+x1)/2, (y0+y1)/2
        s.T = lambda g: affinity.translate(affinity.scale(affinity.translate(affinity.rotate(g, rot, origin=(0, 0)), -a, -b), k, k, origin=(0, 0)), cx, cy)
        s.parts = [(n, s.T(g)) for n, g in s.parts]; s.all = unary_union([g for _, g in s.parts])
    def trail(s, *a, **k): return s.T(trail(s.cam, *a, **k))
    def patch(s, *a):
        g = patch(s.cam, *a); return g and s.T(g)
    def draw(s, fg=NAVY, line=WHITE, edge=22, gap=11, hole=SKY, cock=SKY, windows=None, extra=None):
        o = path(s.all.buffer(edge), line) if edge else ''
        acc = Polygon(); holes = []
        for n, g in s.parts:
            if n[:4] == 'hole': holes.append(g); acc = acc - g.buffer(0); continue
            h2 = [h - g.buffer(gap) for h in holes]; holes = h2
            acc = (acc - g.buffer(gap)) | g
        o += path(rnd(acc, 1.5), fg)
        for h in holes: o += path(h, hole)
        fus = dict(s.parts).get('fus'); over = unary_union([g for n, g in s.parts[[n for n, _ in s.parts].index('fus')+1:]]).buffer(gap) if fus is not None else Polygon()
        if cock:
            c = s.patch(3.2, 3.95, -66, 66)
            if c is not None: o += path(rnd(c & fus.buffer(-6), 5) - over, cock)
        if windows:
            for side in (1, -1):
                for x in windows[0]:
                    w = s.patch(x, x+windows[1], side*62, side*(62+windows[2]))
                    if w is not None: o += path(rnd(w, min(9, 0.45*math.sqrt(w.area)*0.8)) - over, cock)
        return o
def cloud(x, y, s, fill=WHITE, op=1, flat=True):
    c = [(0, 0, 100), (110, -55, 120), (235, -20, 100), (-105, 25, 75), (330, 25, 75)]
    g = unary_union([Point(a, b).buffer(r, quad_segs=48) for a, b, r in c]) | box(-105, 0, 330, 100)
    if flat: g = g & box(-400, -400, 600, 100)
    return path(affinity.translate(affinity.scale(rnd(g, 20), s, s, origin=(110, 0)), x-110, y), fill, op)
def curve(pts, w0, w1):    # 太さの変わる線
    hs = [Point(p).buffer(w0+(w1-w0)*k/(len(pts)-1), quad_segs=16) for k, p in enumerate(pts)]
    return unary_union([(a | b).convex_hull for a, b in zip(hs, hs[1:])])

C = []
def comp(group, name, note):
    def w(f): C.append((group, name, note, f)); return f
    return w

# ── 丸ごと
@comp('A', 'ななめ上へ', '真上から。飛行機雲2本はアプリの名前の由来')
def _():
    s = Shot(Cam(0, 90, 30), 680, 580, 444, rot=45, skip=('fin',), order=TOP)
    t = [s.trail(y, -0.7, 0.4, -16, .24, .5) for y in (1.75, -1.75)]
    return bg(*DUSK) + path(unary_union(t), WHITE) + s.draw()
@comp('A', 'こっちへ来る', '低い目線のななめ前。機首がぐっと大きい')
def _(): return bg() + Shot(Cam(330, 5, 7.5), 1180, 405, 520, rot=-10).draw(edge=24, gap=13)
@comp('A', '頭の上を通る', '地面から見上げたところ')
def _(): return bg() + Shot(Cam(18, -58, 10), 930, 512, 512, rot=32).draw(edge=24)
@comp('A', '見おろす', 'ななめ前の上から。窓まで見える')
def _(): return bg() + Shot(Cam(320, 38, 11), 880, 505, 505).draw(windows=([2.3, 1.4, .5, -.4, -1.3, -2.2], .46, 28))
@comp('A', '飛んでいく', 'ななめうしろから見送る')
def _(): return bg() + Shot(Cam(222, 12, 11), 930, 512, 500, rot=-12).draw()
@comp('A', '旋回', '機体をかたむけて曲がる')
def _(): return bg() + Shot(Cam(28, 14, 10), 960, 520, 512, rot=-28).draw(edge=24)
@comp('A', '真横で離陸', 'いちばん見なれた形')
def _(): return bg() + Shot(Cam(270, 10, 20), 960, 512, 520, rot=-22, chunk=2).draw(windows=([2.4, 1.5, .6, -.3, -1.2, -2.1], .46, 28))
@comp('A', '正面のまま直す', '今の案を手直し。操縦席の窓と尾翼を足し、エンジンの穴を小さく')
def _():
    s = Shot(Cam(0, 1, 30), 1260, 512, 500, chunk=2.2, eng=.52)
    ps = []
    for n, g in s.parts: ps.append((n, affinity.scale(g, .62, .62) if n[:4] == 'hole' else g))
    s.parts = ps
    return bg() + s.draw(edge=24, gap=16)
# ── 一部だけ
@comp('B', '機首', '操縦席と窓だけ')
def _():
    s = Shot(Cam(306, 8, 12), 1900, 20, 640, rot=-10, fit=['fus'])
    return bg() + s.draw(edge=30, gap=18, windows=([2.3, 1.5, .7, -.1], .42, 26))
@comp('B', '尾翼', '尾翼の2本線がふたりのしるし')
def _():
    s = Shot(Cam(250, 6, 16), 1750, 1010, 700, fit=['fus'], chunk=1.4, skip=('wingL', 'wingR', 'engL', 'engR'))
    fin = dict(s.parts)['fin']; x0, y0, x1, y1 = fin.bounds; h = y1-y0
    st = [box(-200, y0+h*a, 1300, y0+h*b) & fin.buffer(1) for a, b in ((.22, .36), (.46, .60))]
    return bg() + s.draw(edge=28, gap=17) + path(st[0], ROSE) + path(st[1], SKY)
@comp('B', 'はみ出して上昇', 'うしろ半分だけ。続きを想像させる')
def _():
    s = Shot(Cam(0, 90, 30), 1130, 800, 224, rot=45, skip=('fin',), order=TOP)
    t = [s.trail(y, -0.7, 0.4, -16, .24, .42) for y in (1.75, -1.75)]
    return bg(*DUSK) + path(unary_union(t), WHITE) + s.draw(edge=28, gap=15)
WIN = affinity.scale(box(232, 122, 792, 902).buffer(-262).buffer(262, quad_segs=48), 1, 1)
def cabin(inside, rim='#FFFFFF', wall=NAVY):
    _g[0] += 1; i = f'c{_g[0]}'
    return (f'<rect width="1024" height="1024" fill="{wall}"/>' + path(WIN.buffer(58, quad_segs=48), rim) +
            f'<defs><clipPath id="{i}"><path d="{d(WIN)}"/></clipPath></defs><g clip-path="url(#{i})">{inside}</g>')
@comp('B', '窓から見た翼', '席から見えるあの景色')
def _():
    w = Polygon([(150, 1000), (150, 690), (590, 500), (664, 372), (698, 378), (690, 530), (664, 578), (330, 1000)])
    return cabin(bg(*DUSK) + cloud(690, 800, 1.1) + f'<rect y="796" width="1024" height="230" fill="{WHITE}"/>' + path(rnd(w, 8).buffer(18), WHITE) + path(rnd(w, 8), NAVY) + path(LineString([(215, 900), (618, 572)]).buffer(6), SKY), wall=PINK)
@comp('B', '窓の向こうの飛行機', '丸い窓が目印になる')
def _():
    s = Shot(Cam(320, 14, 12), 500, 512, 470, rot=-14, chunk=2, eng=.55)
    return cabin(bg(*DUSK) + cloud(400, 830, 1.15) + f'<rect y="826" width="1024" height="200" fill="{WHITE}"/>' + s.draw(edge=0, gap=9, hole=WHITE, cock=WHITE))
@comp('B', 'ならんだ窓', '機体の横だけ。となりどうしの席')
def _():
    def win(x): return box(x-135, 330, x+135, 720).buffer(-130).buffer(130, quad_segs=48)
    o = bg() + f'<rect y="170" width="1024" height="854" fill="{WHITE}"/><rect y="196" width="1024" height="828" fill="{NAVY}"/><rect y="830" width="1024" height="44" fill="{ROSE}"/><rect y="900" width="1024" height="44" fill="{SKY}"/>'
    for x, c in ((190, PINK), (580, SKY), (970, WHITE)): o += path(win(x).buffer(30), WHITE) + path(win(x), c)
    for x in (-200,): o += path(win(x).buffer(30), WHITE)
    return o

# ── 動き
@comp('C', '2機ならんで', '2本の軌跡をそのまま絵にする')
def _():
    o = bg(*NIGHT)
    for cx, cy, c, e in ((365, 320, PINK, '#7C6B8E'), (730, 610, SKY, '#6A80B4')):
        s = Shot(Cam(0, 90, 30), 430, cx, cy, rot=35, chunk=2.4, eng=.6, skip=('fin',), order=TOP)
        o += path(s.trail(0, 0, -3, -60, .36, .95), e) + s.draw(fg=c, edge=0, gap=11, cock=NAVY)
    return o
@comp('C', '雲を引いて遠くへ', '飛行機雲が手前から奥へ。遠近で勢いを出す')
def _():
    s = Shot(Cam(192, 36, 15), 640, 560, 330, rot=-12, chunk=2)
    t = [s.trail(y, -0.78, 0.1, -11, .3, .42, n=60) for y in (1.75, -1.75)]
    return bg(*DUSK) + path(unary_union(t), WHITE) + s.draw()
@comp('C', 'くるっと一周', '一筆書きの宙返り')
def _():
    q = lambda t: (335 + 50*t - 165*math.sin(t), 560 - 205*math.cos(t))
    T = 3.95; pts = [(-60, 765), (20, 765)] + [q(-math.pi + (T+math.pi)*k/200) for k in range(201)]
    (a, b), (e, f) = q(T-.05), q(T)
    s = Shot(Cam(270, 10, 20), 440, e+90, f-62, rot=math.degrees(math.atan2(f-b, e-a)), chunk=2.4, eng=.55)
    return bg(*DUSK) + path(curve(pts, 14, 34), WHITE) + s.draw(edge=20, gap=9)
@comp('C', '雲をぬける', '雲の中から飛び出した瞬間')
def _():
    s = Shot(Cam(318, 6, 10), 960, 520, 430, rot=-24)
    return (bg(*DUSK) + cloud(800, 850, 1.2, '#FBE4E9') + f'<rect y="840" width="1024" height="190" fill="#FBE4E9"/>' + s.draw(edge=24)
            + cloud(230, 890, 1.75) + f'<rect y="885" width="1024" height="140" fill="{WHITE}"/>')
@comp('C', '滑走路から離陸', 'うしろから。まっすぐのびる道')
def _():
    s = Shot(Cam(180, 14, 10), 960, 512, 390, chunk=2, eng=.55)
    o = bg(*DUSK) + f'<rect y="560" width="1024" height="464" fill="{SKY}"/>' + path(Polygon([(452, 560), (572, 560), (1000, 1030), (24, 1030)]), NAVY)
    for a, b in ((.16, .27), (.38, .56), (.70, 1.0)):
        o += path(Polygon([(512-5-26*a, 560+464*a), (512+5+26*a, 560+464*a), (512+5+26*b, 560+464*b), (512-5-26*b, 560+464*b)]), WHITE)
    return o + s.draw(edge=24)
@comp('C', '夕日の前', '大きな丸の前を横切る')
def _():
    s = Shot(Cam(305, 8, 11), 960, 512, 510, rot=-18)
    return bg('#16204F', '#4A4F96') + path(Point(512, 530).buffer(345, quad_segs=96), '#F6B7C3') + s.draw(edge=20)
@comp('C', '雲に落ちる影', '真上から。白い機体と影')
def _():
    s = Shot(Cam(0, 90, 30), 800, 560, 430, rot=28, skip=('fin',), order=TOP)
    return bg() + path(affinity.translate(affinity.scale(s.all, .86, .86), -130, 190), '#A3B4DC') + s.draw(edge=0, gap=14, fg=WHITE, hole=SKY, cock=NAVY)

# ── もっと抽象化
def bar(*p, w=60): return LineString(p).buffer(w, quad_segs=48)
@comp('D', '線だけの飛行機', '先の丸い棒5本でできた飛行機')
def _():
    g = unary_union([(Point(512, 215).buffer(66, quad_segs=48) | Point(512, 560).buffer(64, quad_segs=48)).convex_hull, (Point(512, 560).buffer(64, quad_segs=48) | Point(512, 850).buffer(26, quad_segs=48)).convex_hull, bar((512, 430), (190, 620), w=50), bar((512, 430), (834, 620), w=50), bar((512, 745), (372, 835), w=40), bar((512, 745), (652, 835), w=40)])
    return bg() + path(affinity.rotate(g, 45, origin=(512, 512)), NAVY)
@comp('D', '機首のドアップ', '丸と窓だけ。下からぬっと出てくる')
def _():
    b = Point(512, 830).buffer(400, quad_segs=96)
    band = (Point(512, 850).buffer(330, quad_segs=96) - affinity.scale(Point(512, 905).buffer(330, quad_segs=96), 1.12, .8)) & box(0, 0, 1024, 720)
    w = rnd(band, 14) - box(503, 0, 521, 1024) - affinity.rotate(box(327, 0, 345, 1024), -8) - affinity.rotate(box(679, 0, 697, 1024), 8)
    fin = rnd(Polygon([(474, 460), (550, 460), (540, 130), (484, 130)]), 18)
    wing = [Polygon([(512, 800), (512, 910), (s, 760), (s, 700)]) for s in (-80, 1104)]
    return bg() + path((fin | unary_union(wing) | b).buffer(26), WHITE) + path(fin | unary_union(wing), NAVY) + path(b.buffer(16), WHITE) + path(b, NAVY) + path(rnd(w, 8), SKY)
@comp('D', '尾翼だけ', '図形1つと線2本')
def _():
    fin = rnd(Polygon([(300, 1100), (130, 190), (400, 190), (960, 1100)]), 34)
    a = box(0, 400, 1024, 510) & fin; b = box(0, 590, 1024, 700) & fin
    return bg() + path(fin, NAVY) + path(a, ROSE) + path(b, SKY)
@comp('D', '2本の雲と機影', '飛行機雲の先を機体の形に抜く')
def _():
    s = Shot(Cam(0, 90, 30), 600, 600, 424, rot=45, chunk=2.4, eng=.6, skip=('fin',), order=TOP, r=10)
    t = [s.trail(y, -0.7, 0.4, -20, .5, .5) for y in (1.75, -1.75)]
    return f'<rect width="1024" height="1024" fill="{NAVY}"/>' + path(t[0] - s.all.buffer(26), PINK) + path(t[1] - s.all.buffer(26), SKY) + path(rnd(s.all, 8), WHITE)
def clipped(b, r=0):
    _g[0] += 1; i = f'k{_g[0]}'
    return f'<defs><clipPath id="{i}"><rect width="1024" height="1024" rx="{r}"/></clipPath></defs><g clip-path="url(#{i})">{b}</g>'
def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); cells = []; n = len(C); cols = 5; S = 300
    for i, (g, name, note, f) in enumerate(C):
        body = clipped(f()); rb = clipped(body, 273); open(f'{out}/{i+1:02}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{body}</svg>')
        x, y = 20+i % cols*(S+20), 20+i//cols*(S+40)
        cells.append(f'<svg x="{x}" y="{y}" width="{S}" height="{S}" viewBox="0 0 1024 1024" >{rb}</svg><text x="{x}" y="{y+S+18}" font-size="16">{i+1} {name}</text>')
    H = 20+math.ceil(n/cols)*(S+40)
    open(f'{out}/sheet.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1620" height="{H}"><rect width="1620" height="{H}" fill="#fff"/>{"".join(cells)}</svg>'); print(n, H)
if __name__ == '__main__': main()
