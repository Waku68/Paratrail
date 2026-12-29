"""アプリのアイコン（ホーム画面）と、ロード画面の飛行機を作る。
  python scripts/icon/make.py          アイコン（色のテーマ6色ぶん）とロード画面の飛行機
  python scripts/icon/make.py splash   ロード画面の飛行機だけ（Chrome は使わない）

形は Our Odyssey の tools/icon（2026-12）の正面の飛行機「E」をそのまま使う（lib.py・flat.py・vwing.py はそこから写したもの）。
えらんだ案は「thick, wings over + outline」：ピンク→水色のグラデに紺の飛行機、飛行機に白い縁、太い白い枠、翼は枠の上を通る。
色のテーマごとに、グラデの上の色だけを変える（下の水色はどれも同じ）。
いまは、いつものアイコン（ORIGINAL）だけ仮で新しい案（nose_svg）。決まったら、ほかの5色とロード画面もそろえる。

書くもの：
  ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png          いつもの（ORIGINAL）
  ios/App/App/Assets.xcassets/AppIcon-<色>.appiconset/AppIcon.png     切りかえ用の5つ（native.js の APP_ICONS と同じ名前）
  www/assets/app-icon/<id>.png                                        設定に出す小さい見本（角丸は画面の CSS でつける）
  www/assets/plane.svg                                                ロード画面（index.html の #splash）の飛行機
  ios/App/App/Assets.xcassets/Splash.imageset/splash*.png             iOS の起動の画面（LaunchScreen.storyboard）の飛行機。上と同じ形・同じ大きさ
アイコンは四角のまま（角は iOS が丸める）。透明なところがあると App Store に上げるときに断られるので、RGB で書く。
ロード画面の飛行機は、枠で切らずに丸ごと。紺の地（storyboard と CSS の色）にピンクで、透明のところを残す。

使うもの：Python の shapely と Pillow（pip install shapely pillow）、tests/ の playwright（cd tests && npm ci。アイコンだけ）。
Windows では CHROME に Chrome の場所を入れる（tests と同じ）。
"""
import sys, os, json, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from shapely.geometry import box, Point
from shapely import affinity
from lib import path_d
from vwing import vwing3, fitc
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ASSETS = os.path.join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets')
THUMBS = os.path.join(ROOT, 'www', 'assets', 'app-icon')

NAVY, WHITE, SKY = '#16204F', '#FFFFFF', '#BFDDF5'
FRAME = 56     # 白い枠の太さ（tools/icon の medium が 34）
CORNER = 273   # iOS がアイコンの角を丸める r（1024 の 26.7%）。Apple は数を出していないので、iOS 27.2 のホーム画面で測った（Check の icon-shots。iOS 18 までは 230 くらい）。
               # 枠の内側の角は CORNER - FRAME にして、枠の太さを角でもそろえる。設定の見本の角丸（style.css の .app-icon・.icon-picks .pick）も同じ 26.7%
EDGE = 22      # 飛行機の白い縁
# www/js/theme.js の PRESETS と同じ順・同じ id。上の色は、もとのピンク #F2C4CE の色相を各テーマの hue に回したもの（theme.colors の pink）
THEMES = [('original', '#F2C4CE'), ('peach', '#F2D2C4'), ('lemon', '#F2E9C4'),
          ('mint', '#C4F2DB'), ('sky', '#C4DFF2'), ('lavender', '#D9C4F2')]
def set_name(tid): return 'AppIcon' if tid == 'original' else 'AppIcon-' + tid.capitalize()

CLIP = box(-20, -20, 1044, 1044)
SHAPE = dict(span=440, rise=130, t0=100, t1=36, f=0.5, r=100, drop=1.0, hole=0.52, gap=14, fus=92, fin=150)
def plane():   # tools/icon の g_E（一番でかい＝翼の先がはみ出す）
    return fitc(vwing3(**SHAPE), target=1180) & CLIP

