"""作業中の版を、12/23の浦和の1日のある時刻で動かす。オッズは確定オッズを発走15・10・5分前の盤面とみなす（見本用）"""
import sys, json, os, random; from datetime import timedelta
app = sys.argv[3]; sys.argv[1] = '0'; src = open('frame/lab/shot/serve.py').read(); exec(src[:src.index('keep=L()')])
h, m = map(int, os.environ['AT'].split(':')); NOW = datetime(2026, 12, 23, h, m, 20, tzinfo=F.JST); clock = [NOW]; random.seed(3)
keep = L(); f = F.Frame(L, lambda k: (k, ''), lambda: clock[0], lambda: R['model'], start='2026-12-23'); f.init(); c = L()
for r in sorted(day, key=lambda r: r['post']):
    post = datetime.fromisoformat(f"2026-12-23T{r['post']}:00+09:00"); p = {k: v for k, v in r.items() if k not in ('snaps', 'hist')}; full = json.loads(json.dumps(p))
    for k in ('pay', 'pays', 'winPay', 'wakuPay', 'corner', 'corners'): p.pop(k, None)
    for e in p['entries'].values(): e.update(place=None, time='', last3f=None)
    c.execute('INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)', (r['id'], '2026-12-23', json.dumps(p), None, ''))
    for d in (15, 10, 5):
        t = post - timedelta(minutes=d); o = json.loads(json.dumps(r['snaps'][-1]['odds']))
        if t > NOW: continue
        if d > 5: o['win'] = {k: max(1.0, round(x * random.uniform(.9, 1.12), 1)) if x else x for k, x in o['win'].items()}
        c.execute('INSERT INTO frame_odds VALUES(%s,%s,%s)', (r['id'], t.isoformat(), json.dumps(o)))
    for n, xs in r['hist'].items():
        for i, x in enumerate(xs): c.execute('INSERT OR IGNORE INTO frame_runs VALUES(%s,%s,%s,%s)', (n, x['d'] + str(i), x['d'], json.dumps(x)))
    c.commit(); clock[0] = post - timedelta(seconds=150)
    if clock[0] < NOW: f.fix([p], clock[0])
    if post + timedelta(minutes=12) < NOW: c.execute('UPDATE frame_races SET payload=%s WHERE race_id=%s', (json.dumps(full), r['id'])); c.commit()
    print(r['id'], r['post'], len(p['entries']))
clock[0] = NOW; s = f.score(); print('採点', len(s['rows']), len(s['axes']), flush=True)
exec((lambda s: s[s.index('class H('):])(open('frame/lab/shot/serve.py').read()))
