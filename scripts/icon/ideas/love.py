"""161番「赤」の形のまま、恋らしい色にした派生（162〜）。最後の組だけ、小さくハートを入れる。部品は ball.py と同じ。
  python scripts/icon/ideas/love.py <書き出すフォルダ>   → <番号>.svg と一覧の love.svg"""
import os, sys
from ball import *
from icons import bg
START = 162; O = []
def comp(g, name, note):
    def w(f): O.append((g, name, note, f)); return f
    return w
ROSE, WINE, MILK = '#F0527F', '#7A1238', '#FFF5F2'
def heart(x, y, s, rot=0):    # 幅が 2s のハート。丸2つと、下へすぼまる形。先は少し丸める
    a = unary_union([circ(-.46, 0, .54), circ(.46, 0, .54), unary_union([circ(-.46, 0, .54), circ(.46, 0, .54), circ(0, .98, .07)]).convex_hull & box(-2, .12, 2, 2)])
    a = a | Polygon([(-.5, .1), (.5, .1), (0, .6)]) | box(-.4, -.05, .4, .3)
    a = a.buffer(.03).buffer(-.03)
    return affinity.translate(affinity.rotate(affinity.scale(a, s, s, origin=(0, 0)), rot, origin=(0, 0)), x, y)
for g, nm, nt, c in (
    ('a', 'ローズ', 'バラ色の地に、ワインの窓', (ROSE, WHITE, '#FBD2DE', WINE)),
    ('a', 'ホットピンク', 'いちばん元気なピンク。窓も同じ色', ('#FF3D7F', WHITE, '#FFD0DF', '#FF3D7F')),
    ('a', 'コーラル', '赤とオレンジのあいだ。あたたかい', ('#FF6F6B', MILK, '#FFD2C9', '#A3203F')),
    ('a', '桜に赤い窓', '淡いピンクの地。窓だけ赤く', ('#FFB9CB', WHITE, '#FFE1E9', '#E5304F')),
    ('a', 'いちごミルク', '白に近い地に、ピンクの機体', ('#FFE9EC', '#FF86A3', '#F0668A', WINE)),
    ('a', 'さくらんぼ', '161番の赤のまま、影と窓をピンクとワインに', ('#DE2C48', WHITE, '#FFC2CF', WINE)),
    ('a', 'ワイン', '大人っぽい深い赤。機体は淡いピンク', ('#7A1238', '#FFE3E8', '#F3AFC0', '#C2274F')),
    ('a', 'ベリー', '紫に寄ったピンク', ('#C42A78', '#FFF0F5', '#F6BBD5', '#5B1048')),
    ('b', '赤にピンクの機体', '赤とピンクだけ', ('#DE2C48', '#FFC4D1', '#F799AF', WINE)),
    ('b', 'ピンクに赤い機体', '上の逆。機体が赤く光る', ('#FFC4D1', '#E8395A', '#C2203F', '#5A0B26')),
    ('b', 'ローズ1色', '同じピンクの濃淡だけ', (ROSE, '#FFD3DF', '#FAA9C0', '#C2274F')),
    ('b', '赤とピンクと水色', 'ふたりの色に、恋の赤を足す', ('#E8395A', '#FFC9D5', '#8EC3F0', NAVY)),
    ('b', 'ピンクに水色の影', '赤なしの、やさしいふたりの色', ('#FF9DB6', WHITE, '#BFE0F8', '#D92E5B')),
    ('b', '紺の夜にローズ', '夜の空を飛ぶ、バラ色の機体', (NAVY, '#FF8BA7', '#E25E85', NAVY))):
    comp(g, nm, nt)(lambda c=c: b(c))
for nm, nt, gr, c in (('夕焼け', 'ピンクからオレンジへ', ('#FF4F81', '#FFA45C'), (MILK, '#FFD5CC', '#A3203F')), ('恋の赤', '赤からピンクへ', ('#E02648', '#FF8FB0'), (WHITE, '#FFD3DE', WINE)),
                      ('ときめき', 'ピンクから紫へ', ('#FF6C9A', '#A964E8'), (WHITE, '#F3D3F2', '#8A1F6A')), ('前のアイコンを濃く', '前のピンクと水色のグラデを、はっきりした色に', ('#FF7FA3', '#8CC8F5'), (WHITE, '#E3E0F3', '#D92E5B'))):
    comp('c', nm, nt)(lambda gr=gr, c=c: b((ROSE, *c)).replace(flat(ROSE), bg(*gr)))
@comp('d', '窓がハート', '窓の仕切りをなくして、ハート1つに')
def _(): return b((ROSE, WHITE, '#FBD2DE', '#D92546'), ws=[heart(0, -120, 175)])
@comp('d', 'まんなかの窓がハート', '左右の窓のあいだに、ハートを1つ')
def _():
    W = windows(); h = heart(0, -226, 122); return b((ROSE, WHITE, '#FBD2DE', '#D92546'), ws=[W[0], h, W[-1]])
@comp('d', '機体に小さなハート', 'しるしのように、右下に1つだけ')
def _(): return b((ROSE, WHITE, '#FBD2DE', WINE), more=[(heart(95, 95, 80, -10), '#F0355F', '#F0355F')])
@comp('d', '窓にうつるハート', '大きくした窓に、ピンクのハートを1つ')
def _(): return b((ROSE, WHITE, '#FBD2DE', WINE), ws=tall(1.5, -345)) + path(place(1.08, 512, 512)(heart(78, -245, 46, 8)), '#FF9DB6')
@comp('d', 'ハートの前を飛ぶ', 'うしろに大きなハート')
def _():
    c = ('#FFD3DC', WHITE, '#FBD2DE', WINE)
    return b(c, k=.62, cy=462).replace(flat(c[0]), flat(c[0])+path(heart(512, 440, 455), '#E8395A'))
@comp('d', 'ハートの機体', '丸をハートに替えて、窓をのせる')
def _():
    H = heart(512, 400, 440); L = H & affinity.translate(H, -52, -60); T = place(1.0, 512, 640)
    return flat('#FFD3DC') + path(H, '#C2203F') + path(L, '#E8395A') + ''.join(path(T(w), '#5A0B26') for w in windows())

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); A = [(START+i, n, f()) for i, (_, n, _, f) in enumerate(O)]
    for n, _, body in A: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'love', 6, 250)
