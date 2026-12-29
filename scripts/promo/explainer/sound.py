"""解説ふうの縦動画の音（ナレーション以外はすべてその場で作る。素材は読まない）。
使い方：python sound.py <captain|howmany|traffic> <声の wav があるフォルダ> <書き出す wav>。字幕の時間も <書き出す wav>.json に出す"""
import sys, wave, json
import numpy as np
SR = 48000; rng = np.random.default_rng(3); kind, VO, OUT = sys.argv[1:4]; hz = lambda m: 440 * 2 ** ((m - 69) / 12)
LEN = {'captain': 25.0, 'howmany': 16.0, 'traffic': 44.0}[kind]; N = int(SR * LEN); mixb = np.zeros((N, 2)); duck = np.ones(N); words = []; voice = np.zeros((N, 2))
tt = lambda s: np.arange(int(s * SR)) / SR
def band(x, lo, hi, p=6): f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (lo / np.maximum(f, 1)) ** p) / (1 + (f / hi) ** p); return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def fade(x, a=.004, r=.03): x = x.copy(); n, m = int(a * SR), int(r * SR); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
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
elif kind == 'traffic':   # 日本語。せりふの時間は road.py・ad.html の場面とそろえる
    CAR = [(.25, 1), (.95, -1), (1.7, 1), (2.25, -1), (2.95, 1)]; BOW = 1.0
    vo('t1', -.2, '座って数えるだけで|*日給およそ1万円*/交通量調査の|アルバイトです'); vo('t2', 5.2, 'まず、*いいところ*は|未経験でもできて|*交代で休憩*できること')
    vo('t3a', 9.75, '*悪いところ*は|暑い'); vo('t3b', 11.3, '寒い'); vo('t3c', 11.95, 'そして、*眠い*'); vo('t4', 13.35, '一瞬でも|気を抜くと|何台通ったか|*もうわかりません*')
    vo('t5', 17.05, 'でも、数え忘れて|*本当に怖い*のは|車ではありません'); vo('t6', 21.6, 'ねえ、今日で|付き合って|*何日目？*', 'she'); vo('t7', 23.8, '彼女との|*記念日を忘れた*日には|怒った彼女に|*頭を下げ続ける*しか|ないですよね')
    vo('t8', 30.45, 'そうならないために|*Paratrail*'); vo('t8b', 32.45, '付き合ってからの|*日数を数えて*|記念日の朝には|*通知*で教えてくれます'); vo('t9', 38.0, 'ほかにも|*行った場所*や|*その日の気分*も残せます'); vo('t10', 41.75, 'ちなみに、無料です', 'big')
    bed(0, drone(30.3, (33, 40, 45), 260), .13); n = tt(30.4); bed(0, fade(band(rng.standard_normal(len(n)), 60, 480) * (1 + .25 * np.sin(2 * np.pi * .23 * n)), .3, .05), .16); put(0, boom(), .4)
    def passby(t, d, g=.5): q = tt(1.3); put(t - .55, fade(band(rng.standard_normal(len(q)), 90, 1500) * np.exp(-((q - .55) / .2) ** 2), .01, .1), g, -.4 * d);
    for t, d in CAR: passby(t, d, .7); put(t, tick(2300), .5); put(t + .05, tick(1700), .25)
    for i in range(14): put(3.7 + i * .42 + .05 * (i % 3), tick(2300 if i % 2 else 2000), .2)
    for t in (6.95, 8.35): put(t, ding(84, .7), .12)
    put(9.7, whoosh(.4), .4); c = tt(1.55); put(9.95, fade(band(rng.standard_normal(len(c)), 3800, 7200) * (.55 + .45 * np.sign(np.sin(2 * np.pi * 27 * c))) * (.7 + .3 * np.sin(2 * np.pi * 3 * c)), .1, .05), .20)   # せみ
    w = tt(.85); put(11.45, fade(band(rng.standard_normal(len(w)), 300, 1500) * (.6 + .4 * np.sin(2 * np.pi * 1.7 * w)), .08, .08), .6)   # 吹雪
    for i in range(26): q = tt(.09); put(12.4 + i * .34, fade(np.sin(2 * np.pi * 4300 * q) * np.abs(np.sin(2 * np.pi * 33 * q)), .01, .02), .03, .5)   # 虫
    for i in range(4): passby(12.82 + i * 1.25, 1, .55)
    put(17.2, boom(1.8, 34), .7); put(17.25, verb(fade(sum(np.sin(2 * np.pi * hz(m) * tt(1.4)) * np.exp(-tt(1.4) * 1.5) for m in (47, 48, 54)), .2, .3), 1.6, .4), .10)
    for i in range(6): put(18.2 + i * .55, thump(), .35); put(18.35 + i * .55, thump(), .22)
    put(19.35, boom(1.4, 40), .6); put(21.42, whoosh(.3), .15)
    for i in range(6): put(23.95 + i * BOW + .12, whoosh(.32, 150, 1500), .5); put(23.95 + i * BOW + .42, tick(2300), .4)
    mixb[int(30.22 * SR):int(30.4 * SR)] *= 0
    put(30.4, verb(np.concatenate([ding(76, .4), ding(84, 1.2)]), 1.4, .35, 7000), .26); put(30.15, whoosh(.5, 200, 9000, .5), .7)
    for a, ch in ((30.4, (60, 64, 67, 71)), (33.0, (57, 60, 64, 67)), (35.6, (53, 57, 60, 64)), (38.2, (55, 59, 62, 67)), (40.8, (60, 64, 67, 74))): bed(a, pad(2.9 if a < 40 else 3.2, ch), .12); bed(a, pad(2.7, (ch[0] - 12,)), .16)
    sc = (72, 76, 79, 83, 79, 76, 74, 79)
    for i in range(38): bed(30.7 + i * .325, pluck(sc[i % 8] + (0 if i % 16 < 8 else -5)), .08)
    for i in range(22): put(32.55 + 2.0 * (i / 22) ** .6, tick(1500 + 60 * i), .05)
    put(35.05, verb(np.concatenate([ding(81, .24), ding(86, .9)]), 1.0, .3, 7000), .32); put(37.9, whoosh(.35), .3); put(39.75, whoosh(.35), .3); put(41.7, verb(np.concatenate([ding(76, .4), ding(84, 1.2)]), 1.4, .3, 7000), .18)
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
if kind == 'traffic': mixb *= np.convolve(np.where(duck < 1, .3, 1), np.ones(4800) / 4800, 'same')[:, None]   # 声のあいだは、効果音もまとめて下げる
mixb += voice
fade_n = int(.25 * SR); mixb[-fade_n:] *= np.linspace(1, 0, fade_n)[:, None]
if kind == 'howmany': words.append({'t0': 10.33, 't1': 11.55, 'text': 'FAAAAAAH', 'who': 'scream'})
mixb /= np.abs(mixb).max() / 1.25; mixb = np.tanh(mixb) * .92
with wave.open(OUT, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mixb * 32767).astype('<i2').tobytes())
json.dump(sorted(words, key=lambda q: q['t0']), open(OUT + '.json', 'w'), ensure_ascii=False, indent=0)
