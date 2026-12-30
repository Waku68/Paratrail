"""129番「丸ごと見せる」を、大きく・影を薄く・尾翼と翼なしにした派生（142〜）。部品は nose.py・upright.py と同じ。
  python scripts/icon/ideas/ball.py <書き出すフォルダ>   → <番号>.svg と一覧の ball.svg"""
import os, sys
from upright import *
Yl, RED, INK, PALE = '#FFD23F', '#E63946', '#1D3557', '#D3DDEA'
START = 142; O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w
def b(c=(Yl, WHITE, PALE, RED), k=1.08, cx=512, cy=512, sh=(-92, -106), **kw):
    return draw(c, k=k, cx=cx, cy=cy, light=circ(*sh, 400), fin=None, wings=(), **kw)
def two(back, li, mid, da, wi, k=1.08, a=(-60, -70), d=(-150, -172)):    # 影を2段に
    T = place(k, 512, 512); B = T(C0); o = flat(back) + path(B, da) + path(B & T(circ(*a, 400)), mid) + path(B & T(circ(*d, 400)), li)
    return o + ''.join(path(T(w), wi) for w in windows())
@comp('a', '薄い影', '129番を大きくして、尾翼と翼をとり、影を薄い青に。これが基準')
def _(): return b()
@comp('a', '薄くて細い影', '影をもっとひかえめに')
def _(): return b(sh=(-46, -54))
@comp('a', '細くて濃い影', '色は129番の紺のまま、細くする')
def _(): return b((Yl, WHITE, INK, RED), sh=(-40, -47))
@comp('a', 'あたたかい影', '地の黄色が映ったような、生成りの影')
def _(): return b((Yl, WHITE, '#F6E3B4', RED))
@comp('a', '影を2段に', '薄い影を2つ重ねて、丸みを出す')
def _(): return two(Yl, WHITE, '#E6ECF4', '#C9D5E4', RED)
@comp('b', 'もっとアップ', '下と左右が枠からはみ出す')
def _(): return b(k=1.4, cy=640)
@comp('b', '下からのぞく', '丸の上のほうだけ。窓が枠のまんなかに来る')
def _(): return b(k=1.5, cy=880, sh=(-70, -80))
@comp('b', '窓を大きく', '小さくしても、窓がはっきり見える')
def _(): return b(ws=tall(1.5, -345))
@comp('b', '窓を1枚に', '図形は、丸・影・窓の3つだけ')
def _(): return b(ws=[affinity.scale(w, 1, 1.15, origin=(0, -330)) for w in windows(n=1)])
@comp('b', '窓に光', '窓を大きくして、ななめの光を2本')
def _():
    T = place(1.08, 512, 512); ws = tall(1.5, -345); W = unary_union([T(w) for w in ws])
    return b(ws=ws) + path(W & unary_union([Polygon([(x, 60), (x+w, 60), (x+w-330, 660), (x-330, 660)]) for x, w in ((520, 62), (612, 24), (830, 46))]), '#FF8A8F')
def cockpit(gap=18):     # 下の辺がまっすぐ（まんなかが少し下がる）窓。「への字の口」に見えにくい
    g = rnd(circ(0, 30, 330) & Polygon([(-600, -700), (600, -700), (600, -190), (285, -165), (0, -112), (-285, -165), (-600, -190)]), 14)
    for x, y, a in ((0, 0, 0), (-150, -140, 14), (150, -140, -14)): g = g - affinity.rotate(box(x-gap/2, -900, x+gap/2, 500), a, origin=(x, y))
    g = affinity.scale(g, 1.14, 1.14, origin=(0, -210))
    return sorted([rnd(p, 8) for p in g.geoms if p.area > 500], key=lambda p: p.centroid.x)
@comp('b', '操縦席らしい窓', '窓の下の辺をまっすぐに。口に見えにくい')
def _(): return b(ws=cockpit())
@comp('b', '操縦席らしい窓でアップ', '寄って、下と左右を枠からはみ出させる')
def _(): return b(k=1.4, cy=640, ws=cockpit())
for nm, nt, c in (('窓を紺に', '赤をやめて、黄・白・紺だけ', (Yl, WHITE, PALE, INK)), ('ピンク', '今のアイコンのピンクに、紺の窓', ('#F2C4CE', WHITE, '#F6DCE3', NAVY)),
                  ('空', '水色の地に、赤い窓', ('#9CCBF3', WHITE, '#D6E7F7', RED)), ('ミント', '緑の地に、オレンジの窓', ('#7FD4B2', WHITE, '#D2EDE2', '#FF7A4D')),
                  ('ラベンダー', '紫の地に、紫の窓', ('#BFA3EC', WHITE, '#E4DAF6', '#4A2E8C')), ('58番の色', '候補1と同じオレンジ。窓は赤茶', ('#FF7A4D', '#FFF4E6', '#FFD9BF', '#7A1F2B')),
                  ('ふたりの色', 'ピンクの機体に、水色の細い影', (NAVY, '#F7B9C6', '#8EC3F0', NAVY)),
                  ('赤', '赤い地に、白い機体と紺の窓', (RED, WHITE, '#F9D9DB', INK))):
    comp('c', nm, nt)(lambda c=c, nm=nm: b(c, sh=(-62, -72) if nm == 'ふたりの色' else (-92, -106)))

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); A = [(START+i, n, f()) for i, (_, n, _, f) in enumerate(O)]
    for n, _, body in A: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'ball', 5, 300)
