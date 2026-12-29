"""解説ふうの縦動画の音（ナレーション以外はすべてその場で作る。素材は読まない）。
使い方：python sound.py <captain|howmany|traffic|wife|puffer|lock> <声の wav があるフォルダ> <書き出す wav>。字幕の時間も <書き出す wav>.json に出す"""
import sys, wave, json
import numpy as np
SR = 48000; rng = np.random.default_rng(3); kind, VO, OUT = sys.argv[1:4]; hz = lambda m: 440 * 2 ** ((m - 69) / 12)
PLAN = json.load(open(f'{VO}/plan.json')) if kind in ('traffic', 'wife', 'puffer', 'lock') else None; LEN = PLAN['len'] if PLAN else {'captain': 25.0, 'howmany': 16.0}[kind]; N = int(SR * LEN); mixb = np.zeros((N, 2)); duck = np.ones(N); words = []; voice = np.zeros((N, 2))
tt = lambda s: np.arange(int(s * SR)) / SR
def band(x, lo, hi, p=6): f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (lo / np.maximum(f, 1)) ** p) / (1 + (f / hi) ** p); return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def fade(x, a=.004, r=.03): x = x.copy(); n, m = min(len(x), int(a * SR)), min(len(x), int(r * SR)); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def put(t, x, g=1., pan=0., bus=None):
    bus = mixb if bus is None else bus
    i = int(t * SR); x = x[max(0, -i):]; i = max(0, i); n = min(len(x), N - i)
    if n > 0: bus[i:i + n, 0] += x[:n] * g * np.sqrt((1 - pan) / 2) * 1.414; bus[i:i + n, 1] += x[:n] * g * np.sqrt((1 + pan) / 2) * 1.414
def verb(x, s=1.2, w=.25, damp=4500): n = int(s * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 6.9 / s); ir = band(ir, 200, damp); ir /= np.sqrt((ir ** 2).sum()); L = len(x) + n; F = np.fft; y = F.irfft(F.rfft(x, L) * F.rfft(ir, L), L); y[:len(x)] += x / max(w, 1e-6); return y * w
def load(k):
    with wave.open(f'{VO}/{k}.wav') as w: a = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768; r = w.getframerate()
    n = int(len(a) * SR / r); return np.interp(np.arange(n) * r / SR, np.arange(len(a)), a)
def parts(x, k):   # 声のある区間を k 個に分ける（長い無音から順に切る）
    e = np.convolve(np.abs(x), np.ones(960) / 960, 'same') > .012; i = np.flatnonzero(e); a, b = i[0], i[-1]; gaps = []; s = None
    for j in range(a, b, 48):
        if not e[j] and s is None: s = j
        elif e[j] and s is not None: gaps.append((j - s, s, j)); s = None
    g = sorted(sorted(gaps)[::-1][:k - 1], key=lambda q: q[1]); ed = [a] + [v for q in g for v in q[1:]] + [b]; return [(ed[2 * j] / SR, ed[2 * j + 1] / SR) for j in range(len(ed) // 2)]
def vo(k, t, text, who='n', fx=None, g=1.):
    """text は「/」で文の切れめ、「|」で字幕の切れめ、*語* は色つき"""
    x = load(k); x = x / np.abs(x).max() * .8; x = fx(x) if fx else np.tanh(band(x, 85, 14000) * 1.5) * .72; put(t, x, g, bus=voice); sents = text.split('/'); P = parts(load(k), len(sents))
    i, j = int((t + P[0][0]) * SR), int((t + P[-1][1]) * SR); duck[i:j] = .42
    for s, (a, b) in zip(sents, P):
        ch = [c.strip() for c in s.split('|')]; ln = np.array([len(c.replace('*', '')) + 2 for c in ch], float); ed = np.concatenate([[0], np.cumsum(ln)]) / ln.sum()
        for c, u, v in zip(ch, ed, ed[1:]): words.append({'t0': round(t + a + (b - a) * u, 3), 't1': round(t + a + (b - a) * v, 3), 'text': c, 'who': who})
def radio(x): t = band(x, 380, 3300, 8); t = np.tanh(t * 3.4) * .55; h = band(rng.standard_normal(len(x)), 800, 4500) * .012; return verb(t + h, .5, .16, 3000)
def whoosh(s, lo=300, hi=5000, peak=.6): t = tt(s); n = rng.standard_normal(len(t)); e = np.where(t < s * peak, (t / (s * peak)) ** 2.4, np.exp(-(t - s * peak) * 9 / s)); return fade((band(n, lo, hi * .35) * (1 - t / s) + band(n, lo * 2, hi) * t / s) * e)
def ding(m, d=1.4): t = tt(d); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (2.6 + h)) * g for h, g in ((1, 1), (2, .28), (3, .12))), .003, .2)
def boom(s=1.6, f=42): t = tt(s); return fade(np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-t * 14)) / SR)) * np.exp(-t * 3), .001, .2)
def drone(s, notes, cut=420): t = tt(s); x = sum(np.sin(2 * np.pi * hz(m) * h * t + rng.random() * 6 + .6 * np.sin(2 * np.pi * (.1 + .03 * m % .2) * t)) / h ** 1.3 / (1 + (hz(m) * h / cut) ** 3) for m in notes for h in range(1, 9)); return fade(x / len(notes), .08, .12)
def pluck(m, d=.7): t = tt(d); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (4 + 4 * h)) / h ** 1.2 for h in range(1, 6)), .002, .05)
def pad(s, notes): t = tt(s); return fade(sum(np.sin(2 * np.pi * hz(m) * (1 + d) * h * t + rng.random() * 6) / h ** 1.8 for m in notes for d in (-.003, 0, .003) for h in (1, 2, 3)) / len(notes) / 3, .25, .4)
def tick(f=2600): t = tt(.05); return fade(np.sin(2 * np.pi * f * t) * np.exp(-t * 130) + band(rng.standard_normal(len(t)), 2000, 9000) * np.exp(-t * 200) * .5, .0005, .01)
def thump(): t = tt(.25); return fade(np.sin(2 * np.pi * (52 * t + 3 * (1 - np.exp(-t * 30)))) * np.exp(-t * 16), .002, .05)
bed = lambda t, x, g: put(t, x * duck[int(t * SR):int(t * SR) + len(x)][:len(x)] if int(t * SR) + len(x) <= N else x, g)

