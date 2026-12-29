"""58番「光と影」の形を、もっと少ない直線の図形に描き直した案（73〜）と、その色ちがい。
  python scripts/icon/ideas/simple.py <書き出すフォルダ>   → <番号>.svg と一覧の sheet5.svg
点は 58番の3Dの投影（motion.py の Fly('low', 318, 40, -46, w=850)）から読んで、少ない数にまとめた。"""
import os, sys, math
from shapely.geometry import Polygon
from shapely.ops import unary_union
from icons import path, clipped
from others import flat
from stencil import soft, big
from motion import Fly, P
# 部品（1024 の枠。機首が右、手前の翼が下）
UP = [(250, 470), (575, 366), (776, 326), (862, 336), (890, 372)]   # 胴体の光の側（下の辺が光と影の境）
LO = [(250, 470), (890, 372), (884, 410), (842, 446), (640, 500), (268, 504)]   # 胴体の影の側
FAR = [(566, 420), (622, 104), (728, 90), (732, 400)]         # 奥の翼
NEAR = [(724, 430), (536, 934), (402, 914), (534, 450)]       # 手前の翼
CAST = [(724, 440), (704, 482), (492, 590), (532, 455)]       # 手前の翼に落ちる影
SN = [(384, 470), (300, 634), (222, 622), (280, 470)]         # 手前の水平尾翼
SF = [(290, 480), (312, 334), (386, 324), (394, 450)]         # 奥の水平尾翼
FIN = [(250, 470), (268, 504), (300, 500), (420, 440), (226, 366), (166, 384)]   # 垂直尾翼
TAIL = [(286, 480), (312, 334), (386, 324), (394, 470), (304, 634), (226, 622)]  # 水平尾翼を1枚に
U = lambda *a: unary_union([Polygon(p).buffer(0) for p in a])
def two(light, dark, r=13):       # 外の角だけ丸め、光と影の境はまっすぐ
    o = soft(light | dark, r); d = o & dark; return o-d, d
BASE = ('#FF7A4D', '#FFF4E6', '#7A1F2B'); PICK = 0      # 形をくらべるときの色／色をくらべるときの形
FORMS = []
def form(name, note):
    def w(f): FORMS.append((name, note, f)); return f
    return w
@form('部品を減らす', '操縦席・スピナー・すき間をなくして、光と影の2色だけに')
def a(): return two(U(UP, FAR, NEAR, SN, SF), U(LO, CAST, FIN)-U([(250, 470), (890, 372), (800, 300), (440, 380), (330, 458)]))
@form('影は1本の帯', '翼に落ちる影もやめて、胴体の下半分だけを影に')
def b(): return two(U(UP, FAR, NEAR, TAIL), U(LO))
@form('胴体まるごと影', '明るい翼に、暗い胴体が1本。尾翼も胴体につなげる')
def c(): return two(U(FAR, NEAR, TAIL)-U(UP, LO, FIN), U(UP, LO, FIN))
@form('半分ずつ', '紙を折ったように、手前の半分がぜんぶ影')
def d(): return two(U(UP, FAR, SF), U(LO, NEAR, SN)-U(UP))
@form('影は三角ひとつ', '機体は1つの形。翼に落ちる影だけで立体に見せる')
def e(): return two(U(UP, LO, FAR, NEAR, TAIL), U([(724, 440), (704, 482), (464, 690), (532, 455)])-U(UP, LO))
@form('すき間で切る', '影を消して、すき間だけ残す。1色')
def f():
    b_ = U(UP, LO); g = b_.buffer(20, join_style=2, mitre_limit=3); return unary_union([soft(big(x, 500), 13) for x in (b_, U(FAR)-g, U(NEAR)-g, U(TAIL)-g)]), Polygon()

def art(fm, back, li, da):
    l, d = fm()
    if not d.is_empty: l = l | (l.buffer(3) & (l | d).buffer(-2))      # 境に地の色のすじが出ないように、影の下へ少しもぐらせる
    return flat(back) + path(l, li) + ('' if d.is_empty else path(d, da))
# 色（id, 名前, 地, 光, 影）。前の6つはアプリの色のテーマ（make.py の THEMES）に合わせた
COLORS = [('p', 'ピンク', '#F2C4CE', '#FFFFFF', '#16204F'), ('p', 'ピーチ', '#F9BE9C', '#FFFFFF', '#6B2A3A'), ('p', 'レモン', '#FBDD6E', '#FFFFFF', '#3A3560'),
          ('p', 'ミント', '#94DDBF', '#FFFFFF', '#12504F'), ('p', '空', '#A9D3F5', '#FFFFFF', '#16204F'), ('p', 'ラベンダー', '#CBB2F0', '#FFFFFF', '#38246E'),
          ('v', '夜にふたりの色', '#16204F', '#F7B9C6', '#7FB4EA'), ('v', '夜明け', '#38265F', '#FFD0A6', '#EC5F78'), ('v', '真昼の青', '#2F6BFF', '#FFFFFF', '#0B1F66'),
          ('v', '生成りと赤', '#F5EDDD', '#EE5A3A', '#6E1423'), ('v', '森と金', '#17493F', '#F6ECD2', '#F0A23B'), ('v', '白とピンク', '#FFFFFF', '#F29DB0', '#16204F')]
_58 = []
def art58(back, li, da):      # 58番の形のまま、色だけ替える
    if not _58: _58.append(Fly('low', 318, 40, -46, w=850, light=(.35, .75, .75)).tones())
    L, D = _58[0]; return flat(back) + P(L, li) + P(D, da)
def sheet(items, out, name, cols=4, S=380):
    cells = []
    for i, (n, t, body) in enumerate(items):
        x, y = 20+i % cols*(S+20), 20+i//cols*(S+40)
        cells.append(f'<svg x="{x}" y="{y}" width="{S}" height="{S}" viewBox="0 0 1024 1024">{clipped(body, 273)}</svg><text x="{x}" y="{y+S+18}" font-size="16">{n} {t}</text>')
    H = 20+math.ceil(len(items)/cols)*(S+40); W = 20+cols*(S+20)
    open(f'{out}/{name}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#fff"/>{"".join(cells)}</svg>'); print(W, H)
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    A = [(73+i, n, art(f, *BASE)) for i, (n, _, f) in enumerate(FORMS)]; B = [(79+i, c[1], art(FORMS[PICK][2], *c[2:])) for i, c in enumerate(COLORS)]
    K = [(91+i, c[1], art58(*c[2:])) for i, c in enumerate(COLORS)]
    for n, _, body in A+B+K: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'forms', 3); sheet(B, out, 'colors', 4); sheet(K, out, 'colors58', 4)
    cols = [('', '', *BASE)]+COLORS; g = []       # 形×色の表（1つ 96px で見る大きさ。2倍で書き出す）
    for j, a in enumerate([art58]+[lambda *c, f=f: art(f, *c) for _, _, f in FORMS]):
        for i, c in enumerate(cols): g.append(f'<svg x="{i*104}" y="{j*108}" width="88" height="88" viewBox="0 0 1024 1024">{clipped(a(*c[2:]), 273)}</svg>')
    open(f'{out}/matrix.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(cols)*104-16} {(len(FORMS)+1)*108-20}" width="{2*(len(cols)*104-16)}" height="{2*((len(FORMS)+1)*108-20)}"><rect width="100%" height="100%" fill="#DCE6F2"/>{"".join(g)}</svg>'); print(len(cols)*104-16, (len(FORMS)+1)*108-20)
