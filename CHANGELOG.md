# Changelog

## [Unreleased]

- ドキュメントを日本語正本へ統一した: `CONTRIBUTING.md`・`SECURITY.md`・`DESIGN.md`・`docs/parity.md` は日本語版を正本ファイル名、英語版を `.en.md` とし、言語切替・参照リンクを更新した（旧 `.ja.md` は廃止）。英語のみだった `DESIGN.md`・`docs/parity.md` は日本語訳を新規作成した

- READMEを日本語正本へ統一した: 日本語版を `README.md`、英語版を `README.en.md` とし、言語切替リンクを更新した（旧 `README.ja.md` は廃止）

- `/frame` の銘板が長い場合（title 60字＋author 40字など）に額縁からはみ出して左右が切れる不具合を修正: 文字を縮小し、それでも収まらなければ末尾を「…」で省略して額縁幅の92%以内に収める。合成スクリプトのテスト（Python / Pillow、4件）を追加し、CIに frame-image ジョブを追加。バージョンを 2.1.2 へ

- エラー文面を改善: 未対応コマンドは無応答にせず理由を本人だけに伝え、コマンド／ゲームのエラーは次にどうすればよいか（再試行、`/profile` でのポイント確認、管理者への伝え方）を示すようにした。ポイント不足など利用者が直せる理由はそのまま伝え、内部エラーの詳細は出さない。`/frame` の形式・サイズエラーは受け取った形式と実際のサイズを示す。バージョンを 2.1.1 へ。本番再配置済み

- 依存関係の安定化機構を追加: CIで `npm run audit`（`npm audit --audit-level=high`）によりロックファイルの依存を監査し、Dependabotは週次でminor/patchをグループ化・majorは個別PRとし、更新・戻し手順をCONTRIBUTINGへ明記した

- イシューフォーム・PRテンプレートの表記を英日併記の統一形へそろえた。あわせて空イシューを無効化した（リポジトリ固有項目は保持）

- イシュー・プルリクエスト運用を全リポジトリ共通の形へ統一した（小さい話題ごとにイシューを一つ作成し、節目ごとにメモコメントを残す。イシューテンプレート3種、PRテンプレート、ラベル体系、CONTRIBUTINGの明記）。

- バージョン管理を全リポジトリ共通の形へ統一した（SemVer、GPG署名タグ `vX.Y.Z`、CHANGELOGの `[Unreleased]` 運用、タグ起点のReleaseワークフローでのタグ・版表記一致検証）。

### 修正

- ドキュメントを英日二本立てにした: `README.md`（英語）/ `README.ja.md`（日本語）、`CONTRIBUTING.ja.md`、`SECURITY.ja.md` を追加し、各冒頭に言語切替リンクを付けた。あわせて CONTRIBUTING の署名表記（SSH→GPG）と README の `private: true` の説明を実態へ是正した

- CI: Node 22 / 24 / 26（Ubuntu）と Node 24（Windows）のマトリクスで検証するよう変更。あわせて境界チェックと公開スキャン（`check:boundaries` / `check:public`）を CI で実行するよう追加（従来は未実行だった）。
- `engines.node` を実態に合わせて `>=22 <27` から `>=22.9.0 <27` へ是正（起動スクリプトの `--env-file-if-exists` が Node 22.9.0 からのため）。
- テスト実行をシェルの glob から再帰走査スクリプトへ変更し、サブディレクトリ配下のテストも全件実行・0 件なら失敗する形にした（Windows でも動く）。ビルド前に `dist/` を消し、削除・改名された旧成果物が残って実行される抜け穴を塞いだ。
- 公開スキャンの検出値をログへ再掲しないよう変更し、走査対象の拡張子に Python / PowerShell 等を追加。
- テストのパス期待値と一時ディレクトリの後始末順序を Windows でも通る形へ修正（CI の Windows ジョブで発覚）。
- `/frame`: 合成スクリプトとフォントの場所を起動時の作業ディレクトリではなくモジュール位置から解決するよう変更（Windows では `python` を使う）。README に配置注意（`scripts/` と `assets/` の同梱配置、Python 3 + Pillow が必要、旧配置の復元はバックアップから）を明記。

## v2.1.0（2026-12-24）

- 本番反映: 済み（`/frame` を含め本番で稼働中。今回、本番配置にのみあった `/frame` をこのリポジトリへ取り込んだ。コメント形式などの整形差分があるため、この版のコードそのものの本番再配置は未実施。このRelease作成自体は本番変更ではない）
- 実機確認: 本番稼働で確認済み（このタグ付けに伴う新規の実機確認は未実施）

### 追加

- `/frame`: 添付画像（PNG / JPEG / WebP / GIF、8MB上限）を額縁に入れた合成画像を返す。style は金・木・黒・白・銀、shadow で壁のドロップシャドウと内側陰影、title / author で銘板表示。合成は `scripts/frame_image.py`（Python / Pillow、外部APIなし）が行い、銘板用フォント（Noto Sans JP、SIL Open Font License 1.1）を `assets/fonts/` に同梱する。実行には python3 と Pillow が必要。
- チャンネル制限: コマンド別設定に `*` または `all` を書くと、既定の制限を上書きして全チャンネルで実行できる。
- 成果物はソースの自動添付のみ（配布用バイナリは含まない）。

## v2.0.0 - 2026-12-12

First release of the redesigned implementation. Commands, user-facing
strings, and data formats preserve parity with the previous release,
while the internal structure and safe defaults were rebuilt.

### Changed

- Rewritten in TypeScript (ESM, Node.js 22+) with a layered structure
  (config/platform/domain/discord); commands, games, payouts, strings,
  env names, and the `games.db` format are preserved.
- Message Content intent (text commands) is now an explicit opt-in via
  `ENABLE_MESSAGE_CONTENT_INTENT=true`.
- Server display name in titles is configurable via
  `SUZUSHIRO_DISPLAY_NAME` (default `suzushiro`).
- Default data directory is `./data` (was `src/data`); set
  `SUZUSHIRO_DATA_DIR` to keep using an existing directory in place.
- `LOG_LEVEL` is honored; invalid config values fail fast; unknown
  watched env keys warn.
- dotenv replaced by Node's `--env-file-if-exists=.env`.

### Added

- Test suite (`node:test`) covering all 9 games, points, content,
  channel policy, presence, exec log, config, the SQLite store and
  migration, and exact command-definition parity against a fixture
  extracted from the previous implementation.
- Import-boundary and public-readiness checks, CI, Dependabot,
  pm2/systemd deploy templates, `docs/parity.md`.
- Graceful SIGINT/SIGTERM shutdown.

## v1.0.0 (previous JavaScript implementation)

- Omikuji/random/today content, 9 point-based mini games with ranking,
  profile, admin point adjustment, audit logs and stats; SQLite
  storage with startup migration and generational backups; presence
  cycle; per-command channel allowlists; `[exec]` execution log.
