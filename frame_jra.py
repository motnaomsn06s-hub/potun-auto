"""中央での近走を、公開のリポジトリに中身を出さずに受け取る。

置き場所は公開の枝 frame-jra-data の runs.bin。中身は、このサーバーだけが持つ鍵でしか開かない（X25519 で鍵を合わせ、SHAKE-256 で隠し、
HMAC-SHA256 で書き換えを見つける。標準の機能だけで書いた）。鍵は最初の1回だけ作って frame_state に置き、外へ出すのは相手側の鍵（公開してよいほう）だけ。
使うのは能力値の画面だけで、指数・軸馬・優勢の計算には入らない。
"""
import gzip
import hashlib
import hmac
import io
import json
import os
from datetime import datetime, timedelta

URL = "https://raw.githubusercontent.com/motnaomsn06s-hub/potun-auto/frame-jra-data/runs.bin"
MAGIC, P, EVERY = b"FJ1", 2 ** 255 - 19, 3600


def x25519(k, u=b"\x09" + bytes(31)):
    """RFC 7748 の計算そのもの"""
    k = bytearray(k); k[0] &= 248; k[31] = k[31] & 127 | 64; k = int.from_bytes(k, "little"); x1 = int.from_bytes(u, "little") & (1 << 255) - 1
    x2, z2, x3, z3, swap = 1, 0, x1, 1, 0
    for t in range(254, -1, -1):
        b = k >> t & 1
        if swap ^ b: x2, x3, z2, z3 = x3, x2, z3, z2
        swap = b; A, B = x2 + z2, x2 - z2; AA, BB = A * A % P, B * B % P; E = AA - BB; DA, CB = (x3 - z3) * A % P, (x3 + z3) * B % P
        x3, z3 = (DA + CB) ** 2 % P, x1 * (DA - CB) ** 2 % P; x2, z2 = AA * BB % P, E * (AA + 121665 * E) % P
    if swap: x2, z2 = x3, z3
    return (x2 * pow(z2, P - 2, P) % P).to_bytes(32, "little")


def _keys(shared, eph, pub): s = hashlib.sha256(MAGIC + shared + eph + pub).digest(); return hashlib.sha256(b"enc" + s).digest(), hashlib.sha256(b"mac" + s).digest()
def _mask(key, data): return (int.from_bytes(data, "big") ^ int.from_bytes(hashlib.shake_256(key).digest(len(data)), "big")).to_bytes(len(data), "big")


def seal(data, pub):
    """開く側の公開の鍵で閉じる（データを用意する側と試験で使う）"""
    e = os.urandom(32); eph = x25519(e); enc, mac = _keys(x25519(e, pub), eph, pub); ct = _mask(enc, data)
    return MAGIC + eph + hmac.new(mac, ct, hashlib.sha256).digest() + ct


def unseal(blob, priv):
    if blob[:3] != MAGIC or len(blob) < 68: raise ValueError("中央の近走の形が違います")
    eph, tag, ct = blob[3:35], blob[35:67], blob[67:]; enc, mac = _keys(x25519(priv, eph), eph, x25519(priv))
    if not hmac.compare_digest(tag, hmac.new(mac, ct, hashlib.sha256).digest()): raise ValueError("中央の近走を開けません")
    return _mask(enc, ct)


def download(tag):
    """(中身, 印)。前と同じなら中身は None"""
    import requests
    r = requests.get(URL, headers={"If-None-Match": tag} if tag else {}, timeout=(5, 40))
    if r.status_code in (304, 404): return None, tag
    r.raise_for_status()
    if len(r.content) > 20_000_000: raise ValueError("中央の近走が大きすぎます")
    return r.content, r.headers.get("ETag", "")


def private(c, state, put):
    """このサーバーの鍵。なければ作る（同時に作っても、先に入ったほうを使う）"""
    if not state.get("jra_key"):
        c.execute("INSERT INTO frame_state(k,v) VALUES(%s,%s) ON CONFLICT(k) DO NOTHING", ("jra_key", os.urandom(32).hex())); c.commit()
        state["jra_key"] = c.execute("SELECT v FROM frame_state WHERE k=%s", ("jra_key",)).fetchone()["v"]
    return bytes.fromhex(state["jra_key"])


def due(now, posts, state):
    """1時間に1回。まだ1度も入っていないうちは5分に1回。オッズを取る時間帯（発走の20分前から）は避ける"""
    if any(-1 <= (t - now).total_seconds() / 60 <= 20 for t in posts): return False
    last = state.get("jra_try"); return not last or now - datetime.fromisoformat(last) >= timedelta(seconds=EVERY if state.get("jra_ok") else 300)


def rows(data):
    """1行＝1頭 [馬名, 生まれた年, [近走…]]"""
    with gzip.open(io.BytesIO(data), "rt", encoding="utf-8") as f:
        for line in f:
            n, born, runs = json.loads(line); yield n, born, json.dumps(runs, ensure_ascii=False, separators=(",", ":"))
