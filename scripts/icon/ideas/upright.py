"""116番「かたむけて影」をまっすぐにした派生（122〜）。影の形・機体の形・色を変える。部品は nose.py と同じ。
  python scripts/icon/ideas/upright.py <書き出すフォルダ>   → <番号>.svg と一覧の upright.svg"""
import os, sys
from nose import *
Y = ('#FFD23F', '#FFFFFF', '#1D3557', '#E63946')     # 地・光・影・窓（116番の色）
CRES = circ(-130, -150, 400)                          # 光の当たる丸。ずらした残りが三日月の影
LEFT = box(-3000, -3000, 0, 3000)
def draw(c=Y, k=1.05, cx=512, cy=760, light=CRES, side=LEFT, ws=None, fin=FIN, wings=(WL, WR), e=20, win2=None, more=None):
    """light：丸の光の側、side：尾翼と翼の光の側。win2：影の中の窓の色。more：丸の上に足す (形, 光の色, 影の色)"""
    back, li, da, wi = c; T = place(k, cx, cy); B = T(C0); g = B.buffer(e); L = B & T(light); D = B - L; o = flat(back)
    for p in ([fin] if fin is not None else []) + list(wings): o += path(T(p & side)-g, li) + path(T(p-side)-g, da)
    o += path(L | (L.buffer(3) & B.buffer(-2)), li) + path(D, da)      # 影の下へ少しもぐらせて、境のすじを消す
    for p, a, b in more or []: o += path(T(p) & L, a) + path(T(p) & D, b)
    for w in windows() if ws is None else ws: o += path(T(w), wi) + (path(T(w) & D, win2) if win2 else '')
    return o
START = 122; O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w
tall = lambda s, y=-330: [affinity.scale(w, 1, s, origin=(0, y)) for w in windows()]
@comp('a', 'まっすぐ', '116番をそのまま起こした形。これが基準')
def _(): return draw()
@comp('a', '影を細く', '三日月を細くして、白い機体を大きく見せる')
def _(): return draw(light=circ(-62, -72, 400))
@comp('a', '半分ずつ', 'まんなかで、光と影にすぱっと分ける')
def _(): return draw(light=LEFT)
@comp('a', 'ななめに切る', '影の境をまっすぐな線に')
def _(): return draw(light=Polygon([(-3000, -3000), (420, -3000), (420, -400), (-90, 400), (-90, 3000), (-3000, 3000)]))
@comp('a', '真上から光', 'おなかの側が影。左右がそろう')
def _(): return draw(light=el(0, -170, 470, 400), side=ALL, cy=690, k=1.0)
@comp('a', '半分で入れかえ', '左は白に紺の窓、右は紺に白い窓。赤はなし')
def _(): return draw((Y[0], WHITE, Y[2], Y[2]), light=LEFT, win2=WHITE)
@comp('b', 'もっと寄る', '尾翼も翼もなし。丸・影・窓だけ')
def _(): return draw(k=1.36, cy=780, fin=None, wings=())
@comp('b', '丸ごと見せる', '機首の丸をぜんぶ入れて、翼を左右に')
def _(): return draw(k=.76, cy=590, fin=affinity.scale(FIN, 1.15, .95, origin=(0, -340)), wings=[affinity.scale(w, 1, 1.25, origin=(0, 0)) for w in (WL, WR)])
@comp('b', '窓を1枚に', '仕切りをなくす')
def _(): return draw(ws=windows(n=1))
@comp('b', '窓を大きく', '小さくしても、窓がはっきり見える')
def _(): return draw(ws=tall(1.45), k=1.12, cy=770)
@comp('b', '赤い線', '窓の下に、胴体をまわる線を1本')
def _(): return draw(cy=720, more=[(circ(0, 420, 470) - circ(0, 484, 470), '#E63946', '#E63946')])
for nm, nt, c in (('ピンク', '今のアイコンの色で', ('#F2C4CE', WHITE, NAVY, '#E8557A')), ('空', '水色の地に、オレンジの窓', ('#A9D3F5', WHITE, NAVY, '#FF7A4D')),
                  ('ミント', '緑の影に、オレンジの窓', ('#94DDBF', WHITE, '#12504F', '#FF8A5C')), ('ラベンダー', '紫の影に、黄色の窓', ('#CBB2F0', WHITE, '#38246E', '#FFC62E')),
                  ('58番の色', '候補1と同じオレンジと赤茶。窓は紺', ('#FF7A4D', '#FFF4E6', '#7A1F2B', NAVY)), ('夜にふたりの色', 'ピンクの機体に水色の影、窓は黄色', (NAVY, '#F7B9C6', '#7FB4EA', '#FFD23F')),
                  ('赤', '赤い地に、生成りの機体', ('#E63946', '#FFF4E6', '#1D3557', '#FFC62E')), ('2色だけ', '影と窓を同じ紺に。色数がいちばん少ない', ('#FFD23F', WHITE, '#1D3557', '#1D3557')), ('半分ずつふたりの色', 'ピンクと水色がまんなかで半分ずつ', (NAVY, '#F7B9C6', '#7FB4EA', NAVY))):
    kw = dict(light=circ(-105, -121, 400), win2='#FFD23F') if nm == '2色だけ' else dict(light=LEFT) if nm == '半分ずつふたりの色' else {}
    comp('c', nm, nt)(lambda c=c, kw=kw: draw(c, **kw))

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); A = [(START+i, n, f()) for i, (_, n, _, f) in enumerate(O)]
    for n, _, body in A: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'upright', 5, 300)