def svg(top):
    e = plane(); edge = e.buffer(EDGE, quad_segs=32) & CLIP
    # 枠の外（四角の角）も白にする。iOS の角の丸め（なめらかな角）は円の角丸と少しちがうので、グラデが残ると角に色のすじが出る
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
            f'<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1024"><stop offset="0" stop-color="{top}"/>'
            f'<stop offset="1" stop-color="{SKY}"/></linearGradient></defs>'
            f'<rect width="1024" height="1024" fill="{WHITE}"/>'
            f'<rect x="{FRAME}" y="{FRAME}" width="{1024-2*FRAME}" height="{1024-2*FRAME}" rx="{CORNER-FRAME}" fill="url(#g)"/>'
            f'<path d="{path_d(edge)}" fill="{WHITE}" fill-rule="evenodd"/>'
            f'<path d="{path_d(e)}" fill="{NAVY}" fill-rule="evenodd"/></svg>')

# いつものアイコン（ORIGINAL）だけ、仮で新しい案にしている（2026-12-29、ユーザーが TestFlight で見て決める）。
# scripts/icon/ideas の 161番「赤」：赤い地に、白い機首の丸・薄い影・紺の窓。形は ideas の nose.py・ball.py と同じ。戻すときは、main() の nose_svg() を svg(top) に
def nose_svg(back='#E63946', light=WHITE, shade='#F9D9DB', win='#1D3557', k=1.08, sh=(-92, -106)):
    disc = lambda x, y, r: Point(x, y).buffer(r, quad_segs=96)
    rnd = lambda g, r: g.buffer(-r).buffer(2 * r).buffer(-r)
    put = lambda g: affinity.translate(affinity.scale(g, k, k, origin=(0, 0)), 512, 512)
    # 窓：弓なりの帯を、3本のすき間で4枚に切る
    band = rnd((disc(0, 20, 330) - affinity.scale(disc(0, 75, 330), 1.12, .8)) & box(-512, -830, 512, -110), 14)
    for x, a in ((0, 0), (-176, -8), (176, 8)):
        band = band - affinity.rotate(box(x - 9, -900, x + 9, 300), a, origin=(x, -230))
    wins = [rnd(p, 8) for p in band.geoms if p.area > 500]
    ball = put(disc(0, 0, 400)); lit = ball & put(disc(*sh, 400))
    p = lambda g, c: f'<path d="{path_d(g)}" fill="{c}" fill-rule="evenodd"/>'
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
            f'<rect width="1024" height="1024" fill="{back}"/>'
            + p(lit | (lit.buffer(3) & ball.buffer(-2)), light) + p(ball - lit, shade)   # 光の側を影の下へ少しもぐらせて、境のすじを消す
            + ''.join(p(put(w), win) for w in wins) + '</svg>')

CONTENTS = {'images': [{'filename': 'AppIcon.png', 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}],
            'info': {'author': 'xcode', 'version': 1}}

def main():
    tmp = tempfile.mkdtemp(prefix='paratrail-icon-')
    jobs = []
    for tid, top in THEMES:
        p = os.path.join(tmp, tid + '.svg'); open(p, 'w', encoding='utf-8').write(nose_svg() if tid == 'original' else svg(top))
        jobs.append([p, os.path.join(tmp, tid + '.png')])
    subprocess.run(['node', os.path.join(HERE, 'render.mjs'), json.dumps(jobs)], check=True)
    os.makedirs(THUMBS, exist_ok=True)
    for (tid, _), (_, png) in zip(THEMES, jobs):
        im = Image.open(png).convert('RGB')
        assert im.size == (1024, 1024) and im.mode == 'RGB', (tid, im.size, im.mode)
        d = os.path.join(ASSETS, set_name(tid) + '.appiconset'); os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):   # 前の絵（名前がちがうもの）を残さない
            if f.endswith('.png'): os.remove(os.path.join(d, f))
        im.save(os.path.join(d, 'AppIcon.png'), optimize=True)
        open(os.path.join(d, 'Contents.json'), 'w', newline='\n').write(json.dumps(CONTENTS, indent=2) + '\n')
        im.resize((120, 120), Image.LANCZOS).save(os.path.join(THUMBS, tid + '.png'), optimize=True)
        print(set_name(tid), tid)

