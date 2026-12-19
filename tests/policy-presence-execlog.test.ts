import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildChannelRestrictionMessage,
  commandKey,
  getAllowedChannelIds,
  isCommandAllowedInChannel,
  parseChannelIds,
} from "../src/domain/channelPolicy.js";
import {
  formatElapsedMinutes,
  nextPresenceSend,
  presenceCycleText,
} from "../src/domain/presence.js";
import { formatExecLog } from "../src/platform/execLog.js";

// ------------------------------------------------------------
// Ported from the previous integration verification script
// (scripts/verify-game-integration.js), with obviously fake channel IDs.
// ------------------------------------------------------------
const policyEnv = {
  DEFAULT_COMMAND_CHANNELS: "111111111111111111, 222222222222222222",
  COMMAND_CHANNELS_GAME: "333333333333333333",
  COMMAND_CHANNELS_GAME_LOGS: "444444444444444444 555555555555555555",
};

test("channel policy: env key derivation and ID parsing", () => {
  assert.equal(commandKey("game-logs"), "COMMAND_CHANNELS_GAME_LOGS");
  assert.equal(commandKey("game"), "COMMAND_CHANNELS_GAME");
  assert.deepEqual(parseChannelIds("123, abc 123"), []);
  assert.deepEqual(parseChannelIds("111111111111111111,111111111111111111 222222222222222222"), [
    "111111111111111111",
    "222222222222222222",
  ]);
  assert.deepEqual(parseChannelIds(undefined), []);
});

test("channel policy: specific setting wins over the default", () => {
  assert.deepEqual(getAllowedChannelIds("game", policyEnv), ["333333333333333333"]);
  assert.deepEqual(getAllowedChannelIds("ranking", policyEnv), [
    "111111111111111111",
    "222222222222222222",
  ]);
  assert.equal(getAllowedChannelIds("profile", {}), null);
  assert.equal(getAllowedChannelIds("profile", { DEFAULT_COMMAND_CHANNELS: "  " }), null);
});

test("channel policy: allow/deny including thread parents", () => {
  assert.equal(isCommandAllowedInChannel("game", "333333333333333333", null, policyEnv), true);
  assert.equal(isCommandAllowedInChannel("game", "111111111111111111", null, policyEnv), false);
  assert.equal(isCommandAllowedInChannel("ranking", "222222222222222222", null, policyEnv), true);
  assert.equal(isCommandAllowedInChannel("profile", "333333333333333333", null, {}), true);
  // ------------------------------------------------------------
  // Thread execution: the thread ID itself is not listed, but its
  // parent channel is.
  // ------------------------------------------------------------
  assert.equal(
    isCommandAllowedInChannel("game", "999999999999999999", "333333333333333333", policyEnv),
    true,
  );
  assert.equal(
    isCommandAllowedInChannel("game", "999999999999999999", "111111111111111111", policyEnv),
    false,
  );
});

test("channel policy: restriction message mentions allowed channels", () => {
  assert.match(buildChannelRestrictionMessage("game-logs", policyEnv), /<#444444444444444444>/);
  assert.match(
    buildChannelRestrictionMessage("game", {
      COMMAND_CHANNELS_GAME: "not-an-id",
    }),
    /管理者に許可チャンネルの設定を確認してください/,
  );
});

test("exec log format: success and error lines", () => {
  const fixedNow = new Date("2026-11-23T00:00:00.000Z");
  assert.equal(
    formatExecLog({
      cmd: "omikuji",
      route: "prefix",
      guild: "g1",
      channel: "c1",
      user: "u1",
      result: "ok",
      now: fixedNow,
    }),
    "[exec] 2026-11-23T00:00:00.000Z cmd=omikuji route=prefix guild=g1 channel=c1 user=u1 result=ok",
  );
  assert.equal(
    formatExecLog({
      cmd: "game",
      route: "slash",
      guild: null,
      channel: "c1",
      user: "u1",
      result: "error",
      error: new Error("失敗しました\n詳細は2行目"),
      now: fixedNow,
    }),
    '[exec] 2026-11-23T00:00:00.000Z cmd=game route=slash guild=- channel=c1 user=u1 result=error error="失敗しました"',
  );
});

test("presence: elapsed formatting and minute-parity text", () => {
  assert.equal(formatElapsedMinutes(0), "0分");
  assert.equal(formatElapsedMinutes(26 * 60000), "26分");
  assert.equal(formatElapsedMinutes(86 * 60000), "1時間26分");
  assert.equal(formatElapsedMinutes(60 * 60000), "1時間00分");
  const evenMinute = new Date("2026-11-28T00:00:00.000Z");
  assert.equal(presenceCycleText("bot", evenMinute.getTime(), evenMinute), "bot | 起動して 0分");
  const oddMinute = new Date(evenMinute.getTime() + 60000);
  assert.equal(
    presenceCycleText("bot", evenMinute.getTime(), oddMinute),
    "bot | 現在時刻 09:01 JST",
  );
});

test("presence: next send skips a boundary whose lead has passed", () => {
  const evenMinute = new Date("2026-11-28T00:00:00.000Z").getTime();
  const schedule = nextPresenceSend(evenMinute + 59950);
  assert.equal(schedule.boundary, evenMinute + 120000);
  assert.equal(schedule.sendAt, schedule.boundary - 200);
  const normal = nextPresenceSend(evenMinute + 30000);
  assert.equal(normal.boundary, evenMinute + 60000);
  assert.equal(normal.sendAt, normal.boundary - 200);
});
