"""12/25〜12/30の実際の記録で、作業中の版をある時刻として動かす。引数：0 ポート アプリの場所。AT=2026-12-30T15:35 RECALL=1 なら結論をその版で作り直す"""
import sys, os, json, glob; from datetime import timedelta
sys.path.insert(1, 'frame/lab'); app = sys.argv[3]; src = open('frame/lab/shot/serve.py').read().replace("day=json.load(open('/tmp/day.json'))", "day=[]").replace("open('/tmp/report.json')", "open(os.environ.get('REPORT', '/tmp/report.json'))"); exec(src[:src.index('keep=L()')])
NOW = datetime.fromisoformat(os.environ['AT'] + ':20+09:00'); keep = L(); clock = [NOW]; f = F.Frame(L, lambda k: (k, ''), lambda: clock[0], (lambda: {**R['model'], 'jockeys': R['next']['form'].get('jockeys') or {}}), start='2026-12-25'); f.init(); c = L(); iso = lambda t: t if isinstance(t, str) else datetime.fromtimestamp(t / 1000, F.JST).isoformat()
for p in sorted(glob.glob('shotodds/live/form-*.json')):
    for n, xs in json.load(open(p))['runs'].items():
        for x in xs: c.execute('INSERT OR IGNORE INTO frame_runs VALUES(%s,%s,%s,%s)', (n, f"{x['d']}{x['v']}{x['r']}", x['d'], json.dumps(x)))
for p in sorted(glob.glob('shotodds/live/day-*.json')):
    for r in sorted(json.load(open(p))['races'].values(), key=lambda r: r['post']):
        post = datetime.fromisoformat(f"{r['date']}T{r['post']}:00+09:00"); full = {k: v for k, v in r.items() if k not in ('snaps', 'call')}; q = json.loads(json.dumps(full)); done = post + timedelta(minutes=12) < NOW; call = r.get('call'); sn = [(iso(s['at']), s['odds']) for s in r['snaps']]
        for e in full['entries'].values(): e.pop('mv', None)
        for e in q['entries'].values():
            e.pop('mv', None); e.update(place=None, time='', last3f=None)
            if post - timedelta(minutes=40) > NOW: e.update(bw=None, bwd='')
        for k in ('pay', 'pays', 'winPay', 'wakuPay', 'corner', 'corners', *(['going', 'weather'] if post - timedelta(hours=9) > NOW else [])): q.pop(k, None)
        vis = [(a, o) for a, o in sn if datetime.fromisoformat(a) <= NOW]
        c.execute('INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)', (r['id'], r['date'], json.dumps(q), json.dumps({'at': vis[-1][0], 'odds': vis[-1][1]}) if vis else None, ''))
        for a, o in vis: c.execute('INSERT INTO frame_odds VALUES(%s,%s,%s)', (r['id'], a, json.dumps(o)))
        c.commit(); t = post - timedelta(seconds=150)
        if t < NOW:
            if os.environ.get('RECALL') and r['date'] == '2026-12-30': clock[0] = t; f.fix([q], t); c.commit()
            elif call: c.execute('INSERT INTO frame_calls VALUES(%s,%s,%s,%s,%s)', (r['id'], r['date'], iso(call['at']), iso(call['fixed_at']), json.dumps({k: v for k, v in call.items() if k not in ('at', 'fixed_at')})))
        if done: c.execute('UPDATE frame_races SET payload=%s WHERE race_id=%s', (json.dumps(full), r['id']))
        c.commit()
if os.environ.get('AWAY'):                                        # 見た目の確認だけ。数字は作り物
    for z, (n, born, sf) in enumerate(json.loads(os.environ['AWAY'])):
        c.execute('INSERT INTO frame_jra VALUES(%s,%s,%s)', (n, born, json.dumps([{'d': f'2026-{9 - i:02d}-13', 'v': '中山', 'r': 3 + i, 'm': 1800, 'sf': sf, 'g': '良', 'f': 16, 'p': 1 + (z * 5 + i * 3) % 15, 'b': .4 * z + i, 's': 1 + (z * 3 + i * 2) % 15, 'c': 4 + i, 'h': 38.9, 't': 115.2, 'j': '見本太郎', 'o': 5, 'n': '3歳未勝利', 'sp': 1.2 - z * .4 - i * .3, 'lf': .2 - i * .5, 'lv': 0} for i in range(4)])))
[f._set(c, f'month_{k}_2026-{m:02d}', 'x') for m in range(1, 13) for k in ('ok', 't')]; f._set(c, 'month_t_2025-12', 'x'); f._set(c, 'month_ok_2025-12', 'x'); [f._set(c, k, NOW.isoformat()) for k in ('odds_ok', 'race_ok')]; c.commit(); clock[0] = NOW; hasattr(f, 'fill') and os.environ.get('FILL') and print('文字 埋めた', f.fill({}, NOW)); f.cache.v.clear(); q = f.day(); s = f.score(); print('文字 起動', port, NOW, len(q['races']), '採点', len(s['rows']), len(s['axes']), '今日の軸', sum(a['hit'] for a in s['axes'] if a['date'] == '2026-12-30'), sum(a['date'] == '2026-12-30' for a in s['axes']), '優勢', sum(a['hit'] for a in s['rows'] if a['date'] == '2026-12-30'), flush=True)
exec((lambda s: s[s.index('class H('):])(open('frame/lab/shot/serve.py').read()))
