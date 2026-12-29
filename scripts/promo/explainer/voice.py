"""日本語の解説の声（VOICEVOX のエンジンを手元で動かして使う）と、せりふの区切りの時刻。
使い方：python voice.py <解説の声の番号> <彼女の声の番号> <書き出すフォルダ>。<フォルダ>/plan.json に、字幕とカットの時刻が出る。
投稿するときは「VOICEVOX:<キャラクター名>」の表記が要る（キャラクターごとの決まりは、エンジンの resources/character_info/*/policy.md）"""
import sys, json, wave, io, os, urllib.request as u, urllib.parse as p
A, B, OUT = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]; os.makedirs(OUT, exist_ok=True); op = u.build_opener(u.ProxyHandler({})); URL = os.environ.get('VOICEVOX', 'http://127.0.0.1:50021/')
post = lambda path, d=b'': op.open(u.Request(URL + path, data=d, headers={'Content-Type': 'application/json'}, method='POST')).read()
# (名前, 前との間, 速さ, 抑揚, せりふ)。「|」は字幕の切れめ、*語* は色つき、[見せる字=読み]
LINES = [('a', .0, 1.12, 1.25, '座って数えるだけで|*日給、およそ1万円*'), ('b', .10, 1.05, 1.2, '交通量調査の|アルバイトです'), ('c', .16, 1.2, 1.25, 'まず、*いいところ*は|未経験でもできて|*交代で休憩*できること'),
  ('d', .20, 1.0, 1.35, '*悪いところ*は、|*暑い*'), ('e', .22, 1.0, 1.4, '*寒い*'), ('f', .22, .98, 1.2, 'そして、*眠い*'), ('g', .18, 1.15, 1.25, '一瞬でも|気を抜くと|何台通ったか|*もうわかりません*'),
  ('h', .35, 1.08, 1.2, 'でも、数え忘れて|*本当に怖い*のは|車では、ありません'), ('i', .45, 1.0, 1.15, 'ねえ、今日で|付き合って|*何日目？*'),
  ('j', .40, 1.18, 1.3, '彼女との|*記念日を忘れた*日には、|怒った彼女に、|*頭を下げ続ける*しか、|ないですよね'), ('k', .45, .98, 1.35, 'そうならないために、|*[Paratrail=パラトレイル]*'),
  ('l', .14, 1.18, 1.25, '付き合ってからの|*日数を数えて、*|記念日の朝には、|*通知*で教えてくれます'), ('m', .2, 1.18, 1.25, 'ほかにも、|*行った場所*や、|*その日の気分*も残せます'), ('n', .3, 1.1, 1.15, 'ちなみに、無料です')]
# カット：（場面の名前, せりふ, 何番目の区切りから）。s は road.py の3D、p は ad.html のアプリの画面
SHOTS = [('s01', 'a', 0), ('s02', 'a', 1), ('s03', 'b', 0), ('s04', 'c', 0), ('s05', 'c', 1), ('s06', 'c', 2), ('s07', 'd', 0), ('s08', 'e', 0), ('s09', 'f', 0), ('s10', 'g', 0), ('s11', 'g', 2), ('s12', 'h', 0), ('s13', 'h', 1), ('s14', 'i', 0), ('s15', 'i', 2),
  ('s16', 'j', 0), ('s17', 'j', 2), ('s18', 'j', 3), ('s19', 'j', 4), ('p1', 'k', 0), ('p2', 'l', 0), ('p3', 'l', 2), ('s20', 'l', 3), ('p4', 'm', 0), ('p5', 'm', 2), ('p6', 'n', 0)]
import re
read = lambda s: re.sub(r'\[.+?=(.+?)\]', r'\1', s).replace('*', '').replace('|', ''); show = lambda s: re.sub(r'\[(.+?)=.+?\]', r'\1', s)
def moras(q, sp):   # モーラごとの（はじまり, 終わり）。「、」の間は次のモーラの前に入る
    t, r = q['prePhonemeLength'] / sp, []
    for a in q['accent_phrases']:
        for m in a['moras']: d = ((m['consonant_length'] or 0) + m['vowel_length']) / sp; r.append((t, t + d)); t += d
        if a['pause_mora']: t += a['pause_mora']['vowel_length'] * q['pauseLengthScale'] / sp
    return r
t, W, L = .05, [], {}
FAST = 1.17   # 全体の速さ
for k, gap, sp, into, s in LINES:
    sp *= 1.06 if k == 'i' else FAST; gap *= .8
    sid = B if k == 'i' else A; q = json.loads(post(f'audio_query?speaker={sid}&text=' + p.quote(read(s)))); q.update(speedScale=sp, intonationScale=into, prePhonemeLength=.04, postPhonemeLength=.08, pauseLengthScale=.55, outputSamplingRate=48000, outputStereo=False)
    if '=パラ' in s: m = q['accent_phrases'][-1]['moras'][1]; m['vowel_length'] *= 1.5; m['consonant_length'] *= 1.5   # 早口だと「パートレイル」に聞こえるので、「ラ」を長く
    b = post(f'synthesis?speaker={sid}', json.dumps(q).encode()); open(f'{OUT}/{k}.wav', 'wb').write(b); M = moras(q, sp); C = s.split('|')
    n = [sum(len(a['moras']) for a in json.loads(post(f'audio_query?speaker={sid}&text=' + p.quote(read(c))))['accent_phrases']) for c in C]
    if sum(n) != len(M): print('読みの数がちがう', k, n, len(M))
    t += gap; i = 0; ch = []
    for c, m in zip(C, n): j = min(len(M), i + m); ch.append(round(t + M[min(i, len(M) - 1)][0], 3)); W.append({'t0': ch[-1], 't1': round(t + M[j - 1][1], 3), 'text': show(c).replace('、*', '*').rstrip('、').replace('車では、', '車では'), 'who': 'she' if k == 'i' else 'big' if k == 'n' else 'n', 'line': k}); i = j
    L[k] = {'t': round(t, 3), 'c': ch, 'end': round(t + M[-1][1], 3)}; t += M[-1][1]
T0 = [0 if i == 0 else round(L[k]['c'][c] - .07, 3) for i, (_, k, c) in enumerate(SHOTS)] + [round(t + 1.5, 2)]
json.dump({'cuts': [[a, b, s[0]] for a, b, s in zip(T0, T0[1:], SHOTS)], 'words': W, 'lines': L, 'len': round(t + 1.5, 2)}, open(f'{OUT}/plan.json', 'w'), ensure_ascii=False, indent=0)
for w in W: print(w['t0'], w['t1'], w['text'])
print('len', t + 1.5)
