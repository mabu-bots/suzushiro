// ------------------------------------------------------------
// Game data store (SQLite, games.db). Schema and SQL are unchanged from
// the previous implementation so existing data opens unconverted.
// Point updates and their log rows always commit in one transaction,
// and a result that would take the balance below zero is rejected.
// ------------------------------------------------------------

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { GAME_DB_FILE } from "./database.js";

export interface UserRow {
  user_id: string;
  username: string;
  points: number;
  games: number;
  wins: number;
  losses: number;
  created_at: number;
  updated_at: number;
}

export interface GameLogRow {
  id: number;
  user_id: string;
  username: string;
  game: string;
  result: string;
  points_before: number;
  points_change: number;
  points_after: number;
  created_at: number;
  metadata: string | null;
}

export interface RankingRow {
  user_id: string;
  username: string;
  points: number;
  games: number;
  wins: number;
  losses: number;
}

export interface GameStatsRow {
  game: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
}

export interface GlobalStats {
  games: number;
  users: number;
  points: number;
  points_gained: number;
  points_lost: number;
}

export interface UserPointStats {
  games: number;
  total_change: number;
  gained: number;
  lost: number;
}

export const INITIAL_POINTS = 100;

function clampLimit(limit: number, fallback: number): number {
  return Math.min(Math.max(Number(limit) || fallback, 1), 100);
}

