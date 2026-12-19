# Changelog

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
