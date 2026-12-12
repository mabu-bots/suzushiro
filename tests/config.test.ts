import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, parseConfig } from "../src/config/env.js";

test("config defaults: data dir, backup on, intent opt-in off", () => {
  const config = parseConfig({}, { cwd: "/srv/bot" });
  assert.equal(config.token, null);
  assert.equal(config.dataDir, "/srv/bot/data");
  assert.equal(config.backupOnStart, true);
  assert.equal(config.backupRetention, 10);
  assert.equal(config.displayName, "suzushiro");
  assert.equal(config.enableMessageContentIntent, false);
  assert.equal(config.logLevel, "info");
  assert.deepEqual(config.warnings, []);
});

test("config: legacy MABUSABA_DATA_DIR still works, SUZUSHIRO_ wins", () => {
  assert.equal(
    parseConfig({ MABUSABA_DATA_DIR: "/old/data" }).dataDir,
    "/old/data",
  );
  assert.equal(
    parseConfig({
      MABUSABA_DATA_DIR: "/old/data",
      SUZUSHIRO_DATA_DIR: "/new/data",
    }).dataDir,
    "/new/data",
  );
});

test("config: token required only when asked, with the original message", () => {
  assert.throws(
    () => parseConfig({}, { requireToken: true }),
    (error: unknown) =>
      error instanceof ConfigError &&
      /DISCORD_TOKEN が環境変数に設定されていません/.test(error.message),
  );
  assert.equal(
    parseConfig({ DISCORD_TOKEN: " dummy " }, { requireToken: true }).token,
    "dummy",
  );
});

test("config: invalid boolean / retention / log level fail fast", () => {
  assert.throws(
    () => parseConfig({ DB_BACKUP_ON_START: "maybe" }),
    /DB_BACKUP_ON_START must be a boolean/,
  );
  assert.throws(
    () => parseConfig({ DB_BACKUP_RETENTION: "0" }),
    /DB_BACKUP_RETENTION/,
  );
  assert.throws(
    () => parseConfig({ DB_BACKUP_RETENTION: "abc" }),
    /DB_BACKUP_RETENTION/,
  );
  assert.throws(() => parseConfig({ LOG_LEVEL: "verbose" }), /LOG_LEVEL/);
  assert.equal(
    parseConfig({ DB_BACKUP_ON_START: "false" }).backupOnStart,
    false,
  );
  assert.equal(parseConfig({ LOG_LEVEL: "DEBUG" }).logLevel, "debug");
});

test("config: unknown watched keys warn as possible typos", () => {
  const config = parseConfig({
    SUZUSHIRO_DATA_DRI: "/typo",
    COMMAND_CHANNELS_GAMES: "111111111111111111",
    UNRELATED_KEY: "x",
  });
  assert.equal(config.warnings.length, 2);
  assert.match(config.warnings[0]!, /SUZUSHIRO_DATA_DRI/);
  assert.match(config.warnings[1]!, /COMMAND_CHANNELS_GAMES/);
});

test("config: channel policy env is passed through", () => {
  const config = parseConfig({
    DEFAULT_COMMAND_CHANNELS: "111111111111111111",
    COMMAND_CHANNELS_GAME: "222222222222222222",
  });
  assert.equal(
    config.channelPolicyEnv.DEFAULT_COMMAND_CHANNELS,
    "111111111111111111",
  );
  assert.equal(
    config.channelPolicyEnv.COMMAND_CHANNELS_GAME,
    "222222222222222222",
  );
});
