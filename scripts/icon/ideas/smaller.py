"""161番の機首を少し小さくして、背景の色を変えた案（186〜）。形は make.py の nose_svg（今のアイコンと同じ）。
  python scripts/icon/ideas/smaller.py <書き出すフォルダ>   → <番号>.svg と一覧の smaller.svg"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.dirname(HERE), HERE]
from make import nose_svg
from simple import sheet, clipped
START = 186; O = []; INK = '#1D3557'; K = .96
def mix(c, t=.8, w='#FFFFFF'):   # 影：背景の色を白にまぜた薄い色
    f = lambda s: [int(s[i:i+2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(a*(1-t)+b*t):02X}' for a, b in zip(f(c), f(w)))
def ball(back, k=K, win=INK, to=None, **kw):
    s = nose_svg(back=back, k=k, win=win, shade=kw.pop('shade', mix(back)), **kw)
    body = s[s.index('>')+1:s.rindex('</svg>')]
    if to:   # 上から下へのグラデ
        i = 'bg' + back[1:] + to[1:]
        body = (f'<defs><linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{back}"/><stop offset="1" stop-color="{to}"/></linearGradient></defs>'
                + body.replace(f'fill="{back}"', f'fill="url(#{i})"', 1))
    return body
def add(g, name, note, *a, **kw): O.append((g, name, note, lambda: ball(*a, **kw)))
ROSE, WINE, LOVE = '#F0527F', '#7A1238', '#D92E5B'
add('a', '少し小さく', '162番のローズで、丸を1割ほど小さく。下の色ちがいは、どれもこの大きさ', ROSE, win=WINE)
add('a', 'もう少し小さく', '2割ほど小さく', ROSE, k=.86, win=WINE)
add('a', 'かなり小さく', '3割ほど小さく。まわりが広くあく', ROSE, k=.76, win=WINE)
for g, n, t, c, w in (('b', 'ピーチ', 'やわらかい桃の色', '#FFAE94', '#B3304A'), ('b', 'くすみピンク', '落ち着いた、大人っぽいピンク', '#D9899B', '#6B2038'), ('b', 'マゼンタ', '紫に近い、強いピンク', '#E0319B', '#6B0F4C'),
                      ('b', 'オーキッド', 'ピンクと紫のあいだ', '#D07BDB', '#6A1F7A'), ('b', 'れんが', '赤茶に寄せた赤', '#C4523F', '#5E1A14'), ('b', 'プラム', '暗い赤紫', '#5A1E4E', '#C22F6B'),
                      ('c', 'オレンジ', '夕日のオレンジ', '#FF8A3D', '#8A2B12'), ('c', '黄色にローズの窓', '明るい黄色。窓で恋の色を残す', '#FFD23F', LOVE), ('c', '黄緑', '若葉の色', '#A8D25A', '#2B5A2E'),
                      ('c', 'ミントにローズの窓', '明るい青緑', '#6FD3B5', LOVE), ('c', 'ティール', '濃い青緑', '#12868C', '#0A4A52'), ('c', '空にローズの窓', '昼の空', '#7CC4F5', LOVE),
                      ('c', '青', 'くっきりした青', '#2F7BF0', '#16204F'), ('c', '紺にローズの窓', '夜の空。ロード画面と同じ紺', '#16204F', LOVE), ('c', '紫', '濃い紫', '#6C4BD1', '#2C1A6B'),
                      ('c', 'ラベンダーにローズの窓', '薄い紫', '#BFA3EC', LOVE), ('c', 'ベージュ', '紙のような色', '#E3CBA8', '#8A3B32')):
    add(g, n, t, c, win=w, **({'shade': mix(c, .84)} if c in ('#16204F', '#5A1E4E') else {}))
for n, t, a, z, w in (('朝焼け', 'ピンクから、淡い黄色へ', '#FF7FA3', '#FFD98A', LOVE), ('夕暮れ', '紫から、コーラルへ', '#5B4BC4', '#FF7F7A', '#4A1F6B'),
                      ('空と桜', '水色から、ピンクへ', '#7CC4F5', '#FFB0C6', LOVE), ('夜明け前', '紺から、ローズへ', '#16204F', '#F0527F', '#3B1440')):
    add('d', n, t, a, to=z, shade=mix(z, .72), win=w)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); A = [(START+i, n, f()) for i, (_, n, _, f) in enumerate(O)]
    for n, _, body in A: open(f'{out}/{n}.svg', 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{clipped(body)}</svg>')
    sheet(A, out, 'smaller', 6, 250); print(len(A))
