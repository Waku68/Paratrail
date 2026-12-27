"""広報の動画の曲（自作）。120 BPM・34 拍・17 秒。拍の場所は beat.html とそろえる。
使い方：python scripts/promo/music.py <書き出す wav>　（numpy だけ使う。音の素材は読まない）"""
import sys, wave
import numpy as np

SR, BEAT, LEN = 48000, .5, 17.0
N = int(SR * LEN)
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
buses = {k: np.zeros((N, 2)) for k in ('drum', 'music', 'lead', 'fx')}


def put(bus, beat, sig, gain=1., pan=0.):
    if sig.ndim == 1:
        sig = np.stack([sig * np.sqrt((1 - pan) / 2), sig * np.sqrt((1 + pan) / 2)], 1) * 1.414
    i = int(beat * BEAT * SR); n = min(len(sig), N - i)
    if n > 0: buses[bus][i:i + n] += sig[:n] * gain


def tt(sec): return np.arange(int(sec * SR)) / SR


def band(x, lo, hi):   # 周波数で切り出す（FFT）
    f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)


def fade(x, a=.002, r=.01):
    na, nr = int(a * SR), int(r * SR); x = x.copy(); s = (slice(None),) + (None,) * (x.ndim - 1)
    x[:na] *= np.linspace(0, 1, na)[s]; x[-nr:] *= np.linspace(1, 0, nr)[s]; return x


def kick():
    t = tt(.38); ph = 2 * np.pi * np.cumsum(47 + 130 * np.exp(-t * 34) + 500 * np.exp(-t * 240)) / SR
    return fade(np.tanh(1.7 * np.sin(ph) * np.exp(-t * 7.5)), .0008, .05)


def clap():
    t = tt(.32); e = sum(np.where(t >= d, np.exp(-np.maximum(t - d, 0) * 110), 0) for d in (0, .011, .022)) * .6 + np.where(t >= .03, np.exp(-(t - .03) * 17), 0)
    return fade(np.stack([band(rng.standard_normal(len(t)), 900, 7500) * e for _ in 'lr'], 1) * .9)


def hat(d): t = tt(d * 4); return fade(band(rng.standard_normal(len(t)), 7500, 16000) * np.exp(-t / d))


def saw(notes, sec, cut, a=.004, rel=.05, voices=5, spread=.11):
    """重ねたのこぎり波。cut(t) は明るさ（Hz）の時間変化"""
    t = tt(sec); out = np.zeros((len(t), 2)); c = cut(t)
    for m in notes:
        for v in range(voices):
            d = (v / (voices - 1) * 2 - 1) if voices > 1 else 0; f0 = hz(m + d * spread); p0 = rng.random() * 6.283; pan = d * .8
            s = np.zeros(len(t))
            for h in range(1, min(28, int(11000 / f0)) + 1): s += np.sin(h * (2 * np.pi * f0 * t + p0)) / h / (1 + (h * f0 / c) ** 4)
            out[:, 0] += s * np.sqrt((1 - pan) / 2); out[:, 1] += s * np.sqrt((1 + pan) / 2)
    return fade(out / np.sqrt(len(notes) * voices), a, rel)


def pluck(m, sec=.42, bright=1.):
    t = tt(sec); f = hz(m); s = sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (6 + 5 * h)) * g for h, g in ((1, 1), (2, .5 * bright), (3, .28 * bright), (4, .16 * bright), (6, .07 * bright)))
    return fade(s + .25 * np.sin(2 * np.pi * f * 2.003 * t) * np.exp(-t * 9))


def bass(m, sec):
    t = tt(sec); f = hz(m); return fade(np.tanh(1.5 * (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .16 * np.sin(6 * np.pi * f * t))) * np.exp(-t * 1.6), .004, .03)