if kind == 'captain':
    vo('d1', -.0, 'What if a plane|*never landed?*'); vo('d2', 1.62, 'An airliner|runs *out of fuel*|in less than a day.'); vo('d3', 4.42, 'The record is|*sixty-four days.*/Two guys|in a tiny Cessna,/refueling|*from a truck.*')
    vo('d4', 9.35, 'But this one…', 'card'); vo('c1', 11.25, 'This is your captain speaking./We’ve been flying|for *912 days.*', 'c', radio, 1.15); vo('c2', 16.65, 'We hit some turbulence|on *day 340.*/It was about|*the dishwasher.*', 'c', radio, 1.15); vo('c3', 21.45, 'We will not|be landing.', 'big', radio, 1.2)
    bed(0, drone(9.4, (33, 40, 45), 300), .20); t = tt(9.4); n = band(rng.standard_normal(len(t)), 60, 420) * (1 + .15 * np.sin(2 * np.pi * .7 * t)); n[int(3.05 * SR):int(4.5 * SR)] *= np.linspace(1, .12, int(1.45 * SR)); bed(0, fade(n, .05, .02), .34)
    put(0, boom(), .5); put(1.35, whoosh(.5), .5); q = tt(1.3); put(3.0, fade(np.sin(2 * np.pi * np.cumsum(420 * np.exp(-q * 1.5) + 40) / SR) * np.exp(-q * 1.2), .02, .3), .13)
    for i in range(3): put(3.05 + i * .32, fade(np.sign(np.sin(2 * np.pi * 880 * tt(.12))) * .5, .002, .01), .07)
    p = tt(4.9); put(4.5, fade(np.tanh(2 * np.sin(2 * np.pi * 78 * p) + 1.2 * np.sin(2 * np.pi * 156 * p + .4)) * (.7 + .3 * np.sin(2 * np.pi * 13 * p)), .15, .02), .06); put(4.15, whoosh(.5), .5); put(9.4, boom(1.1, 38), .7)
    put(10.72, verb(np.concatenate([ding(76, .55), ding(72, 1.3)]), 1.6, .35, 7000), .34); put(10.35, whoosh(1.0, 200, 9000, .42), 1.0)
    # 明るいところ：やわらかい和音と、はじく音
    for a, ch in ((10.8, (60, 64, 67, 71)), (13.4, (57, 60, 64, 67)), (16.0, (53, 57, 60, 64)), (18.6, (55, 59, 62, 67)), (21.2, (60, 64, 67, 74))): bed(a, pad(2.9 if a < 21 else 3.7, ch), .12); bed(a, pad(2.7, (ch[0] - 12,)), .16)
    sc = (72, 76, 79, 83, 79, 76, 74, 79)
    for i in range(44):
        a = 11.05 + i * .325
        if a < 24.3 and not 16.2 < a < 18.9: bed(a, pluck(sc[i % 8] + (0 if i % 16 < 8 else -5)), .085)
    for i in range(24): put(12.5 + 2.6 * (i / 24) ** .6, tick(1500 + 60 * i), .10)
    put(15.25, ding(84, 1.2), .16); put(16.45, ding(79, 1.1), .30); r = tt(1.5); put(17.3, fade(band(rng.standard_normal(len(r)), 25, 160) * (.5 + .5 * np.abs(np.sin(2 * np.pi * 5 * r))), .1, .5), 1.1); put(23.25, verb(np.concatenate([ding(76, .5), ding(84, 1.2)]), 1.4, .3, 7000), .22)
