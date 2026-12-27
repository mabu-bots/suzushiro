# suzushiro

[English](README.md) | [日本語](README.ja.md)

A Discord bot combining omikuji (fortune slips), random daily content, and
point-based mini games with rankings and history.

Note: the bot's user-facing messages are in Japanese.

| Item           | Detail                                                                 |
| -------------- | ---------------------------------------------------------------------- |
| Version        | 2.1.2                                                                  |
| Implementation | TypeScript (Node.js >= 22.9.0 and < 27, discord.js 14, better-sqlite3) |
| Data           | SQLite `games.db` (WAL, schema version 3)                              |

## Features

- `/omikuji`: today's fortune (7 kinds, equal probability)
- `/random`: today's one-liner gacha (5% super rare)
- `/today`: today's something (5% ultra rare)
- `/game`: mini-game menu (not usable in DMs). Dice, coin toss,
  rock-paper-scissors, HIGH & LOW, slots, and extended games
  (Blackjack / Roulette / Quiz / number guessing)
- `/profile [user]`: points, games played, wins/losses, win rate
- `/ranking`: point ranking (top 10)
- `/frame`: returns the attached image composited into a picture frame
  (style = gold/wood/black/white/silver, shadow, title/author nameplate,
  8 MB limit; a long nameplate is shrunk and truncated with "…" to fit)
- `/game-points <user> <amount> <reason>`: point adjustment by an admin
  (Manage Guild permission; up to ±1,000,000, reason required)
- `/game-logs [user] [game]`: game history for admins (latest 20)
- `/game-stats`: game statistics for admins
- Presence is Playing, alternating every minute between "uptime <elapsed>"
  and the current time `HH:MM JST` (sent 200 ms before the minute boundary)
- Each command execution prints a one-line `[exec]` log to stdout (input
  text is not recorded)

Exact-match text commands are also available, but they are explicit opt-in
because they need a privileged intent (see below).

| Input                   | Command    |
| ----------------------- | ---------- |
| `!omikuji` / `おみくじ` | `/omikuji` |
| `random` / `ランダム`   | `/random`  |
| `today` / `今日`        | `/today`   |

## Games and points

New users start with 100 pt. Results that would take a balance negative on
a loss are rejected.

| Game                | Win | Loss | Draw | Notes                                               |
| ------------------- | --- | ---- | ---- | --------------------------------------------------- |
| Dice                | +10 | -5   | 0    | Roll 1-6 against the bot                            |
| Coin toss           | -   | -    | 0    | Result display only (treated as draw)               |
| Rock-paper-scissors | +15 | -5   | 0    |                                                     |
| HIGH & LOW          | +20 | -5   | 0    | Same number is a draw                               |
| Slots               | +15 | -5   | -    | Three of a kind is a +50 jackpot                    |
| Blackjack           | +25 | -10  | +5   | Dealer stands on 17 or more                         |
| Roulette            | +20 | -10  | -    | Guess red / black / green                           |
| Quiz                | +15 | -5   | -    | Four-choice quiz                                    |
| Number guessing     | +20 | -5   | -    | Guess 1-6 in up to 3 tries, with higher/lower hints |

## Quick start

```bash
npm ci
cp .env.example .env   # set DISCORD_TOKEN
npm run build
npm start
```

Starting without a token exits with a configuration error without connecting
to the network at all.

Development commands:

```bash
npm run typecheck       # type check
npm test                # build + all tests
npm run check           # types, boundaries, public scan, tests
npm run format:check    # formatting check
npm run db:check        # DB migration and integrity check (no token needed)
npm run db:backup       # same, with backup
```

## Required intents and permissions

- Default intents: `Guilds`, `GuildMessages`
- Only with `ENABLE_MESSAGE_CONTENT_INTENT=true` does the bot request the
  privileged **Message Content Intent**. To use text commands, also enable
  it in the Discord Developer Portal. When disabled (the default), text
  commands do not respond (slash commands work as usual).
- Bot permissions: View Channel, Send Messages, Embed Links. Admin commands
  (`/game-points` etc.) require the invoker to have the Manage Guild
  permission (checked both in the definition defaults and at runtime).
- Slash commands are registered globally (full replacement) at startup.

## Environment variables

| Variable                        | Required | Default     | Description                                                                                  |
| ------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------------- |
| `DISCORD_TOKEN`                 | Yes      | -           | Bot token. The bot will not start without it                                                 |
| `ENABLE_MESSAGE_CONTENT_INTENT` |          | `false`     | Opt-in privileged intent for text commands                                                   |
| `SUZUSHIRO_DISPLAY_NAME`        |          | `suzushiro` | Display name used in game titles etc.                                                        |
| `SUZUSHIRO_DATA_DIR`            |          | `./data`    | Directory for the DB and backups                                                             |
| `MABUSABA_DATA_DIR`             |          | -           | Legacy data directory name (`SUZUSHIRO_DATA_DIR` wins)                                       |
| `DB_BACKUP_ON_START`            |          | `true`      | Back up the DB on startup                                                                    |
| `DB_BACKUP_RETENTION`           |          | `10`        | Backup generations to keep (minimum 1)                                                       |
| `LOG_LEVEL`                     |          | `info`      | `debug` / `info` / `warn` / `error`                                                          |
| `DEFAULT_COMMAND_CHANNELS`      |          | (no limit)  | Allowed channel IDs for all commands (comma/space separated)                                 |
| `COMMAND_CHANNELS_<NAME>`       |          | -           | Per-command allowed channel IDs (e.g. `COMMAND_CHANNELS_GAME`, `COMMAND_CHANNELS_GAME_LOGS`) |

