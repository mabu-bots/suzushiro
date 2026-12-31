# Parity checklist — suzushiro

[English](parity.en.md) | [日本語](parity.md)

Baseline: the production copy (JavaScript implementation, v1.0.0).
Command definitions and the point table were extracted mechanically
from that copy into `tests/fixtures/commands.json` and are compared
exactly by `tests/parity.test.ts`.

## Slash commands (9)

| Command | Options / permissions | Verified by |
| --- | --- | --- |
| `/omikuji` | none | fixture exact match |
| `/random` | none | fixture exact match |
| `/today` | none | fixture exact match |
| `/game` | DM disabled | fixture exact match (display name recovered from fixture) |
| `/profile` | optional `user` | fixture exact match |
| `/ranking` | none | fixture exact match |
| `/game-points` | Manage Guild default; required `user`, `amount` (-1,000,000..1,000,000), `reason` (<=200) | fixture exact match + runtime permission re-check preserved |
| `/game-logs` | Manage Guild default; optional `user`, `game` (10 choices) | fixture exact match |
| `/game-stats` | Manage Guild default | fixture exact match |

Registration is still a global overwrite (PUT) on ready, with the same
log lines.

## Text commands (3 commands, 6 exact-match aliases)

`!omikuji` / `おみくじ`, `random` / `ランダム`, `today` / `今日` —
alias map compared in `tests/parity.test.ts`. Change: they now require
the explicit opt-in `ENABLE_MESSAGE_CONTENT_INTENT=true` (privileged
intent safe default). With it set, behavior (including silent ignore
outside allowed channels and `[exec] route=prefix` logging) is the
same as before.

## Games (9) and points

Dice, coin, rock-paper-scissors, HIGH & LOW, slots (+jackpot),
Blackjack, Roulette, Quiz, number guess. Point table compared exactly
against the fixture; every game's outcome logic is covered by
deterministic-RNG tests in `tests/games.test.ts` (full RPS matrix,
roulette color for all 37 numbers, blackjack ace handling and dealer
rule, slots jackpot/pair/lose, quiz/number-guess ranges). Menu and
extended-game button IDs, labels, embeds, 120-second collector/session
timeouts, owner-only button checks, and Japanese strings are carried
over unchanged, except the server display name in titles, which is now
`SUZUSHIRO_DISPLAY_NAME` (default `suzushiro`).

## Content

Omikuji (7 fortunes x 6 fields), random messages (10 + 5 rare, 5%),
today contents (10 + 3 rare, 5%) are copied verbatim; counts, result
names and the 5% boundary are tested in `tests/points-content.test.ts`.

## Data format

`games.db` schema is unchanged (`users`, `game_logs`, `schema_meta`
version 3, WAL, same indexes and SQL). An existing database opens
unconverted; startup migration (backup -> integrity -> additive
columns -> row-count check -> prune -> integrity) is preserved and
tested, including a legacy subset-schema database with rows. One
robustness fix: adding a missing timestamp column now uses
`DEFAULT 0` in the `ALTER TABLE` because SQLite rejects non-constant
defaults there (fresh tables keep `DEFAULT (unixepoch())`); previously
such a migration would have failed outright. Log queries gained an
`id DESC` tiebreaker after `created_at DESC` so same-second entries
have a deterministic newest-first order.

Default data directory changed from `src/data` to `./data`; set
`SUZUSHIRO_DATA_DIR` (or the legacy `MABUSABA_DATA_DIR`) to the old
directory to keep using it in place. See README migration section.

## Automatic behavior

- Presence cycle: same texts, minute parity, 200 ms lead send
  (`tests/policy-presence-execlog.test.ts`). The cycle state is now
  per-process-start instead of module-global; it is started once on
  ready, as before.
- Channel policy: same env names, parsing, thread-parent rule and
  restriction message (ported tests).
- Exec log: same `[exec]` line format (ported tests).
- Channel-restricted slash commands still log `result=ok`.

## Intentional differences

1. JavaScript/CommonJS -> TypeScript/ESM, layered structure
   (config/platform/domain/discord), giant `game.js` split into
   menu/extended/command modules.
2. Privileged Message Content intent is opt-in (above).
3. Server display name is configurable; default is generic.
4. `LOG_LEVEL` is now actually honored; unknown watched env keys warn;
   invalid boolean/retention values fail fast instead of being
   silently coerced.
5. Graceful SIGINT/SIGTERM shutdown (client destroy + DB close) added.
6. dotenv dependency dropped in favor of `--env-file-if-exists=.env`.
7. The previously defined-but-unused `startExtendedGame` entry point
   was removed (dead code; the button path is unchanged).
8. `.bak-*` files from the production copy are not carried over.
9. `ephemeral: true` replies migrated to `MessageFlags.Ephemeral`
   (same user-visible behavior).
