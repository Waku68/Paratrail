"""アプリのアイコン（ホーム画面）を作る。色のテーマ6色ぶん。
  python scripts/icon/make.py

形は Our Odyssey の tools/icon（2026-12）の正面の飛行機「E」をそのまま使う（lib.py・flat.py・vwing.py はそこから写したもの）。
えらんだ案は「thick, wings over + outline」：ピンク→水色のグラデに紺の飛行機、飛行機に白い縁、太い白い枠、翼は枠の上を通る。
色のテーマごとに、グラデの上の色だけを変える（下の水色はどれも同じ）。

書くもの：
  ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png          いつもの（ORIGINAL）
  ios/App/App/Assets.xcassets/AppIcon-<色>.appiconset/AppIcon.png     切りかえ用の5つ（native.js の APP_ICONS と同じ名前）
  www/assets/app-icon/<id>.png                                        設定に出す小さい見本（角丸は画面の CSS でつける）
アイコンは四角のまま（角は iOS が丸める）。透明なところがあると App Store に上げるときに断られるので、RGB で書く。

使うもの：Python の shapely と Pillow（pip install shapely pillow）、tests/ の playwright（cd tests && npm ci）。
Windows では CHROME に Chrome の場所を入れる（tests と同じ）。
"""
import sys, os, json, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from shapely.geometry import box
from lib import path_d
from vwing import vwing3, fitc
from PIL import Image

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ASSETS = os.path.join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets')
THUMBS = os.path.join(ROOT, 'www', 'assets', 'app-icon')

NAVY, WHITE, SKY = '#16204F', '#FFFFFF', '#BFDDF5'
FRAME = 56     # 白い枠の太さ（tools/icon の medium が 34）
EDGE = 22      # 飛行機の白い縁
# www/js/theme.js の PRESETS と同じ順・同じ id。上の色は、もとのピンク #F2C4CE の色相を各テーマの hue に回したもの（theme.colors の pink）
THEMES = [('original', '#F2C4CE'), ('peach', '#F2D2C4'), ('lemon', '#F2E9C4'),
          ('mint', '#C4F2DB'), ('sky', '#C4DFF2'), ('lavender', '#D9C4F2')]
def set_name(tid): return 'AppIcon' if tid == 'original' else 'AppIcon-' + tid.capitalize()

CLIP = box(-20, -20, 1044, 1044)
def plane():   # tools/icon の g_E（一番でかい＝翼の先がはみ出す）
    sh = dict(span=440, rise=130, t0=100, t1=36, f=0.5, r=100, drop=1.0, hole=0.52, gap=14, fus=92, fin=150)
    return fitc(vwing3(**sh), target=1180) & CLIP

def svg(top):
    e = plane(); edge = e.buffer(EDGE, quad_segs=32) & CLIP
    # 枠の外（四角の角）も白にする。iOS の角の丸め（なめらかな角）は円の角丸と少しちがうので、グラデが残ると角に色のすじが出る
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
            f'<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1024"><stop offset="0" stop-color="{top}"/>'
            f'<stop offset="1" stop-color="{SKY}"/></linearGradient></defs>'
            f'<rect width="1024" height="1024" fill="{WHITE}"/>'
            f'<rect x="{FRAME}" y="{FRAME}" width="{1024-2*FRAME}" height="{1024-2*FRAME}" rx="{230-FRAME}" fill="url(#g)"/>'
            f'<path d="{path_d(edge)}" fill="{WHITE}" fill-rule="evenodd"/>'
            f'<path d="{path_d(e)}" fill="{NAVY}" fill-rule="evenodd"/></svg>')

CONTENTS = {'images': [{'filename': 'AppIcon.png', 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}],
            'info': {'author': 'xcode', 'version': 1}}

def main():
    tmp = tempfile.mkdtemp(prefix='paratrail-icon-')
    jobs = []
    for tid, top in THEMES:
        p = os.path.join(tmp, tid + '.svg'); open(p, 'w', encoding='utf-8').write(svg(top))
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

if __name__ == '__main__': main()
