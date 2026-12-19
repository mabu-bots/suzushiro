import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";
import { finishGame } from "../src/domain/gameService.js";
import { migrateDatabase } from "../src/platform/database.js";
import { GameStore } from "../src/platform/gameStore.js";

function makeDir(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), "suzushiro-store-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("new users start at 100 points and username updates stick", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  assert.equal(store.getUser("player-1", "Player One").points, 100);
  assert.equal(store.getUser("player-1", "Renamed").username, "Renamed");
  assert.equal(store.getUser("player-1").username, "Renamed");
});

test("recordGame updates balance, counters and log atomically", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  const after = store.recordGame({
    userId: "p1",
    username: "P1",
    game: "dice",
    result: "win",
    points: 10,
    metadata: { player: 6, bot: 1 },
  });
  assert.equal(after.points, 110);
  assert.equal(after.games, 1);
  assert.equal(after.wins, 1);
  assert.equal(after.losses, 0);

  const jackpot = store.recordGame({
    userId: "p1",
    username: "P1",
    game: "slots",
    result: "jackpot",
    points: 50,
  });
  assert.equal(jackpot.wins, 2, "jackpot counts as a win");

  const logs = store.getGameLogs({ userId: "p1" });
  assert.equal(logs.length, 2);
  assert.equal(logs[0]!.game, "slots");
  assert.equal(logs[1]!.points_before, 100);
  assert.equal(logs[1]!.points_after, 110);
  assert.deepEqual(JSON.parse(logs[1]!.metadata!), { player: 6, bot: 1 });
});

test("a result that would go negative is rejected and rolled back", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  assert.equal(
    store.recordGame({
      userId: "p1",
      username: "P1",
      game: "dice",
      result: "lose",
      points: -95,
    }).points,
    5,
  );
  assert.equal(
    store.recordGame({
      userId: "p1",
      username: "P1",
      game: "dice",
      result: "lose",
      points: -5,
    }).points,
    0,
  );
  assert.throws(
    () =>
      store.recordGame({
        userId: "p1",
        username: "P1",
        game: "dice",
        result: "lose",
        points: -5,
      }),
    /ポイントが不足/,
  );
  assert.equal(store.getUser("p1").points, 0);
  assert.equal(store.getUser("p1").games, 2, "rejected game is not counted");
  assert.equal(store.getGameLogs({ userId: "p1", limit: 999 }).length, 2);
});

test("recordGame validates its input", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  assert.throws(
    () => store.recordGame({ userId: "p", game: "", result: "win" }),
    /game is required/,
  );
  assert.throws(
    () => store.recordGame({ userId: "p", game: "dice", result: "" }),
    /result is required/,
  );
  assert.throws(
    () =>
      store.recordGame({
        userId: "p",
        game: "dice",
        result: "win",
        points: 1.5,
      }),
    /points must be an integer/,
  );
});

test("adjustPoints records a system log and rejects negative balances", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  const after = store.adjustPoints({
    userId: "p1",
    username: "P1",
    amount: 500,
    reason: "イベント報酬",
    executorId: "admin-1",
    executorName: "Admin",
  });
  assert.equal(after.points, 600);
  assert.equal(after.games, 0, "adjustment is not a game");
  const logs = store.getGameLogs({ game: "system" });
  assert.equal(logs.length, 1);
  assert.equal(logs[0]!.result, "admin_adjustment");
  assert.deepEqual(JSON.parse(logs[0]!.metadata!), {
    reason: "イベント報酬",
    executorId: "admin-1",
    executorName: "Admin",
  });
  assert.throws(() => store.adjustPoints({ userId: "p1", amount: -601 }), /ポイントが0未満/);
  assert.throws(
    () => store.adjustPoints({ userId: "p1", amount: 0.5 }),
    /amount must be an integer/,
  );
});

test("ranking orders by points, then wins, then fewer games", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  store.adjustPoints({ userId: "a", username: "A", amount: 100 });
  store.adjustPoints({ userId: "b", username: "B", amount: 100 });
  store.recordGame({
    userId: "b",
    username: "B",
    game: "dice",
    result: "win",
    points: 0,
  });
  store.adjustPoints({ userId: "c", username: "C", amount: 50 });
  const ranking = store.getRanking(999);
  assert.deepEqual(
    ranking.map((row) => row.user_id),
    ["b", "a", "c"],
  );
  assert.equal(store.getRanking(1).length, 1);
});