def riser(beats):
    t = tt(beats * BEAT); x = t / t[-1]; n = rng.standard_normal((len(t), 2)); lo, hi = band(n, 300, 2500), band(n, 2500, 12000)
    sw = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (x * 2)) / SR)[:, None] * .22
    return fade((lo * (1 - x[:, None]) * .5 + hi * x[:, None] + sw) * (x[:, None] ** 2), .01, .004)


def crash(): t = tt(2.2); return fade(np.stack([band(rng.standard_normal(len(t)), 3500, 15000) * np.exp(-t * 2.4) for _ in 'lr'], 1))
def boom(): t = tt(1.4); return fade(np.sin(2 * np.pi * np.cumsum(38 + 40 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.8), .001, .1)
def shutter(): t = tt(.12); n = band(rng.standard_normal(len(t)), 2000, 9000); return fade(n * (np.exp(-t * 130) + np.where(t > .055, np.exp(-(t - .055) * 120), 0)), .0005)


# 和音：IV → V → iii → vi（F・G・Em・Am）→ ii-V → I
F, G, EM, AM, DM, C = [53, 60, 64, 69], [55, 59, 62, 67], [52, 59, 62, 67], [57, 60, 64, 67], [50, 57, 60, 65], [48, 55, 64, 67, 72]
low = {id(F): 29, id(G): 31, id(EM): 28, id(AM): 33, id(DM): 26, id(C): 24}

# 0〜4 拍：ことばが1つずつ出る。音は少なく、くぐもらせる
for b in range(4):
    put('drum', b, kick(), .95); put('music', b, saw(AM if b < 2 else F, .2, lambda t: 500 + 1100 * np.exp(-t * 14)), .5)
    put('music', b, bass(33 if b < 2 else 29, .22), .5)
    if b % 2: put('drum', b, clap(), .33)
put('fx', 3, riser(1), .1)
# 4〜8 拍：数字が増える。だんだん明るく、最後は半分の刻み
steps = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.25, 7.5, 7.75]
for i, b in enumerate(steps):
    d = (steps + [8])[i + 1] - b
    put('music', b, saw([m + (12 if i > 5 else 0) for m in G], d * BEAT * .8, lambda t, i=i: 700 + 420 * i + 900 * np.exp(-t * 12)), .36)
    put('lead', b, pluck(67 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i], .3), .3); put('drum', b, clap(), .1 + .028 * i)
    if b < 7 and b % 1 == 0: put('drum', b, kick(), .8)
put('fx', 4, riser(4), .34)
# 8〜24 拍：いちばんの盛り上がり（4小節）
MEL = [[(0, 69), (.5, 72), (1, 76), (1.75, 74), (2.5, 72), (3, 74), (3.5, 69)], [(0, 71), (.5, 74), (1, 79), (1.75, 76), (2.5, 74), (3, 76), (3.5, 71)],
       [(0, 67), (.5, 71), (1, 76), (1.75, 74), (2.5, 71), (3, 74), (3.5, 67)], [(0, 69), (.5, 72), (1, 76), (1.5, 79), (2, 81), (2.75, 79), (3, 76), (3.5, 74)]]
for bar, ch in enumerate((F, G, EM, AM)):
    o = 8 + bar * 4
    for at, d in ((0, .7), (.75, .7), (1.5, .95), (2.5, .45), (3, .45), (3.5, .45)):
        put('music', o + at, saw([m + 12 if m < 60 else m for m in ch], d * BEAT, lambda t: 2300 + 3600 * np.exp(-t * 9)), .52)
    for at in (0, .75, 1.5, 2, 2.75, 3.5): put('music', o + at, bass(low[id(ch)] + (12 if at in (.75, 2.75) else 0), .24), .62)
    for at, m in MEL[bar]: put('lead', o + at, pluck(m, .5, 1.3), .5, .15 if at % 1 else -.15); put('lead', o + at, pluck(m + 12, .3), .13, -.4)
    for q in range(4):
        put('drum', o + q, kick(), 1.); put('drum', o + q + .5, hat(.055), .2, .1)
        if q % 2: put('drum', o + q, clap(), .5)
        for s in (0, .25, .75): put('drum', o + q + s, hat(.014), .1 if s else .06, -.25)
