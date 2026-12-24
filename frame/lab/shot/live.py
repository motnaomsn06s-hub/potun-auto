"""作業中の版を、発走前と発走後の時刻で動かす（12/23などの実データ、確定オッズを15・10・5分前の盤面とみなす）"""
import sys, json; app = sys.argv[3]; sys.argv[1] = '0'
src = open('frame/lab/shot/serve.py').read(); src = src[:src.index('keep=L()')]; exec(src)
import os; from datetime import timedelta; T = lambda h, m, s=0: datetime(2026, 12, 23, h, m, s, tzinfo=F.JST); clock = [T(14, 17, 15)]; stage = os.environ['STAGE']
keep = L(); f = F.Frame(L, lambda k: (k, ''), lambda: clock[0], lambda: R['model'], start='2026-12-23'); f.init(); c = L()
for r in day:
    p = {k: v for k, v in r.items() if k not in ('snaps', 'hist')}; res = {k: p.pop(k) for k in ('pay', 'pays', 'winPay', 'wakuPay', 'corner', 'corners') if k in p}; p['post'] = '14:20'; full = json.loads(json.dumps({**p, **res})); [e.update(place=None, time='', last3f=None) for e in p['entries'].values()]
    c.execute('INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)', (r['id'], '2026-12-23', json.dumps(p), None, ''))
    for m, k in ((15, 1.2), (10, 1.1), (5, 1)):
        o = json.loads(json.dumps(r['snaps'][-1]['odds'])); w = next(iter(o['win'])); o['win'][w] = round(o['win'][w] * k, 1); c.execute('INSERT INTO frame_odds VALUES(%s,%s,%s)', (r['id'], T(14, 20 - m).isoformat(), json.dumps(o)))
    for n, xs in r['hist'].items():
        for i, x in enumerate(xs): c.execute('INSERT OR IGNORE INTO frame_runs VALUES(%s,%s,%s,%s)', (n, x['d'] + str(i), x['d'], json.dumps(x)))
    r['full'] = full
c.commit(); print('固定', len(f.fix([json.loads(x['payload']) for x in c.execute('SELECT payload FROM frame_races').fetchall()], clock[0])))
if stage == 'after':
    clock[0] = T(15, 30)
    for r in day: c.execute('UPDATE frame_races SET payload=%s WHERE race_id=%s', (json.dumps(r['full']), r['id']))
    c.commit(); s = f.score(); print('採点', len(s['rows']), '軸馬', len(s['axes']), '待ち', s['wait'], flush=True)
exec((lambda s: s[s.index('class H('):])(open('frame/lab/shot/serve.py').read()))
