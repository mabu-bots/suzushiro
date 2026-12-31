# DESIGN — suzushiro redesign

[English](DESIGN.en.md) | [日本語](DESIGN.md)

## Summary

TypeScript rewrite of the JavaScript production bot, preserving
commands, games, point payouts, Japanese strings, environment variable
names, and the SQLite data format. The previous server-specific
display name and the privileged Message Content intent became explicit
configuration (`SUZUSHIRO_DISPLAY_NAME`,
`ENABLE_MESSAGE_CONTENT_INTENT`) so the repository is publishable and
safe by default.

## Layers

- `src/config/` — env parsing/validation, legacy fallbacks
  (`MABUSABA_DATA_DIR`), typo warnings for watched prefixes.
- `src/platform/` — logger (`LOG_LEVEL`), exec log, DB migration and
  backup, `GameStore`. No discord.js.
- `src/domain/` — pure logic: 9 games (injectable RNG), content
  catalogs, point table, channel policy, presence text, game service.
  No discord.js types.
- `src/discord/` — the only layer importing discord.js: client wiring,
  command handlers, game menu/collector, extended-game sessions,
  presence cycle driver.
- `src/index.ts` — composition root only.

`scripts/check-boundaries.mjs` enforces the dependency direction and
the discord.js confinement; `scripts/check-public.mjs` scans for
secrets, snowflake-like IDs, private IPs, infrastructure names, and
the previous server name outside the parity fixture (including
`--history` mode in CI).

## Decisions

1. **Existing DB opens unconverted.** Schema, table/column names,
   schema version 3, WAL mode, backup layout and migration order are
   identical. Only the default directory moved (`src/data` -> `./data`)
   with an env override for in-place use.
2. **Privileged intent opt-in.** Prefix commands need Message Content;
   it is requested only with `ENABLE_MESSAGE_CONTENT_INTENT=true`.
   Slash commands work without it.
3. **Display name configurable.** Titles/descriptions that embedded
   the server name now use `SUZUSHIRO_DISPLAY_NAME`; setting it to the
   old name reproduces the old strings exactly (the parity test proves
   this against the extracted fixture).
4. **Deterministic domain tests.** Games take an injectable RNG, so
   the previously untested game logic is covered exactly; the old
   integration verification script's assertions were ported to
   `node:test` suites.
5. **No dotenv.** Node's `--env-file-if-exists=.env` covers `npm
   start` and the pm2 template; systemd uses `EnvironmentFile=`.
6. **Fail-fast config.** Invalid booleans/retention/log level abort
   startup with an actionable message; unknown watched keys warn.
7. **Graceful shutdown** on SIGINT/SIGTERM (presence timer stop,
   client destroy, DB close), plus the existing unhandled-rejection
   guard.
