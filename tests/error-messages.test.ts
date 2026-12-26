import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCommandErrorMessage,
  buildGameErrorMessage,
  buildUnknownCommandMessage,
} from "../src/domain/errorMessages.js";

// 🧪 テスト: 利用者向けエラー文面

test("command error names the command and the next step, without internal details", () => {
  const value = buildCommandErrorMessage("game", new Error("DB path /secret/x failed"));
  assert.match(value, /\/game/);
  assert.match(value, /もう一度お試しください/);
  assert.doesNotMatch(value, /secret/);
});

test("insufficient points is explained with a way to check the balance", () => {
  const error = new Error("ポイントが不足しているため、このゲームを実行できません。");
  assert.match(buildCommandErrorMessage("game", error), /ポイントが不足/);
  assert.match(buildGameErrorMessage(error), /\/profile/);
});

test("game error tells the user how to verify points after a failure", () => {
  const value = buildGameErrorMessage(new Error("boom"));
  assert.match(value, /\/profile/);
  assert.doesNotMatch(value, /boom/);
});

test("unknown command is answered instead of staying silent", () => {
  const value = buildUnknownCommandMessage("old-command");
  assert.match(value, /\/old-command/);
  assert.match(value, /対応していない/);
});
