"""紹介ページ（docs/site/<言語>/index.html）の画像とフォントを作る。
  python scripts/site/assets.py images <RAW の置き場所> <地図の置き場所>
  python scripts/site/assets.py fonts <@fontsource/m-plus-1p の files>
使い方は scripts/site/README.md。使うもの：pip install pillow fonttools brotli
"""
import glob, os, re, shutil, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
SITE, WWW = os.path.join(ROOT, 'docs/site'), os.path.join(ROOT, 'www')
IMG, FONTS = os.path.join(SITE, 'img'), os.path.join(SITE, 'fonts')
LANGS = ('ja', 'en', 'ko')
TINTS = ('peach', 'lemon', 'mint', 'sky', 'lavender')


def save(im, name, width, q=80):
    im = im.convert('RGB')
    im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(os.path.join(IMG, name + '.webp'), quality=q, method=6)


def images(raw, maps):
    os.makedirs(IMG, exist_ok=True)
    for l in LANGS:
        shot = lambda n: Image.open(os.path.join(raw, l, n + '.png'))
        # 画面は 1320×2868（440×956 の3倍）。切りとる高さは、中身の切れめに合わせる
        save(shot('home2'), f'timeline-{l}', 720)
        save(shot('like').crop((0, 0, 1320, 2380)), f'likes-{l}', 720)
        save(shot('anniv').crop((0, 0, 1320, 2040)), f'days-{l}', 720)
        save(shot('mood').crop((0, 0, 1320, 2130)), f'mood-{l}', 720)
        # 地図は、文句の入った画像（store-shots の 3）の中の画面のところ。Apple のロゴを切らない
        save(Image.open(os.path.join(maps, f'{l}-3-map.jpg')).crop((132, 696, 1188, 2868)), f'places-{l}', 720)
    # HOME は字が英語だけなので、どの言語も同じ
    for t in ('home', *(f'home-{t}' for t in TINTS)):
        save(Image.open(os.path.join(raw, 'en', t + '.png')), t if t != 'home' else 'home-original', 560, 76)
    for n in ('tulip-blue', 'tulip-pink'):
        shutil.copy(os.path.join(WWW, f'assets/{n}.webp'), IMG)
    shutil.copy(os.path.join(WWW, 'assets/plane.svg'), IMG)
    for t in ('original', *TINTS):
        shutil.copy(os.path.join(WWW, f'assets/app-icon/{t}.png'), os.path.join(IMG, f'icon-{t}.png'))


def fonts(files):
    """日本語のページで使っている字だけの M PLUS 1p（文を変えたら作りなおす。ない字は端末のフォントで出る）"""
    from fontTools import subset
    os.makedirs(FONTS, exist_ok=True)
    text = re.sub(r'<script.*?</script>', '', open(os.path.join(SITE, 'ja/index.html'), encoding='utf-8').read(), flags=re.S)
    keep = {ord(c) for c in text} | set(range(0x20, 0x7f)) | set(range(0x3041, 0x30ff)) | {ord(c) for c in '年月日周あと今。、・'}
    for w in (500, 800):
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt']
        f = subset.load_font(os.path.join(files, f'm-plus-1p-japanese-{w}-normal.woff2'), o)
        s = subset.Subsetter(o); s.populate(unicodes=keep); s.subset(f)
        subset.save_font(f, os.path.join(FONTS, f'm-plus-1p-{w}.woff2'), o)
    shutil.copy(os.path.join(WWW, 'vendor/fonts/files/anton-latin-400-normal.woff2'), os.path.join(FONTS, 'anton.woff2'))
    for n in ('anton', 'm-plus-1p'):
        shutil.copy(os.path.join(WWW, f'vendor/licenses/@fontsource__{n}.txt'), os.path.join(FONTS, f'{n}-LICENSE.txt'))


{'images': images, 'fonts': fonts}[sys.argv[1]](*sys.argv[2:])
for f in sorted(glob.glob(os.path.join(IMG, '*')) + glob.glob(os.path.join(FONTS, '*'))):
    print(os.path.getsize(f), os.path.relpath(f, SITE))