elif PLAN:   # 日本語。時刻は voice.py の plan.json（カット C と、せりふの区切り X）から
    C = {n: a for a, b, n in PLAN['cuts']}; E = {n: b for a, b, n in PLAN['cuts']}; X = {f'{k}{i}': c for k, l in PLAN['lines'].items() for i, c in enumerate(l['c'])}; BOW = .46; words = PLAN['words']
    for k, l in PLAN['lines'].items(): x = load(k); x = band(x, 80, 15000); x = np.tanh(x / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) * .24 * 1.25) * .8; put(l['t'], x, 1.06 if k == 'i' else 1., bus=voice); a, b = int(l['c'][0] * SR), int(l['end'] * SR); duck[a:b] = .55
    nz = lambda s, lo, hi: band(rng.standard_normal(int(s * SR)), lo, hi); hitn = lambda s, lo, hi, k: fade(nz(s, lo, hi) * np.exp(-tt(s) * k), .001, .03)
    def passby(t, d, g=.5): q = tt(1.3); put(t - .55, fade(nz(1.3, 90, 1700) * np.exp(-((q - .55) / .17) ** 2), .01, .1), g, -.4 * d)
    def horn(t, f, g, p=0): q = tt(.22); put(t, fade(np.tanh(sum(np.sin(2 * np.pi * f * m * h * q) / h for m in (1, 1.26) for h in (1, 2, 3))) * .5, .01, .05), g, p)
    P1 = C['p1']; last = [n for n in C if n[0] != 'p'][-1]
    stab = lambda g, ms: verb(fade(sum(np.tanh(2 * np.sin(2 * np.pi * hz(m) * tt(1.0) + .3 * np.sin(2 * np.pi * 6 * tt(1.0)))) * np.exp(-tt(1.0) * 3) for m in ms) / len(ms), .002, .2), 1.4, .4, 6000) * g
    if kind == 'traffic': q = tt(P1); bed(0, fade(nz(P1, 60, 480) * (1 + .25 * np.sin(2 * np.pi * .23 * q)), .1, .03), .10)
    for n, a in C.items():   # カットの切りかわり
        if n not in ('s01', 's05', 's06', 's15', 's19', 'w01', 'w14', 'w15', 'f01', 'f15', 'b01', 'b16', 'p1', 'p6'): put(a - .16, whoosh(.3, 400, 6500, .55), .32, rng.uniform(-.4, .4))
    def blip(f0, f1, d=.12): q = tt(d); return fade(np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (q / d)) / SR), .008, .03)
    def bubbles(a, b, k, g=.1):
        for t in np.sort(rng.uniform(a, b, k)): f = rng.uniform(320, 900); put(t, blip(f, f * rng.uniform(1.6, 2.4), rng.uniform(.04, .09)), g * rng.uniform(.4, 1), rng.uniform(-.7, .7))
    def crowd(a, b, g=.2): q = tt(b - a); put(a, fade(nz(b - a, 420, 2600) * (.7 + .3 * np.sin(2 * np.pi * 3.1 * q) * np.sin(2 * np.pi * .9 * q + 1)), .05, .08), g); [put(t, blip(f := rng.uniform(1500, 2100), f * 1.35, .22), .035, rng.uniform(-.8, .8)) for t in np.arange(a + .3, b - .2, .8)]
    def steps(a, b, f, g=.5): [put(t, hitn(.07, 90, 1500, 45), g, .15 * (-1) ** i) for i, t in enumerate(np.arange(a, b, 1 / f / 2))]
    def splash(t, g=1.): put(t, hitn(.9, 300, 9000, 5), g); put(t, hitn(.5, 60, 500, 9), g * .9); bubbles(t + .15, t + .8, 12, .12)
    boing = lambda t, g=.3: put(t, fade(np.sin(2 * np.pi * np.cumsum(210 + 90 * np.sin(2 * np.pi * 14 * tt(.45)) * np.exp(-tt(.45) * 5)) / SR) * np.exp(-tt(.45) * 7), .002, .05), g)
    def ask(a, m):   # 彼女のひと言の前後：低い音と、ぶつかる和音
        bed(a, drone(m - a, (33, 34, 40), 260), .3); [put(a + .08 + i * .42, thump(), .55) for i in range(int((m - a) / .42))]; put(m, boom(1.1, 34), .9); put(m, stab(.4, (59, 60, 66)), .4)
    if kind == 'traffic':
        # はじめの調子：低いはじき音（夜になる前まで）
        for i in range(int(C['s09'] / .22)): m = (45, 57, 52, 57, 43, 55, 50, 55)[i % 8]; put(i * .22, pluck(m, .4), .16 if i % 2 else .22); (put(i * .22, tick(5200), .07) if i % 2 else None)
        a = C['s01']; put(a, boom(1.0, 46), .5); passby(a + .16, 1, 1.5); horn(a + .02, 311, .10, -.3); passby(a + .8, -1, .5); [put(a + t, tick(2300), .5) for t in (.32, .77)]
        a = C['s02']; put(a, verb(ding(88, .5), .6, .4, 9000), .22); put(a + .07, verb(ding(95, 1.0), .9, .4, 9000), .24); [put(a + .1 + i * .06, hitn(.07, 1800, 8000, 50), .22, rng.uniform(-.6, .6)) for i in range(18)]
        a = C['s03']; [put(a + .1 + i * .13, tick(2300 if i % 2 else 2000), .24) for i in range(11)]
        a = C['s04']; [put(a + .1 + i * .09, pluck(72 + (0, 2, 4, 5, 7, 9, 11, 12)[i], .3), .26) for i in range(8)]
        a = C['s05']; [put(a + .07 + i * .34, tick(1500), .9) for i in range(2)]; [put(a + .07 + i * .34, thump(), .3) for i in range(2)]
        a = C['s06']; put(a + .02, hitn(.5, 2500, 11000, 9), .5); put(a, tick(3100), .4); [put(a + .45 + i * .13, fade(np.sin(2 * np.pi * np.cumsum(2900 + 700 * np.sin(2 * np.pi * 17 * tt(.09))) / SR), .01, .03), .05, .5) for i in (0, 1, 3, 4)]
        a, b = C['s07'], E['s07']; n = b - a; c = tt(n); put(a, boom(.9, 40), .6); put(a, fade(nz(n, 3800, 7200) * (.55 + .45 * np.sign(np.sin(2 * np.pi * 27 * c))) * np.linspace(.5, 1, len(c)), .03, .03), .26); put(a + .2, fade(np.sin(2 * np.pi * np.cumsum(520 - 260 * tt(n - .25) / n + 14 * np.sin(2 * np.pi * 6 * tt(n - .25))) / SR), .2, .1), .06)   # せみ・とける音
        a, b = C['s08'], E['s08']; put(a, hitn(.4, 2500, 12000, 14), .8); [put(a + t, verb(ding(m, .5), .6, .4, 11000), .16) for t, m in ((0, 100), (.05, 105), (.11, 98))]; put(a, fade(nz(b - a, 300, 1600), .05, .08), .5)
        a, b = C['s09'], E['s10']; bed(a, drone(b - a, (33, 40), 240), .16); [put(t, fade(np.sin(2 * np.pi * 4300 * tt(.09)) * np.abs(np.sin(2 * np.pi * 33 * tt(.09))), .01, .02), .04, .5) for t in np.arange(a, b, .3)]; passby(a + .7, 1, .4)
        a = C['s10']; q = tt(.55); put(a + .1, fade(nz(.55, 70, 700) * (.5 + .5 * np.sin(2 * np.pi * 31 * q)) * np.sin(np.pi * q / .55), .02, .05), .7); put(a + .5, fade(np.sin(2 * np.pi * np.cumsum(500 + 900 * tt(.35)) / SR), .1, .05), .05)   # いびき・ふくらむ
        a = C['s11']; put(a + .06, hitn(.12, 200, 3000, 30), 1.2); put(a + .07, fade(np.sin(2 * np.pi * np.cumsum(260 + 900 * np.exp(-tt(.18) * 20)) / SR) * np.exp(-tt(.18) * 18), .001, .02), .6); [horn(a + .28 + i * .17, f, .07, p) for i, (f, p) in enumerate(((392, -.6), (311, .5), (466, -.2), (349, .7), (415, -.5), (523, .1), (370, .4)))]; [put(a + .2 + i * .09, hitn(.1, 900, 6000, 40), .3, rng.uniform(-.8, .8)) for i in range(15)]
        a, b = C['s12'], X['h2']; bed(a, drone(b - a, (33, 34, 40, 46), 300), .30); [put(a + .1 + i * .42, thump(), .6) for i in range(int((b - a - .1) / .42))]; [put(a + .22 + i * .42, thump(), .35) for i in range(int((b - a - .3) / .42))]; r_ = tt(.5); put(b - .5, fade(nz(.5, 500, 7000) * (r_ / .5) ** 3, .01, .005), .6)
        put(X['h2'], stab(.55, (71, 72, 78, 84)), .5); put(X['h2'], boom(1.4, 36), .9)
        a = C['s14']; bed(a, drone(E['s14'] - a, (35, 41), 200), .2); a = C['s15']; put(a, boom(1.1, 34), .9); put(a, stab(.4, (59, 60, 66)), .4)
        a = X['j1']; put(a, hitn(.2, 90, 1200, 25), 1.1); put(a + .02, verb(ding(84, .8), .8, .3), .2)
        a = C['s17']; [put(a + i * .52, boom(.7, 32), 1.1) for i in range(int((E['s17'] - a) / .52) + 1)]
        a = C['s18']; [(put(a + (i + .5) * BOW - .16, whoosh(.2, 200, 2500, .8), .6), put(a + (i + .5) * BOW, hitn(.16, 70, 900, 30), 1.0), put(a + (i + .5) * BOW, tick(2300), .4)) for i in range(int((E['s18'] - a) / BOW))]
        a, b = C['s19'], E['s19']; [put(t, hitn(.12, 90, 1400, 35), .25, rng.uniform(-.9, .9)) for t in a + (b - a - .12) * np.sort(rng.random(46)) ** .6]; [put(a + (b - a) * (i / 20), tick(1500 + 60 * i), .12) for i in range(19)]
    if kind == 'wife':
        for i in range(int(C['w13'] / .2)): m = (48, 60, 55, 60, 50, 62, 55, 62)[i % 8]; put(i * .2, pluck(m + (0 if (i // 16) % 2 == 0 else 5), .35), .2 if i % 2 == 0 else .13); (put(i * .2, tick(5000), .05) if i % 2 else put(i * .2, thump(), .22))
        a = C['w01']; put(a, boom(.9, 46), .5)
        for n in ('w01', 'w03', 'w04', 'w06', 'w07', 'w08', 'w10', 'w11', 'w12', 'w20'): crowd(C[n], E[n], {'w01': .3, 'w20': .42, 'w04': .3}.get(n, .17))
        for n, f, g in (('w01', 2.6, .8), ('w03', 2.5, .4), ('w07', 2.7, .9), ('w12', 3.1, .8), ('w20', 2.7, .6)): steps(C[n], E[n], f, g)
        a = C['w02']; [(put(a + .21 + i * .13, hitn(.16, 90, 1600, 28), 1.1), put(a + .21 + i * .13, tick(3300 + 300 * i), .4), put(a + .23 + i * .13, verb(ding(96 + i, .25), .3, .3, 9000), .07)) for i in range(5)]; put(a + .78, verb(np.concatenate([ding(79, .1), ding(84, .7)]), .7, .3), .2)
        a = C['w04']; [put(a + .05 + i * .07, pluck(72 + (0, 4, 7, 12)[i], .3), .26) for i in range(4)]
        a = C['w05']; put(a + .13, fade(nz(.25, 300, 2400) * tt(.25) * 4, .01, .02), .3); put(a + .32, tick(1800), .5); q = tt(1.0); put(a + .38, fade(nz(1.0, 1500, 6000) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 21 * q))) * np.exp(-q * 1.5), .05, .2), .10); boing(a + .5, .12)
        a, b = C['w06'], E['w06']; put(a + .3, whoosh(b - a - .35, 200, 5000, .7), .8); [put(a + .4 + i * .24, tick(1500 + 160 * i), .25) for i in range(6)]
        a = C['w08'] + min(.62, (E['w08'] - C['w08']) * .33); put(a - .28, blip(300, 900, .26), .06); splash(a, 1.2)
        a = C['w09']; [put(a + i * .18, pluck((72, 76, 79, 84, 79, 76)[i % 6], .3), .14) for i in range(int((E['w09'] - a) / .18))]
        a, b = C['w19'], E['w19']; put(a, hitn(.4, 60, 900, 10), .7); put(a, fade(nz(b - a, 40, 380), .03, .08), 1.1); bubbles(a, b, 34, .24)
        a = C['w10'] + .3; put(a - .26, blip(900, 260, .25), .10); put(a, hitn(.35, 60, 1400, 14), 1.5); put(a, boom(.6, 44), .7); boing(a + .1, .3)
        a = C['w11']; put(a + .1, whoosh(.3, 200, 3000, .7), .7); put(a + .42, hitn(.14, 80, 1200, 30), .9); steps(a + .7, E['w11'], 2.6, .6)
        [put(t, tick(2300), .22) for t in np.arange(C['w12'], C['w20'] + .3, .1)]; a = C['w20'] + .32; put(a, hitn(.3, 1500, 9000, 12), .7); put(a, verb(np.concatenate([ding(79, .1), ding(83, .1), ding(86, 1.0)]), 1., .35, 8000), .34); [put(a + rng.uniform(0, .7), hitn(.08, 900, 7000, 50), .2, rng.uniform(-.8, .8)) for _ in range(12)]
        a = C['w13']; mixb[int((a - .02) * SR):int((a + .02) * SR)] *= .1; put(a + .03, verb(ding(93, .4), .5, .35, 9000), .16); ask(a + .3, C['w14'])
        a = C['w15']; put(a, verb(hitn(.3, 1800, 12000, 12), .8, .4, 10000), .6); [put(a + d, hitn(.12, 700, 7000, 40), .9) for d in (.3, .34, .5, .55)]; put(a + .62, hitn(.4, 2200, 12000, 10), .8); [put(a + .62 + i * .05, ding(100 - 3 * i, .3), .06, .2 * (-1) ** i) for i in range(5)]
        a = C['w16'] + .1; put(a, boom(1.3, 30), 1.5); put(a, hitn(.6, 50, 900, 8), 1.4); put(a, stab(.35, (47, 48, 54)), .5); [put(a + .1 + i * .06, hitn(.09, 300, 3000, 40), .5, rng.uniform(-.6, .6)) for i in range(7)]
        a, b = C['w17'], E['w17']; bed(a, drone(b - a, (31, 38, 43), 260), .3); [put(t, boom(.45, 36), .7) for t in np.arange(a + .05, b - .1, .294)]; [put(a + (b - a) * (i / 26) ** .6, tick(1400 + 50 * i), .16) for i in range(26)]
    if kind == 'lock':
        def clank(t, g=.5, pan=0): put(t, hitn(.12, 1200, 9000, 38), g, pan); put(t, ding(rng.integers(92, 104), .25), g * .16, pan)
        def jingle(a, b, k, g=.14): [clank(t, g * rng.uniform(.4, 1), rng.uniform(-.8, .8)) for t in np.sort(rng.uniform(a, b, k))]
        for i in range(int(C['b14'] / .24)):   # 街角のアコーディオンふう：3拍子のはじき音
            j = i % 12; ch = ((57, 64, 69, 72), (50, 65, 69, 74), (52, 64, 68, 71), (57, 64, 69, 76))[(i // 12) % 4]; put(i * .24, pluck(ch[0] - 0 if j % 6 == 0 else ch[1 + (j % 3)], .4), .24 if j % 6 == 0 else .13)
        a = C['b01']; [put(a + .05 + i * .05, verb(ding(84 + (0, 4, 7, 12)[i % 4], .4), .6, .35, 10000), .07, rng.uniform(-.6, .6)) for i in range(8)]; put(a + .45, fade(nz(.75, 200, 1600) * (.5 + .5 * np.sin(2 * np.pi * 23 * tt(.75))) * np.linspace(.1, 1, len(tt(.75))), .02, .03), .5); jingle(a + .4, E['b01'], 10)
        a = C['b02'] + (E['b02'] - C['b02']) * .42; put(a, hitn(.4, 90, 3000, 12), 1.5); put(a, boom(.8, 42), .9); jingle(a, a + .5, 16, .3); put(a + .72, hitn(.9, 200, 8000, 5), .8); put(a + .72, hitn(.5, 60, 500, 9), .7)
        a = C['b03']; q = tt(1.7); put(a, fade(np.sin(2 * np.pi * 233 * q) * .5 + np.sin(2 * np.pi * 294 * q) * .4, .1, .7), .10, -.3); bed(a, fade(nz(E['b03'] - a, 150, 900), .1, .1), .12)
        a = C['b04'] + (E['b04'] - C['b04']) * .5; put(a, tick(2100), .8); put(a, hitn(.1, 700, 7000, 45), .9); put(a + .02, verb(ding(91, .9), .9, .4, 10000), .2)
        a, b = C['b05'], E['b05']; put(a + .2, whoosh(.5, 300, 5000, .5), .6); [put(t, ding(97 + (i % 2) * 3, .12), .07) for i, t in enumerate(np.arange(a + .3, b, .1))]
        a = C['b06']; bed(a, pad(E['b06'] - a, (65, 69, 72, 76)), .18); [put(a + i * .07, verb(ding(81 + (0, 4, 7, 11, 12, 16)[i % 6], .5), .7, .4, 10000), .08, rng.uniform(-.6, .6)) for i in range(11)]
        a, b = C['b07'], E['b07']; [clank(a + (b - a) * i / 10.5 + .08, .6, .6 - .12 * i) for i in range(9)]; [put(a + (b - a) * i / 10.5, pluck(60 + 2 * i, .25), .18) for i in range(9)]
        a, b = C['b08'], E['b08']; put(a, hitn(.4, 60, 900, 10), .6); put(a, fade(nz(b - a, 40, 420), .03, .08), .9); bubbles(a, b, 24, .18); m = a + (b - a) * .42; put(m, verb(ding(86, .5), .5, .3), .3); put(m, blip(700, 260, .16), .16); put(m, thump(), .6)
        a = C['b09']; D = (E['b09'] - a) * .62 / 5; [(put(a + .24 + D * i, hitn(.35, 60, 2600, 12), 1.2), put(a + .24 + D * i, boom(.5, 40), .6), jingle(a + .24 + D * i, a + .44 + D * i, 6, .22)) for i in range(5)]
        a = C['b10']; D = (E['b10'] - a) * .72 / 7; [(put(a + .16 + D * i, boom(.5, 34 + i), .9), put(a + .16 + D * i, hitn(.2, 50, 700, 20), .9)) for i in range(7)]; q = tt(.7); f = 420 + 330 * np.sin(np.pi * q / .7) ** .6 + 14 * np.sin(2 * np.pi * 31 * q); put(a + .16 + D * 7 - .1, verb(fade(np.tanh(2.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * (.8 + .2 * np.sin(2 * np.pi * 31 * q)), .04, .2), .6, .3), .13)
        a, b = C['b11'], E['b11']; m = a + (b - a) * .3; put(m, hitn(.25, 200, 5000, 18), 1.0); q = tt(b - m); put(m, fade(np.tanh(3 * np.sin(2 * np.pi * np.cumsum(70 + 40 * q / q[-1]) / SR)), .05, .1), .14); jingle(m, b, 14, .2)
        a = C['b12']; D = (E['b12'] - a) * .13; [(put(a + .19 + D * i, hitn(.12, 900, 8000, 30), .8, -.6 + .3 * i), put(a + .19 + D * i, verb(ding(86 + (0, 2, 4, 7, 9)[i], .5), .6, .35, 10000), .14, -.6 + .3 * i)) for i in range(5)]
        a, b = C['b13'], E['b13']; h = (b - a) / 2
        for i in range(2): s0 = a + i * h; put(s0 + .02, tick(1900), .5); q = tt(h * .62); put(s0 + h * .32, fade(np.sin(2 * np.pi * np.cumsum(1500 - 900 * (q / q[-1]) + 60 * np.sin(2 * np.pi * 19 * q)) / SR), .02, .04), .075)
        put(b - .04, hitn(.2, 700, 7000, 25), .5); a = C['b14']; b = C['b16']; bed(a, pad(b - a, (57, 60, 64, 69)), .24); bed(a, fade(nz(b - a, 120, 700), .3, .3), .10); [put(a + .3 + i * .55, verb(pluck((69, 72, 76, 74, 72, 71)[i % 6], .7), 1., .45, 7000), .14) for i in range(int((b - a - .6) / .55))]
        m = C['b16']; mixb[int((m - .03) * SR):int(m * SR)] *= .1; put(m, boom(1.1, 34), .9); put(m, stab(.4, (59, 60, 66)), .4)
        a, b = C['b17'], E['b17']; [put(a + i * .2, thump(), .7) for i in range(int((b - a) / .2))]; [put(a + i * .1, tick(2400 if i % 2 else 2000), .22) for i in range(int((b - a) / .1))]
        a, b = C['b20'], E['b20']; m = a + (b - a) * .3; bed(a, drone(b - a, (31, 34, 40), 260), .3); put(m, hitn(.8, 45, 2200, 6), 1.6); put(m, boom(1.4, 30), 1.5); [put(m + .1 + i * .07, hitn(.1, 250, 3200, 38), .5, rng.uniform(-.7, .7)) for i in range(9)]; put(m + .5, whoosh(.9, 60, 900, .6), .5)
        a = C['b18']; D = (E['b18'] - a) * .15; [(put(a + .24 + D * i, thump(), .6), put(a + .24 + D * i, verb(ding(79 + (0, 4, 7, 12, 16)[i], .6), .7, .35, 9000), .2, -.4 + .2 * i)) for i in range(5)]
        a, b = C['b21'], E['b21']; m = a + (b - a) * .3; put(m, hitn(.35, 60, 2600, 12), 1.3); jingle(m, m + .3, 8, .25); put(m + .05, whoosh(.4, 400, 7000, .4), .5); [put(t, fade(nz(.05, 700, 3500), .01, .02), .28) for t in np.arange(m + .2, b, .12)]; put(m + .12, verb(ding(88, 1.0), 1., .4, 10000), .24)
    if kind == 'puffer':
        a = C['f14']; q = tt(a); bed(0, fade(nz(a, 40, 330) * (1 + .3 * np.sin(2 * np.pi * .21 * q)), .3, .1), .42); bubbles(.2, a, 60, .10)
        for i in range(int((C['f08'] - .1) / .24)): m = (57, 64, 69, 71, 72, 71, 69, 64)[i % 8]; put(.05 + i * .24, verb(pluck(m, .5), .7, .5, 6000), .10)
        for i in range(int((C['f10'] - C['f08']) / .2)): put(C['f08'] + i * .2, pluck((60, 67, 64, 67, 62, 69, 65, 69)[i % 8] + 12, .35), .13)
        put(0, boom(1.4, 38), .5); put(.0, whoosh(1.3, 80, 1600, .7), .5)
        a, b = C['f02'], E['f02']; q = tt(b - a); put(a, fade(np.sin(2 * np.pi * np.cumsum(560 + 150 * np.sin(2 * np.pi * 7 * q)) / SR) * .6 + np.sin(2 * np.pi * np.cumsum(840 + 220 * np.sin(2 * np.pi * 7 * q)) / SR) * .3, .06, .1), .12); put(a + .12, boom(.9, 40), .7)
        a = C['f03']; put(a + .02, blip(420, 1100, .18), .14); boing(a + .3, .16); put(a + (E['f03'] - a) * .52, blip(500, 1300, .12), .12)
        a = C['f04']; put(a + .22, thump(), .7); put(a + .22, verb(ding(76, .6), .6, .3), .16)
        a, b = C['f05'], E['f05']; [put(t, hitn(.07, 600, 5000, 45), .4, .7 * np.sin(t * 9)) for t in np.arange(a, b, .055)]; [put(a + (b - a) * .92 * i / 7, pluck(67 + (0, 2, 4, 5, 7, 9, 11)[i], .3), .3) for i in range(7)]
        a, b = C['f06'], E['f06']; q = tt(b - a); put(a, fade(nz(b - a, 150, 3800) * (.45 + .55 * np.abs(np.sin(2 * np.pi * 9 * q))) * np.linspace(.6, 1.2, len(q)), .03, .06), .85); bubbles(a, b, 14, .2)
        a = C['f07'] + (E['f07'] - C['f07']) * .5; put(a, tick(2600), .5); [put(a + i * .05, verb(ding(88 + (0, 4, 7, 12)[i], .7), .8, .4, 10000), .14, -.4 + .25 * i) for i in range(4)]
        a = C['f08']; put(a + .17, blip(380, 950, .2), .14); [put(a + .5 + i * .3, thump(), .5) for i in range(4)]
        a = C['f09']; [put(a + .1 + i * .07, verb(ding(84 + (0, 2, 4, 7, 9, 12, 14, 16)[i % 8], .5), .7, .4, 10000), .10, rng.uniform(-.6, .6)) for i in range(16)]; bed(a, pad(E['f09'] - a, (65, 69, 72, 76)), .16)
        a = C['f10']; bed(a, drone(E['f12'] - a, (33, 40, 45), 240), .22); a, b = C['f11'], E['f11']; q = tt(b - a + .3); put(a, fade(nz(b - a + .3, 90, 2200) * np.sin(np.pi * q / q[-1]) ** .6, .05, .2), 1.5); put(a, boom(1., 34), .6)
        a = C['f12']; put(a + .1, blip(600, 210, .5), .07); [put(a + .8 + i * .11, hitn(.07, 500, 4000, 45), .35) for i in range(6)]
        a = C['f20']; put(a + .1, verb(boom(.6, 48), .8, .4), .7); put(a + .16, verb(ding(69, .9), 1., .4), .2); n = C['f13']; dt = (E['f13'] - n - .75) / 7; [(put(n + .3 + i * dt, hitn(.09, 900, 6000, 35), .5), put(n + .3 + i * dt, pluck(64 + (0, 2, 4, 5, 7, 9, 11)[i], .3), .3)) for i in range(7)]; put(n + .3 + 7 * dt, verb(ding(88, .8), .8, .35), .2)
        ask(C['f14'], C['f15'])
        a, b = C['f16'], E['f16']; steps(a, b, 2.8, 1.); [put(a + i * .18, fade(nz(.12, 700, 3000) * np.hanning(int(.12 * SR)), .01, .01), .35) for i in range(int((b - a) / .18))]; [put(a + i * .09, pluck(45 + (0, 0, 3, 0, 5, 0, 6, 0)[i % 8], .15), .26) for i in range(int((b - a) / .09))]
        a = C['f17']; put(a, fade(nz(.32, 300, 5000) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 26 * tt(.32)))), .01, .01), .7); put(a + .32, hitn(.5, 70, 5000, 10), 1.6); put(a + .32, boom(.9, 38), 1.0); put(a + .36, verb(hitn(.2, 900, 3500, 16), .6, .4), .4)
        a = C['f18']; put(a + .1, blip(330, 150, .6), .10); bubbles(a + .3, E['f18'], 9, .3); put(a + .45, blip(400, 900, .12), .12)
    mixb[int((P1 - .1) * SR):int(P1 * SR)] *= 0   # 一瞬の無音 → 明るいところへ
    put(P1, verb(np.concatenate([ding(76, .2), ding(84, 1.2)]), 1.4, .35, 7000), .3); put(P1 - .02, whoosh(.4, 200, 9000, .4), .7); put(X['k1'], thump(), .8); put(X['k1'], verb(ding(88, 1.2), 1.2, .35, 9000), .2)
    ch = ((60, 64, 67, 71), (57, 60, 64, 67), (53, 57, 60, 64), (55, 59, 62, 67)); sc = (72, 76, 79, 83, 79, 76, 74, 79); n = LEN - P1; k = 0
    while k * 2.08 < n - .75: c = ch[k % 4]; d = max(.7, min(2.3, n - k * 2.08)); bed(P1 + k * 2.08, pad(d, c), .13); bed(P1 + k * 2.08, pad(d, (c[0] - 12,)), .17); k += 1
    for i in range(int((n - .8) / .26)): t = P1 + i * .26; bed(t, pluck(sc[i % 8] + (0 if i % 16 < 8 else -5)), .11); (put(t, thump(), .28) if i % 4 == 0 else put(t, tick(5200), .06) if i % 2 else None)
    [put(X['l0'] + (X['l1'] + .75 - X['l0']) * (i / 24) ** .7, tick(1500 + 60 * i), .12) for i in range(24)]; put(X['l1'] + .75, verb(ding(91, .8), .8, .3, 9000), .2)
    a = X['l2'] + .22; q = tt(.16); [put(a + d, fade(np.tanh(3 * np.sin(2 * np.pi * 165 * q)), .01, .02), .10) for d in (0, .22)]; put(a, verb(np.concatenate([ding(81, .12), ding(86, .9)]), 1.0, .3, 7000), .4)
    a = C[last]; [put(a + i * .06, verb(ding(84 + (0, 4, 7, 12, 16, 19)[i], .7), .9, .4, 10000), .12, -.5 + .2 * i) for i in range(6)]; a = X['n0'] + .45; put(a, thump(), .7); put(a, verb(np.concatenate([ding(79, .12), ding(84, 1.1)]), 1.2, .3, 7000), .26)
else:
    vo('a1', -.0, 'What happens|*in your brain*|when she asks this?'); vo('a2', 2.0, 'So… how many days|have we *been together?*', 'she'); vo('a3', 4.4, 'First, it checks|*your memory.*'); vo('a4', 6.1, '*Nothing.*'); vo('a5', 7.15, 'Then it *tries math.*'); vo('a6', 8.22, 'You have|*half a second*|to say—'); vo('a7', 11.78, '…912./why?', 'he')
    bed(0, drone(9.95, (33, 39, 45), 260), .18); put(0, boom(), .5); rt = tt(4.4); bed(0, fade(band(rng.standard_normal(len(rt)), 60, 500), .05, .05), .07); put(4.05, whoosh(.55), .55)
    for i in range(5): put(4.45 + i * .27, thump(), .16)
    d = tt(.42); put(5.22, fade(band(rng.standard_normal(len(d)), 300, 3500) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 21 * d))) * np.linspace(.4, 1, len(d))), .55); put(5.6, verb(fade(sum(np.sin(2 * np.pi * f * tt(.4)) * np.exp(-tt(.4) * k) for f, k in ((190, 14), (410, 20), (1130, 30)))), 1.5, .4), .28)
    f = tt(.95); put(6.3, fade(band(rng.standard_normal(len(f)), 500, 4500) * np.maximum(0, np.sin(2 * np.pi * 27 * f)) ** 2, .1, .3), .18); put(6.95, whoosh(.45), .5)
    for i in range(11): a = 7.25 + 2.55 * (1 - (1 - i / 11) ** 1.35); put(a, tick(2900 if i % 2 else 2300), .22); put(a, thump(), .30 + .02 * i)
    # 叫び：のどの音（のこぎり波）に、口を大きく開けた「あ」の響きをつけて、ひずませる
    s = tt(1.25); f0 = 330 + 190 * (1 - np.exp(-s * 14)) - 60 * np.clip((s - .8) / .45, 0, 1) + 9 * np.sin(2 * np.pi * 6.5 * s) * (s > .2) + 5 * band(rng.standard_normal(len(s)), 5, 40) * 6; ph = 2 * np.pi * np.cumsum(f0) / SR; g = sum(np.sin(h * ph) / h ** .8 for h in range(1, 26)) + .35 * rng.standard_normal(len(s)); fr = np.fft.rfftfreq(len(s), 1 / SR)
    H = sum(a / (1 + ((fr - c) / w) ** 2) for c, w, a in ((900, 130, 1), (1350, 160, .8), (2850, 260, .45), (3700, 350, .25))); y = np.fft.irfft(np.fft.rfft(g) * H, len(s)); y = np.tanh(y / np.abs(y).max() * 5) * np.where(s < .035, s / .035, 1); y = fade(y, .001, .02); fn = tt(.08); put(10.27, fade(band(rng.standard_normal(len(fn)), 2500, 11000)), .3); put(10.3, verb(y, .8, .5, 6000)[:int(1.3 * SR)], .62); put(10.3, boom(1.0, 46), .8)
    cut = int(11.6 * SR); mixb[cut:int(11.78 * SR)] *= 0
    for a, m in ((13.75, 72), (13.95, 76), (14.15, 79), (14.35, 84)): put(a, verb(pluck(m, .9), 1.2, .5, 7000), .16)
    put(14.0, pad(2.0, (60, 64, 67)), .10)
if PLAN: mixb *= np.convolve(np.where(duck < 1, .32, 1), np.ones(4800) / 4800, 'same')[:, None]   # 声のあいだは、効果音もまとめて下げる
mixb += voice
fade_n = int(.25 * SR); mixb[-fade_n:] *= np.linspace(1, 0, fade_n)[:, None]
if kind == 'howmany': words.append({'t0': 10.33, 't1': 11.55, 'text': 'FAAAAAAH', 'who': 'scream'})
mixb /= np.abs(mixb).max() / 1.25; mixb = np.tanh(mixb) * .92
with wave.open(OUT, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mixb * 32767).astype('<i2').tobytes())
json.dump(sorted(words, key=lambda q: q['t0']), open(OUT + '.json', 'w'), ensure_ascii=False, indent=0)
