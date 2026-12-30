"""12/28か12/29の実際の出馬表で、作業中の版をある時刻として動かす。引数：0 ポート アプリの場所。AT=2026-12-28T17:00"""
import sys, os, json, glob, random; from datetime import timedelta
sys.path.insert(1, 'frame/lab'); app = sys.argv[3]; src = open('frame/lab/shot/serve.py').read().replace("day=json.load(open('/tmp/day.json'))", "day=[]"); exec(src[:src.index('keep=L()')]); import base
NOW = datetime.fromisoformat(os.environ['AT'] + ':20+09:00'); D = os.environ['AT'][:10]; keep = L(); clock = [NOW]; f = F.Frame(L, lambda k: (k, ''), lambda: clock[0], lambda: R['model'], start='2026-12-25'); f.init(); c = L(); random.seed(3); db = base.load()
old = [r for r in db.values() if r.get('entries') and r['date'] < '2026-12-01']; f._runs(c, *old); mon = F.read_zip(open('wide/m-2026-12.zip', 'rb').read()); f._runs(c, *[r for r in mon['races'].values() if r['date'] < D])
if hasattr(f, '_gone'):
    for p in sorted(glob.glob('wide/m-*.zip')): f._gone(c, F.read_zip(open(p, 'rb').read())['away'])
day = {k: r for k, r in (F.read_zip(open('wide/race.zip', 'rb').read()) if D == '2026-12-29' else mon)['races'].items() if r['date'] == D}; od = json.load(open('shotodds/1228.json')) if D == '2026-12-28' else {}
for r in sorted(day.values(), key=lambda r: r['post']):
    post = datetime.fromisoformat(f"{D}T{r['post']}:00+09:00"); full = json.loads(json.dumps(r)); p = json.loads(json.dumps(r))
    for k in ('pay', 'pays', 'winPay', 'wakuPay', 'corner', 'corners'): p.pop(k, None)
    for e in p['entries'].values(): e.update(place=None, time='', last3f=None)
    c.execute('INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)', (r['id'], D, json.dumps(p), None, ''))
    for d in (15, 10, 5):
        t = post - timedelta(minutes=d)
        if t > NOW or r['id'] not in od: continue
        o = json.loads(json.dumps(od[r['id']]))
        if d > 5: o['win'] = {k: max(1.0, round(x * random.uniform(.93, 1.08), 1)) for k, x in o['win'].items()}
        c.execute('INSERT INTO frame_odds VALUES(%s,%s,%s)', (r['id'], t.isoformat(), json.dumps(o)))
    c.commit(); clock[0] = post - timedelta(seconds=150)
    if clock[0] < NOW: f.fix([p], clock[0])
    if post + timedelta(minutes=12) < NOW: c.execute('UPDATE frame_races SET payload=%s WHERE race_id=%s', (json.dumps(full), r['id'])); c.commit()
[f._set(c, f'month_{k}_2026-{m:02d}', 'x') for m in range(1, 13) for k in ('ok', 't')]; c.commit(); clock[0] = NOW; f.cache.v.clear(); q = f.day(); print('文字 起動', port, D, len(q['races']), {k[-2:]: {n: e['mv']['w'] + str(e['mv']['n']) for n, e in r['entries'].items() if e.get('mv')} for k, r in sorted(q['races'].items())} if hasattr(f, '_gone') else '', flush=True)
exec((lambda s: s[s.index('class H('):])(open('frame/lab/shot/serve.py').read()))
