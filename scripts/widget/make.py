"""ウィジェットに入れる数字の字（Anton）を作る。  python scripts/widget/make.py

元は、アプリの画面と同じもの（www/vendor/fonts の Anton）。ウィジェットは woff2 がそのままでは使えないので、
形だけ変えて ios/App/ParatrailWidget/Fonts/ に置く（手で直さない。元を変えたら、もう一度流す）。
Anton のライセンス（OFL）は www/vendor/licenses/ にあり、アプリの LICENSES の画面に出る。

使うもの：pip install fonttools brotli
"""
import os
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'ios', 'App', 'ParatrailWidget', 'Fonts')

os.makedirs(OUT, exist_ok=True)
font = TTFont(os.path.join(ROOT, 'www', 'vendor', 'fonts', 'files', 'anton-latin-400-normal.woff2'))
font.flavor = None
font.save(os.path.join(OUT, 'Anton-Regular.ttf'))