# ロード画面の飛行機。大きさは pt（CSS の px）で、www/css/style.css の .splash-plane と LaunchScreen.storyboard の画像の大きさと同じ。
# 色はテーマに合わせない（iOS の起動の画面は色のテーマを読めないので、どちらもいつものピンクにして、そのままつなぐ）
SPLASH_W, SPLASH_H = 140, 60
SPLASH_PINK = '#F2C4CE'
SPLASH_K = 10   # 形は 10 倍の座標（1400×600）で持つ
def splash_plane():
    g = vwing3(**SHAPE)
    x0, y0, x1, y1 = g.bounds
    k = SPLASH_W * SPLASH_K / (x1 - x0)
    g = affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2)
    g = affinity.scale(g, k, k, origin=(0, 0))
    g = affinity.translate(g, SPLASH_W * SPLASH_K / 2, SPLASH_H * SPLASH_K / 2)
    assert g.bounds[1] >= 0 and g.bounds[3] <= SPLASH_H * SPLASH_K, g.bounds   # 高さが枠に入る
    return g.simplify(0.6)   # 0.06pt より小さいでこぼこは落とす（SVG を小さくするため）

def splash_svg(g):
    polys = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    d = []
    for p in polys:
        for ring in [p.exterior, *p.interiors]:
            d.append('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in list(ring.coords)[:-1]) + 'Z')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SPLASH_W * SPLASH_K} {SPLASH_H * SPLASH_K}" width="{SPLASH_W}" height="{SPLASH_H}">'
            f'<path fill="{SPLASH_PINK}" fill-rule="evenodd" d="{"".join(d)}"/></svg>\n')

def splash_png(g, scale):
    # 8 倍で描いて縮める（ふちをなめらかに）。大きい形から描き、穴はそのあとで抜く（穴の中の小さい形は、あとから描かれる）
    ss = 8; w, h = SPLASH_W * scale, SPLASH_H * scale; f = scale * ss / SPLASH_K
    mask = Image.new('L', (w * ss, h * ss), 0); dr = ImageDraw.Draw(mask)
    polys = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    for p in sorted(polys, key=lambda p: -p.area):
        dr.polygon([(x * f, y * f) for x, y in p.exterior.coords], fill=255)
        for ring in p.interiors: dr.polygon([(x * f, y * f) for x, y in ring.coords], fill=0)
    alpha = mask.resize((w, h), Image.LANCZOS)
    im = Image.new('RGBA', (w, h), SPLASH_PINK); im.putalpha(alpha)
    return im

SPLASH_CONTENTS = {'images': [{'idiom': 'universal', 'filename': f, 'scale': sc} for f, sc in
                              [('splash.png', '1x'), ('splash@2x.png', '2x'), ('splash@3x.png', '3x')]],
                   'info': {'author': 'xcode', 'version': 1}}

def splash():
    g = splash_plane()
    open(os.path.join(ROOT, 'www', 'assets', 'plane.svg'), 'w', encoding='utf-8', newline='\n').write(splash_svg(g))
    d = os.path.join(ASSETS, 'Splash.imageset'); os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):   # 前の絵（Capacitor のひな形の印）を残さない
        if f.endswith('.png'): os.remove(os.path.join(d, f))
    for scale, name in [(1, 'splash.png'), (2, 'splash@2x.png'), (3, 'splash@3x.png')]:
        splash_png(g, scale).save(os.path.join(d, name), optimize=True)
    open(os.path.join(d, 'Contents.json'), 'w', newline='\n').write(json.dumps(SPLASH_CONTENTS, indent=2) + '\n')
    print('splash', SPLASH_W, 'x', SPLASH_H)

if __name__ == '__main__':
    if sys.argv[1:] == ['splash']: splash()
    else: main(); splash()