for b in (8, 16): put('fx', b, crash(), .22); put('fx', b, boom(), .55)
for b in (16, 18, 20, 22): put('fx', b, shutter(), .22)
put('drum', 23.5, clap(), .3); put('drum', 23.75, clap(), .4)
# 24〜28 拍：ふっと静かに。ことばに1発ずつ
for b, ch in ((24, DM), (25, DM), (26, G), (27, G)):
    put('music', b, saw([m + 12 if m < 57 else m for m in ch], .3, lambda t: 1200 + 2600 * np.exp(-t * 10), rel=.12), .5); put('music', b, bass(low[id(ch)], .3), .55)
    put('drum', b, kick(), .85)
    if b % 2: put('drum', b, clap(), .42)
put('fx', 26, riser(2), .3)
# 28 拍〜：着地。和音をのばして終わる
put('drum', 28, kick(), 1.); put('fx', 28, crash(), .3); put('fx', 28, boom(), .7)
put('music', 28, saw(C, 2.9, lambda t: 500 + 5200 * np.exp(-t * 1.5), rel=1.9), .8); put('music', 28, bass(36, 1.5), .5)
for i, m in enumerate((72, 76, 79, 84, 88, 91)): put('lead', 28 + i * .5, pluck(m, .9), .42 - i * .04, (-1) ** i * .3)

# キックのたびに和音を少し下げる（サイドチェイン）
t, duck = np.arange(N) / SR, np.ones(N)
for b in [*range(4), 4, 5, 6, *range(8, 28)]:
    x = t - b * BEAT; duck *= np.where((x >= 0) & (x < .5), 1 - .62 * np.exp(-np.maximum(x, 0) * 11), 1)
buses['music'] *= duck[:, None]; buses['lead'] *= (.55 + .45 * duck)[:, None]
# 残響：だんだん消える雑音をたたみこむ
def reverb(x, sec, damp):
    n = int(sec * SR); ir = band(rng.standard_normal((n, 2)), 250, damp) * np.exp(-np.arange(n) / SR * 5.5 / sec)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); L = N + n
    return np.fft.irfft(np.fft.rfft(x, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]
lead = buses['lead'].copy(); d = int(.75 * BEAT * SR)
for k in (1, 2, 3): lead[d * k:] += buses['lead'][:-d * k][:, ::(-1) ** k] * .33 ** k   # 付点8分のこだま
def shelf(x, f0, db, high):   # 低いほう・高いほうを持ち上げる／下げる（スマホの小さなスピーカーでこもらないように）
    f = np.fft.rfftfreq(len(x), 1 / SR); k = 1 / (1 + (np.maximum(f, 1) / f0) ** (-2 if high else 2)); g = 10 ** (db * k / 20)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * g[:, None], len(x), axis=0)
buses['drum'] = shelf(shelf(buses['drum'], 130, -5, False), 3000, 7, True); buses['music'] = shelf(shelf(buses['music'], 120, -6, False), 2200, 6, True)
mix = buses['drum'] * .95 + band(buses['music'], 30, 15000) * .85 + shelf(lead, 2500, 5, True) * .8 + buses['fx'] * .8
mix += reverb(buses['music'] * .5 + lead * .8 + buses['fx'] * .5, 1.5, 7000) * .2 + reverb(buses['drum'], .5, 6000) * .05
vol = np.interp(t / BEAT, [0, 3.9, 4, 7.6, 7.98, 8, 24, 24.02, 27.9, 28, 34], [.62, .66, .5, .82, .82, 1, 1, .78, .86, 1, 1]); mix *= vol[:, None]   # はじめは小さく、8拍めで開ける
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * .95); mix *= .89 / np.abs(mix).max()
mix[-int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR))[:, None]
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