export class GameStore {
  private db: Database.Database;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.db = new Database(join(dataDir, GAME_DB_FILE));
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("busy_timeout = 5000");
    // ------------------------------------------------------------
    // Startup migration normally runs first; keep the same CREATE TABLE
    // IF NOT EXISTS definitions so the store also works standalone.
    // ------------------------------------------------------------
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL DEFAULT '',
        points INTEGER NOT NULL DEFAULT 100,
        games INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );

      CREATE TABLE IF NOT EXISTS game_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL DEFAULT '',
        game TEXT NOT NULL,
        result TEXT NOT NULL,
        points_before INTEGER NOT NULL,
        points_change INTEGER NOT NULL,
        points_after INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        metadata TEXT,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_game_logs_user_id ON game_logs(user_id);
      CREATE INDEX IF NOT EXISTS idx_game_logs_game ON game_logs(game);
      CREATE INDEX IF NOT EXISTS idx_game_logs_result ON game_logs(result);
      CREATE INDEX IF NOT EXISTS idx_game_logs_created_at ON game_logs(created_at);
    `);
  }

  private ensureUser(userId: string, username = ""): UserRow {
    const getUserStmt = this.db.prepare("SELECT * FROM users WHERE user_id = ?");
    let user = getUserStmt.get(userId) as UserRow | undefined;
    if (!user) {
      this.db
        .prepare("INSERT INTO users (user_id, username, points) VALUES (?, ?, 100)")
        .run(userId, username);
      user = getUserStmt.get(userId) as UserRow;
    }
    if (username && user.username !== username) {
      this.db
        .prepare("UPDATE users SET username = ?, updated_at = unixepoch() WHERE user_id = ?")
        .run(username, userId);
      user = getUserStmt.get(userId) as UserRow;
    }
    return user;
  }

  getUser(userId: string, username = ""): UserRow {
    return this.ensureUser(userId, username);
  }

  recordGame(input: {
    userId: string;
    username?: string;
    game: string;
    result: string;
    points?: number;
    metadata?: unknown;
  }): UserRow {
    const { userId, username = "", game, result, points = 0, metadata = null } = input;
    if (!game) throw new Error("game is required");
    if (!result) throw new Error("result is required");
    if (!Number.isInteger(points)) throw new Error("points must be an integer");

    const transaction = this.db.transaction((): UserRow => {
      const user = this.ensureUser(userId, username);
      const before = user.points;
      const after = before + points;
      if (after < 0) {
        throw new Error("ポイントが不足しているため、このゲームを実行できません。");
      }
      const wins = result === "win" || result === "jackpot" ? 1 : 0;
      const losses = result === "lose" ? 1 : 0;
      this.db
        .prepare(
          `UPDATE users
           SET points = ?, games = games + 1, wins = wins + ?, losses = losses + ?,
               updated_at = unixepoch()
           WHERE user_id = ?`,
        )
        .run(after, wins, losses, userId);
      this.db
        .prepare(
          `INSERT INTO game_logs (
             user_id, username, game, result,
             points_before, points_change, points_after, metadata
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          userId,
          username,
          game,
          result,
          before,
          points,
          after,
          metadata ? JSON.stringify(metadata) : null,
        );
      return this.getUser(userId, username);
    });
    return transaction();
  }

  adjustPoints(input: {
    userId: string;
    username?: string;
    amount: number;
    reason?: string;
    executorId?: string;
    executorName?: string;
  }): UserRow {
    const {
      userId,
      username = "",
      amount,
      reason = "管理者による変更",
      executorId,
      executorName,
    } = input;
    if (!Number.isInteger(amount)) throw new Error("amount must be an integer");

    const transaction = this.db.transaction((): UserRow => {
      const user = this.ensureUser(userId, username);
      const before = user.points;
      const after = before + amount;
      if (after < 0) {
        throw new Error("ポイントが0未満になるため変更できません");
      }
      this.db
        .prepare("UPDATE users SET points = ?, updated_at = unixepoch() WHERE user_id = ?")
        .run(after, userId);
      this.db
        .prepare(
          `INSERT INTO game_logs (
             user_id, username, game, result,
             points_before, points_change, points_after, metadata
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          userId,
          username,
          "system",
          "admin_adjustment",
          before,
          amount,
          after,
          JSON.stringify({ reason, executorId, executorName }),
        );
      return this.getUser(userId, username);
    });
    return transaction();
  }

  getRanking(limit = 10): RankingRow[] {
    return this.db
      .prepare(
        `SELECT user_id, username, points, games, wins, losses
         FROM users
         ORDER BY points DESC, wins DESC, games ASC
         LIMIT ?`,
      )
      .all(clampLimit(limit, 10)) as RankingRow[];
  }

  getGameLogs(
    input: {
      userId?: string | null;
      game?: string | null;
      result?: string | null;
      limit?: number;
    } = {},
  ): GameLogRow[] {
    const { userId = null, game = null, result = null, limit = 50 } = input;
    let sql = "SELECT * FROM game_logs WHERE 1 = 1";
    const params: Array<string | number> = [];
    if (userId) {
      sql += " AND user_id = ?";
      params.push(userId);
    }
    if (game) {
      sql += " AND game = ?";
      params.push(game);
    }
    if (result) {
      sql += " AND result = ?";
      params.push(result);
    }
    sql += " ORDER BY created_at DESC, id DESC LIMIT ?";
    params.push(clampLimit(limit, 50));
    return this.db.prepare(sql).all(...params) as GameLogRow[];
  }

  getGameStats(): GameStatsRow[] {
    return this.db
      .prepare(
        `SELECT
           game,
           COUNT(*) AS games,
           SUM(CASE WHEN result = 'win' OR result = 'jackpot' THEN 1 ELSE 0 END) AS wins,
           SUM(CASE WHEN result = 'lose' THEN 1 ELSE 0 END) AS losses,
           SUM(CASE WHEN result = 'draw' THEN 1 ELSE 0 END) AS draws,
           COALESCE(SUM(points_change), 0) AS points
         FROM game_logs
         WHERE game != 'system'
         GROUP BY game
         ORDER BY games DESC`,
      )
      .all() as GameStatsRow[];
  }

  getGlobalStats(): GlobalStats {
    return this.db
      .prepare(
        `SELECT
           COUNT(*) AS games,
           COUNT(DISTINCT user_id) AS users,
           COALESCE(SUM(points_change), 0) AS points,
           COALESCE(SUM(CASE WHEN points_change > 0 THEN points_change ELSE 0 END), 0) AS points_gained,
           COALESCE(SUM(CASE WHEN points_change < 0 THEN ABS(points_change) ELSE 0 END), 0) AS points_lost
         FROM game_logs
         WHERE game != 'system'`,
      )
      .get() as GlobalStats;
  }

  getRecentLogs(limit = 20): GameLogRow[] {
    return this.db
      .prepare("SELECT * FROM game_logs ORDER BY created_at DESC, id DESC LIMIT ?")
      .all(clampLimit(limit, 20)) as GameLogRow[];
  }

  getUserPointStats(userId: string): UserPointStats {
    return this.db
      .prepare(
        `SELECT
           COUNT(*) AS games,
           COALESCE(SUM(points_change), 0) AS total_change,
           COALESCE(SUM(CASE WHEN points_change > 0 THEN points_change ELSE 0 END), 0) AS gained,
           COALESCE(SUM(CASE WHEN points_change < 0 THEN ABS(points_change) ELSE 0 END), 0) AS lost
         FROM game_logs
         WHERE user_id = ? AND game != 'system'`,
      )
      .get(userId) as UserPointStats;
  }

  close(): void {
    if (this.db.open) this.db.close();
  }
}
