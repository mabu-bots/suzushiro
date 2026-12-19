import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { commandBuilders } from "../src/discord/app.js";
import { PREFIX_COMMANDS } from "../src/discord/content.js";
import { POINT_RULES } from "../src/domain/points.js";

// ------------------------------------------------------------
// Fixture extracted from the production copy (original/) by loading its
// command modules and serializing the builders. The only configurable
// part is the display name embedded in the /game description; the test
// recovers it from the fixture so the comparison stays exact.
// ------------------------------------------------------------
interface Fixture {
  commands: Array<Record<string, unknown>>;
  pointRules: Record<string, Record<string, number>>;
}

const fixture = JSON.parse(
  readFileSync(join(process.cwd(), "tests/fixtures/commands.json"), "utf8"),
) as Fixture;

test("slash command definitions match the production fixture exactly", () => {
  const gameFixture = fixture.commands.find((c) => c.name === "game")!;
  const displayName = String(gameFixture.description).replace("ミニゲーム（通常＋拡張）", "");
  // ----------------------------------------------------------
  // Round-trip through JSON to drop undefined-valued keys that
  // discord.js includes in builder output but not on the wire.
  // ----------------------------------------------------------
  const actual = JSON.parse(
    JSON.stringify(commandBuilders(displayName).map((b) => b.toJSON())),
  ) as Array<Record<string, unknown>>;
  assert.deepEqual(actual, fixture.commands);
  assert.deepEqual(actual.map((c) => c.name).sort(), [
    "game",
    "game-logs",
    "game-points",
    "game-stats",
    "omikuji",
    "profile",
    "random",
    "ranking",
    "today",
  ]);
});

test("point rules match the production fixture", () => {
  assert.deepEqual(POINT_RULES, fixture.pointRules);
});

test("prefix command aliases are preserved", () => {
  assert.deepEqual(
    [...PREFIX_COMMANDS.entries()].sort(),
    [
      ["!omikuji", "omikuji"],
      ["random", "random"],
      ["today", "today"],
      ["おみくじ", "omikuji"],
      ["今日", "today"],
      ["ランダム", "random"],
    ].sort(),
  );
});
