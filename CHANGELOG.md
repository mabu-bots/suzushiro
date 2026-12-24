# Changelog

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
