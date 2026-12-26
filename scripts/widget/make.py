"""ウィジェットに入れる絵と字を作る。  python scripts/widget/make.py

元は、アプリの画面と同じもの（www/assets のコルクと画鋲、www/vendor/fonts の Anton）。ウィジェットは webp も woff2 も
そのままでは使えないので、形だけ変えて ios/App/ParatrailWidget/ に置く（手で直さない。元を変えたら、もう一度流す）。
Anton のライセンス（OFL）は www/vendor/licenses/ にあり、アプリの LICENSES の画面に出る。

使うもの：pip install pillow fonttools brotli
"""
import json, os
from PIL import Image
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'ios', 'App', 'ParatrailWidget')
SETS = os.path.join(OUT, 'Assets.xcassets')
INFO = {'info': {'author': 'xcode', 'version': 1}}

def write(path, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f: f.write(json.dumps(value, indent=2) + '\n')

def image(name, src, ext, size, **save):
    im = Image.open(os.path.join(ROOT, 'www', 'assets', src))
    im = im.convert('RGB' if ext == 'jpg' else 'RGBA')
    im.thumbnail(size, Image.LANCZOS)
    folder = os.path.join(SETS, f'{name}.imageset')
    write(os.path.join(folder, 'Contents.json'), {'images': [{'filename': f'{name}.{ext}', 'idiom': 'universal'}], **INFO})
    im.save(os.path.join(folder, f'{name}.{ext}'), **save)

write(os.path.join(SETS, 'Contents.json'), INFO)
image('cork', 'cork.webp', 'jpg', (768, 768), quality=80)
image('pin', 'pin-navy.webp', 'png', (86, 102))
os.makedirs(os.path.join(OUT, 'Fonts'), exist_ok=True)
font = TTFont(os.path.join(ROOT, 'www', 'vendor', 'fonts', 'files', 'anton-latin-400-normal.woff2'))
font.flavor = None
font.save(os.path.join(OUT, 'Fonts', 'Anton-Regular.ttf'))
