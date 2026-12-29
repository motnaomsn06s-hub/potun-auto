"""馬体重・増減・斤量が、いつ、どんな形で入っているか。12/29の朝の当日ファイルと、月次ファイルで数える"""
import sys, glob, collections, re
sys.path.insert(1, 'frame/lab'); sys.path.insert(1, '.')
import frame_feed as F, zipfile, io, csv, os, time
C = collections.Counter
p = 'wide/race.zip'; z = F.read_zip(open(p, 'rb').read(), p); i = zipfile.ZipFile(p).infolist()
print('文字 当日ファイル', [(x.filename, x.date_time) for x in i])
for r in sorted(z['races'].values(), key=lambda r: r['id']):
    es = list((r.get('entries') or {}).values()); print('文字', r['id'], r['post'], '頭', len(es), '体重あり', sum(1 for e in es if e['bw']), '増減', C(type(e['bwd']).__name__ + ':' + e['bwd'][:4] for e in es).most_common(3), '斤量', C(e['kg'] for e in es).most_common(4))
for p in sorted(glob.glob('wide/m-*.zip')):
    z = F.read_zip(open(p, 'rb').read(), p); es = [e for r in z['races'].values() for e in (r.get('entries') or {}).values()]
    print('文字', p, '頭', len(es), '体重なし', sum(1 for e in es if not e['bw']), '走った馬で体重なし', sum(1 for e in es if not e['bw'] and e['place']), '増減の形', C(re.sub(r'\d+', '9', e['bwd']) for e in es).most_common(8), '斤量の形', C(re.sub(r'\d', '9', e['kg']) for e in es).most_common(8), '性', C(e['sex'] for e in es).most_common(6))