Unknown `SUZUSHIRO_*` / `COMMAND_CHANNELS_*` etc. variables produce a
warning log as suspected typos. Invalid boolean/number values cause a
startup error.

### Command channel restrictions

- Without a per-command setting, `DEFAULT_COMMAND_CHANNELS` applies; if
  neither is set (or empty), there is no restriction
- Writing `*` or `all` in a per-command setting overrides the default
  restriction and allows all channels
- Channel IDs that are not 17-20 digit numbers are ignored
- In threads, the command runs if the parent channel is allowed
- Slash commands and buttons caught by a restriction get an ephemeral
  notice; text commands are ignored. Buttons are judged by the `/game`
  setting

## Data and backups

- The DB is `<data dir>/games.db` (SQLite, WAL). Tables are `users` /
  `game_logs` / `schema_meta` (version 3)
- Migration runs at startup: backup → integrity check → add missing
  tables/columns (existing row counts unchanged) → record version →
  prune generations → integrity check
- Backups are generation-managed under `<data dir>/backups/<UTC time>/`

## Migrating from the previous implementation

Steps to migrate from the previous (JavaScript) implementation:

1. Stop the old process.
2. Align the data directory. The old default is `src/data`; the new default
   is `./data`. The DB **opens without conversion**, so either:
   - set `SUZUSHIRO_DATA_DIR=<old>/src/data` and keep using it, or
   - copy `games.db` (and `backups/`) into the new `./data/`.
3. To keep using text commands as before, set
   `ENABLE_MESSAGE_CONTENT_INTENT=true` (disabled by default).
4. To keep the old title display, set the old display name in
   `SUZUSHIRO_DISPLAY_NAME` (default is `suzushiro`).
5. `npm ci && npm run build && npm start`. Backup and migration run at
   startup, and slash commands are re-registered (definitions are identical
   to the previous implementation; only the `/game` description changes if
   you changed the display name).

Environment variable names (`DISCORD_TOKEN`, `DB_BACKUP_*`,
`SUZUSHIRO_DATA_DIR` / `MABUSABA_DATA_DIR`, `DEFAULT_COMMAND_CHANNELS`,
`COMMAND_CHANNELS_*`) carry over as-is. `.env` loading changed from dotenv
to Node's built-in `--env-file-if-exists=.env` (`npm start` and the pm2
template).

## Directory layout

```
src/
  index.ts            composition root (config -> migration -> wiring -> start)
  config/env.ts       environment parsing/validation (legacy fallbacks, typo warnings)
  platform/           logger, execLog, database (migration/backup), gameStore
  domain/             pure logic: games/ (9 kinds), content/, points, channelPolicy, presence
  discord/            the only layer using discord.js: app, content, presence, commands/, game/
tests/                node:test (domain, store, config, parity fixture comparison)
scripts/              check-boundaries.mjs / check-public.mjs / frame_image.py, etc.
deploy/               pm2 / systemd templates
docs/parity.md        parity checklist against the previous implementation
```

Layer dependency direction is enforced by `scripts/check-boundaries.mjs`
(discord → domain/platform/config, domain → platform/config,
platform → config).

## Deployment notes for `/frame`

- `/frame` was brought into this repository in v2.1.0. The compositing
  script `scripts/frame_image.py` and the nameplate fonts in
  `assets/fonts/` are bundled. **Redeploying by copying only `dist/` will
  break `/frame`**, so deploy `scripts/` and `assets/` together with it.
- Running it requires Python 3 (`python` on Windows, `python3` elsewhere)
  and Pillow.
- The script and font locations are resolved from the module location, so
  they do not depend on the working directory at startup.
- If you roll back to a pre-v2.1.0 version that only existed in a server
  deployment, or restore that old deployment itself, that version is not in
  this repository; restore it from a backup. The current version can be
  redeployed from this repository.

## Deployment

- pm2: `deploy/ecosystem.config.cjs`
- systemd: `deploy/suzushiro.service` (edit paths for your environment)
- Docker: a `Dockerfile` (node:24-slim, multi-stage, non-root; includes
  python3 + Pillow, `scripts/frame_image.py`, and `assets/` for `/frame`)
  and [compose.example.yaml](compose.example.yaml) are provided. Secrets are
  passed via `env_file` (never baked into the image), `data/` is
  bind-mounted to keep the SQLite database, and no ports are published

## Related documents

- Design: [DESIGN.md](DESIGN.md)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Parity notes: [docs/parity.md](docs/parity.md)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)
- Security: [SECURITY.md](SECURITY.md)

## License

MIT ([LICENSE](LICENSE)). `"private": true` in `package.json` is there to
prevent accidental publishing to npm.