test("game/global/user stats exclude system adjustments", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  store.recordGame({
    userId: "p1",
    username: "P1",
    game: "dice",
    result: "win",
    points: 10,
  });
  store.recordGame({
    userId: "p1",
    username: "P1",
    game: "dice",
    result: "lose",
    points: -5,
  });
  store.recordGame({
    userId: "p2",
    username: "P2",
    game: "coin",
    result: "draw",
    points: 0,
  });
  store.adjustPoints({ userId: "p1", username: "P1", amount: 1000 });

  const stats = store.getGameStats();
  assert.equal(stats[0]!.game, "dice");
  assert.equal(stats[0]!.games, 2);
  assert.equal(stats[0]!.wins, 1);
  assert.equal(stats[0]!.losses, 1);
  assert.equal(stats[0]!.points, 5);

  const global = store.getGlobalStats();
  assert.equal(global.games, 3);
  assert.equal(global.users, 2);
  assert.equal(global.points, 5);
  assert.equal(global.points_gained, 10);
  assert.equal(global.points_lost, 5);

  const userStats = store.getUserPointStats("p1");
  assert.equal(userStats.games, 2);
  assert.equal(userStats.total_change, 5);
  assert.equal(userStats.gained, 10);
  assert.equal(userStats.lost, 5);

  assert.equal(store.getRecentLogs(2).length, 2);
});

test("finishGame applies the point table", (t) => {
  const store = new GameStore(makeDir(t));
  t.after(() => store.close());
  const record = finishGame(store, {
    userId: "p1",
    username: "P1",
    game: "blackjack",
    result: "draw",
  });
  assert.equal(record.points, 5);
  assert.equal(record.data.points, 105);
});

test("data persists across close and reopen", (t) => {
  const dir = makeDir(t);
  const first = new GameStore(dir);
  first.recordGame({
    userId: "p1",
    username: "P1",
    game: "quiz",
    result: "win",
    points: 15,
  });
  first.close();
  const second = new GameStore(dir);
  t.after(() => second.close());
  assert.equal(second.getUser("p1").points, 115);
});

test("migration creates a fresh database with schema version 3", (t) => {
  const dir = makeDir(t);
  const report = migrateDatabase({ dataDir: dir, backupOnStart: false });
  assert.equal(report.afterChecks[0]!.ok, true);
  assert.ok(existsSync(join(dir, "games.db")));
  const db = new Database(join(dir, "games.db"), { readonly: true });
  const row = db.prepare("SELECT value FROM schema_meta WHERE key='schema_version'").get() as {
    value: string;
  };
  assert.equal(row.value, "3");
  db.close();
});

test("migration opens an existing database unconverted and adds missing columns", (t) => {
  const dir = makeDir(t);
  // ------------------------------------------------------------
  // Simulate a pre-existing production-style database with a subset of
  // columns and real rows.
  // ------------------------------------------------------------
  const legacy = new Database(join(dir, "games.db"));
  legacy.exec(`
    CREATE TABLE users (user_id TEXT PRIMARY KEY, username TEXT NOT NULL DEFAULT '', points INTEGER NOT NULL DEFAULT 100);
    CREATE TABLE game_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, game TEXT NOT NULL, result TEXT NOT NULL);
    INSERT INTO users VALUES ('p1', 'Legacy', 777);
    INSERT INTO game_logs (user_id, game, result) VALUES ('p1', 'dice', 'win');
  `);
  legacy.close();

  const report = migrateDatabase({ dataDir: dir, backupOnStart: true });
  assert.equal(report.compatibility.before.users, 1);
  assert.equal(report.compatibility.after.users, 1);
  assert.ok(report.migration.users!.added.includes("games"));
  assert.ok(report.backups.length === 1, "startup backup was taken");

  const store = new GameStore(dir);
  t.after(() => store.close());
  assert.equal(store.getUser("p1", "Legacy").points, 777);
  assert.equal(store.getGameLogs({ userId: "p1" }).length, 1);
});

test("startup backup generations are pruned to the retention count", (t) => {
  const dir = makeDir(t);
  migrateDatabase({ dataDir: dir, backupOnStart: false });
  // -----------------------------------------------
  // Pre-existing generations from earlier startups.
  // -----------------------------------------------
  for (const name of ["20260101T000000Z", "20260102T000000Z", "20260103T000000Z"]) {
    mkdirSync(join(dir, "backups", name), { recursive: true });
  }
  migrateDatabase({ dataDir: dir, backupOnStart: true, backupRetention: 2 });
  const generations = readdirSync(join(dir, "backups")).sort();
  assert.equal(generations.length, 2);
  assert.ok(!generations.includes("20260101T000000Z"));
});
