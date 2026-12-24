# FRAME SCOPE（potun-auto）

南関4場（浦和・船橋・大井・川崎）専用。枠連と単勝のズレと、単勝の断層を見るスマホ向けアプリ。トップ画面が FRAME SCOPE、以前の地方版（全場）は `/potun` にそのまま残っている。

## 何を計算しているか
- **枠のズレ**（`frame/frame.mjs`）：単勝オッズから、2着以内に各枠が入る見込みを計算し、枠連（枠複）の売れ方と比べる。同じくらいの人気の枠のふつうのばらつきの1.3倍以上なら「売れすぎ」「不人気」。取消馬のいる枠（代用の票が残る）と、枠連の発売がないレースは判定しない
- **断層**（`frame/dansou.mjs`）：すぐ上の馬の約2倍以上＝赤い太線、1.5倍以上＝青い細線。0.1刻みの整数で比べ、小数の誤差で線が抜けないようにしている
- **荒れ具合**：7番人気までの断層が3本以上＝堅い、2本＝中荒れ、0〜1本＝荒れ。馬を選ぶ印ではない
- **判定**：発走2分前までのオッズだけを使う。南関で効くと確かめた買い方が出るまで、いつも「見送り（検証中）」

## データの取り方（`frame_feed.py`）
地方競馬公式の「データダウンロード」のZIPだけを使う。[公式の説明書](https://www.keiba.go.jp/pdf/manual/data_pdf_manual.pdf)は、プログラムでの取得をこの機能に限って認め、当日ファイルは2分に1回、月次は1日1回までとしている（2026-12-24確認）。前回の時刻をDBに残し、再起動しても125秒より短くしない。オッズは発走15分前・10分前と、6分半前から2分前まで。出馬表と結果は30分ごと。

DBは `frame_races` `frame_odds` `frame_state` の3つの表を足すだけ。以前の表は読み書きしない。元に戻すときは、このコミットを revert すればよい（足した表は残っていても害がない）。

## 検証のやり方（結果を見る前に決めたこと）
- 前半（2026年3〜9月）で見つかり、後半（10月以降）でも同じ向きで、95%の幅が0をまたがないものだけを「効いた」とする。係数は前半のオッズ同士の対応だけで作り、着順は使わない
- 調べるのは `frame/verify.mjs` の `TESTS` の8つだけ。8つ試すので、1つだけの合格は弱い証拠として扱う
- GitHub の Actions → `frame-verify` を手動で動かすと、公式の月次ZIPを1回ずつ（間を2分以上あけて）取り、結果を `frame-report` ブランチに置く。画面の「検証」に出る
- 中央競馬595レース（2026年10〜12月・発走2分前）での予備確認では、どれも確かな効き目はなかった。断層の本数だけは荒れ具合と同じ向きだった（4番人気以下が2頭以上：3本以上 26%→36%、2本 51%→52%、0〜1本 61%→58%）

## テスト
`python -m unittest test_frame_feed test_frame_pg`、`node test_frame.mjs`。サーバーなしで公式ZIPを自分で選んで使う1枚版は `node frame/scripts/build-single.mjs 出力先.html`。

---

# 以前の地方版：ODDS SCOPE NAR（`/potun`）

地方競馬（NAR）専用。発走15・10・5・4・3分前のオッズ（全6券種）を自動取得し、FINAL候補の検証・学習を行う。

## 自動で動くもの
| 処理 | 内容 |
|---|---|
| 全レース自動予約 | 公式「本日のレース情報」から当日・翌日の全場全レースを10分ごとに取り込み。発走時刻の変更に追従、公式の取止は予約を取消。ユーザーが取り消した予約は復活させない |
| オッズ取得 | 15/10/5/4/3分前。取得窓は `capture_timing.py`。窓を過ぎた取得は破棄し、後から補完しない |
| 結果・払戻 | 公式の着順と払戻金を保存（同着対応）。払戻公表前の暫定着順では確定しない（20分経っても払戻が出なければ着順のみ保存し後で補完） |
| 確定オッズ | 発走10分後以降に単勝・複勝の確定オッズを保存（3分前→確定の分析用） |
| 学習 | 結果確定で学習サンプル生成。再学習は30分に1回まとめて実行（Render FreeのCPU保護） |
| 常時起動 | GitHub Actions `keepalive`（8〜22時）。停止・取得漏れでジョブ失敗→メール通知 |
| バックアップ | GitHub Actions `db-backup`（毎日5:30）。AES-256暗号化して90日保管 |

## 診断・評価API
- `/api/capture-health?date=YYYY-MM-DD` … レースごとの5時点の成否と未取得理由、成功率、自動予約の状態
- `/api/capture-log?race_key=...` … 個別レースの詳細ログ
- `/api/roi` … 公式払戻ベースの回収率（FINAL上位3 vs 人気上位3、95%区間）と、3分前→確定の動き別成績
- `/api/learning` … 3着内率と学習状況

## バックアップの設定（1回だけ）
GitHub → Settings → Secrets and variables → Actions に次の2つを登録：
- `BACKUP_DATABASE_URL` … Render の PostgreSQL「External Database URL」
- `BACKUP_PASSPHRASE` … 任意の長い合言葉（復元に必要。紛失すると復元不可）

未設定の間はバックアップをスキップし、警告だけ出します。

### 復元
```
gpg -d odds-scope-YYYY-MM-DD.dump.gpg > db.dump
pg_restore --no-owner -d "$NEW_DATABASE_URL" db.dump
```

## Render Free の制約（保証できない点）
- 15分間アクセスがないと停止する。`keepalive` で防ぐが、Render 側の再起動・デプロイ中（約1分）は取得できない
- 開催中のデプロイは避ける
- Render 無料 PostgreSQL は作成30日で期限切れ（その14日後に削除）。DBの提供元と期限を確認すること

## テスト
```
python -m unittest test_reliability test_scheduler test_race3d test_capture_health test_results_parser test_auto_schedule_roi test_pg_integration
node test_ui.cjs
```
`test_pg_integration` は使い捨てDB（`ODDS_SCOPE_TEST_DB=1`）でのみ実行。`fixtures/` は公式ページ（2026-10-20）の抜粋。
