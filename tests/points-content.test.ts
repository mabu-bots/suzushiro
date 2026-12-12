import assert from "node:assert/strict";
import { test } from "node:test";
import { FORTUNES, drawOmikuji } from "../src/domain/content/omikuji.js";
import {
  MESSAGES,
  RARE_MESSAGES,
  getRandomMessage,
} from "../src/domain/content/random.js";
import {
  RARE_CONTENTS,
  TODAY_CONTENTS,
  getTodayContent,
} from "../src/domain/content/today.js";
import {
  POINT_RULES,
  getAllGameRules,
  getGamePoints,
  getGameRules,
  isValidGame,
  isValidResult,
} from "../src/domain/points.js";

test("point table matches the documented payouts", () => {
  assert.deepEqual(POINT_RULES, {
    blackjack: { win: 25, lose: -10, draw: 5 },
    roulette: { win: 20, lose: -10 },
    quiz: { win: 15, lose: -5 },
    numberguess: { win: 20, lose: -5 },
    dice: { win: 10, lose: -5, draw: 0 },
    coin: { win: 10, lose: -5, draw: 0 },
    rps: { win: 15, lose: -5, draw: 0 },
    highlow: { win: 20, lose: -5, draw: 0 },
    slots: { win: 15, lose: -5, draw: 0, jackpot: 50 },
  });
  assert.equal(getGamePoints("slots", "jackpot"), 50);
  assert.equal(getGamePoints("blackjack", "draw"), 5);
  assert.equal(getGamePoints("coin", "draw"), 0);
});

test("unknown game/result combinations throw", () => {
  assert.throws(() => getGamePoints("unknown", "win"), /Unknown game/);
  assert.throws(() => getGamePoints("roulette", "draw"), /Unknown result/);
  assert.equal(isValidGame("quiz"), true);
  assert.equal(isValidGame("unknown"), false);
  assert.equal(isValidResult("roulette", "draw"), false);
  assert.equal(isValidResult("slots", "jackpot"), true);
  assert.equal(getGameRules("unknown"), null);
  assert.deepEqual(getAllGameRules(), POINT_RULES);
});

test("omikuji: seven fortunes, each with six fields", () => {
  assert.equal(FORTUNES.length, 7);
  assert.deepEqual(
    FORTUNES.map((f) => f.result),
    [
      "【大吉】",
      "【中吉】",
      "【小吉】",
      "【吉】",
      "【末吉】",
      "【凶】",
      "【大凶】",
    ],
  );
  for (const fortune of FORTUNES) {
    assert.equal(fortune.fields.length, 6);
    assert.ok(fortune.description.length > 0);
  }
  assert.equal(drawOmikuji(() => 0).result, "【大吉】");
  assert.equal(drawOmikuji(() => 0.9999).result, "【大凶】");
});

test("random message: 5% rare boundary", () => {
  assert.equal(MESSAGES.length, 10);
  assert.equal(RARE_MESSAGES.length, 5);
  let calls = 0;
  const rare = getRandomMessage(() => (calls++ === 0 ? 0.049 : 0));
  assert.equal(rare.type, "👑 激レア");
  assert.equal(rare.text, RARE_MESSAGES[0]);

  calls = 0;
  const normal = getRandomMessage(() => (calls++ === 0 ? 0.05 : 0));
  assert.deepEqual(normal, MESSAGES[0]);
});

test("today content: 5% rare boundary", () => {
  assert.equal(TODAY_CONTENTS.length, 10);
  assert.equal(RARE_CONTENTS.length, 3);
  let calls = 0;
  const rare = getTodayContent(() => (calls++ === 0 ? 0.049 : 0));
  assert.deepEqual(rare, RARE_CONTENTS[0]);

  calls = 0;
  const normal = getTodayContent(() => (calls++ === 0 ? 0.05 : 0));
  assert.deepEqual(normal, TODAY_CONTENTS[0]);
});
