import sys,json,io,sqlite3,threading,re,urllib.parse
sys.path.insert(0,sys.argv[3])
import frame_feed as F
from datetime import datetime
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
fill=sys.argv[1]=='1'; port=int(sys.argv[2]); day=json.load(open('/tmp/day.json')); R=json.load(open('/tmp/report.json'))
class L:
    def __init__(s): s.c=sqlite3.connect(f'file:s{port}?mode=memory&cache=shared',uri=True); s.c.row_factory=sqlite3.Row
    def execute(s,q,p=()): return s.c.execute(q.replace('%s','?').replace(' FOR UPDATE',''),p)
    def commit(s): s.c.commit()
    def close(s): s.c.close()
keep=L(); now=datetime(2026,12,26 if fill else 25,9,0,tzinfo=F.JST)
f=F.Frame(L,lambda k:(k,''),lambda:now,lambda:R['model']); f.init()
c=L()
for r in day:
    p={k:v for k,v in r.items() if k not in('snaps','hist','pays','corners')}
    c.execute('INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)',(r['id'],r['date'],json.dumps(p,ensure_ascii=False),None,''))
    for n,xs in r['hist'].items():
        for i,x in enumerate(xs): c.execute('INSERT OR IGNORE INTO frame_runs VALUES(%s,%s,%s,%s)',(n,x['d']+str(i),x['d'],json.dumps(x,ensure_ascii=False)))
c.commit()
if fill:
    def rz(data,name='',days=None):
        k=data.startswith('final'); return {'races':{r['id']:({'id':r['id'],'odds':r['snaps'][-1]['odds']} if k else {a:b for a,b in r.items() if a not in('snaps','hist')}) for r in day}}
    F.read_zip=rz; print(f.lacking(now)); print(f.final('odds','2026-12',['2026-12-23'],now),f.final('race','2026-12',['2026-12-23'],now),f.lacking(now),flush=True)
class H(BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def do_GET(s):
        u=urllib.parse.urlparse(s.path); q=dict(urllib.parse.parse_qsl(u.query)); P=sys.argv[3]+'/frame/'
        j=None
        if u.path=='/': b=open(P+'index.html','rb').read(); t='text/html; charset=utf-8'
        elif u.path=='/api/test/scratch':
            d=L(); x=json.loads(d.execute('SELECT payload FROM frame_races WHERE race_id=%s',(q['id'],)).fetchone()['payload']); next(iter(x['entries'].values()))['out']='取消'; d.execute('UPDATE frame_races SET payload=%s WHERE race_id=%s',(json.dumps(x),q['id'])); d.commit(); d.close(); j={'ok':True}
        elif u.path.startswith('/frame/sim/'):
            b=open(P+'sim/'+u.path.rsplit('/',1)[1],'rb').read(); m=re.match(r'bytes=(\d+)-(\d*)',s.headers.get('Range') or ''); n=len(b); x=int(m[1]) if m else 0; y=int(m[2]) if m and m[2] else n-1; s.send_response(206 if m else 200); print('文字 動画の読み込み',s.headers.get('Range'),flush=True)
            if m: s.send_header('Content-Range',f'bytes {x}-{y}/{n}')
            s.send_header('Accept-Ranges','bytes'); s.send_header('Content-Type','video/mp4' if u.path.endswith('mp4') else 'image/jpeg'); s.send_header('Content-Length',str(y-x+1)); s.end_headers()
            try: s.wfile.write(b[x:y+1])
            except OSError: pass
            return
        elif u.path=='/api/frame/day': j=f.day(q.get('date'))
        elif u.path=='/api/frame/form': j=f.form(q['id'])
        elif u.path=='/api/frame/score': j=f.score()
        elif u.path=='/api/frame/report': j={'ok':True,'report':R}
        else:
            try: b=open(P+re.sub(r'^/frame/(v-0/)?','',u.path),'rb').read()
            except Exception: s.send_response(404); s.end_headers(); return
            t='text/css' if u.path.endswith('css') else 'text/javascript' if u.path.endswith('js') else 'application/octet-stream'
        if j is not None: b=json.dumps(j,ensure_ascii=False).encode(); t='application/json'
        s.send_response(200); s.send_header('Content-Type',t); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
ThreadingHTTPServer(('127.0.0.1',port),H).serve_forever()
