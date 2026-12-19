// ------------------------------------------------------------
// SQLite migration and startup backup for games.db.
//
// The on-disk format is unchanged from the previous implementation, so
// an existing production database opens unconverted: tables `users` and
// `game_logs` (plus `schema_meta`, schema version 3), WAL mode, and the
// same additive migration (backup -> integrity check -> add missing
// tables/columns in one transaction with row-count verification ->
// prune backup generations -> integrity check again).
// ------------------------------------------------------------

import Database from "better-sqlite3";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Logger } from "./logger.js";
import { createLogger } from "./logger.js";

export const GAME_DB_FILE = "games.db";
export const SCHEMA_VERSION = "3";

const GAME_REQUIRED: Record<string, Record<string, string>> = {
  users: {
    user_id: "TEXT PRIMARY KEY",
    username: "TEXT NOT NULL DEFAULT ''",
    points: "INTEGER NOT NULL DEFAULT 100",
    games: "INTEGER NOT NULL DEFAULT 0",
    wins: "INTEGER NOT NULL DEFAULT 0",
    losses: "INTEGER NOT NULL DEFAULT 0",
    created_at: "INTEGER NOT NULL DEFAULT (unixepoch())",
    updated_at: "INTEGER NOT NULL DEFAULT (unixepoch())",
  },
  game_logs: {
    id: "INTEGER PRIMARY KEY AUTOINCREMENT",
    user_id: "TEXT NOT NULL",
    username: "TEXT NOT NULL DEFAULT ''",
    game: "TEXT NOT NULL",
    result: "TEXT NOT NULL",
    points_before: "INTEGER NOT NULL DEFAULT 0",
    points_change: "INTEGER NOT NULL DEFAULT 0",
    points_after: "INTEGER NOT NULL DEFAULT 0",
    created_at: "INTEGER NOT NULL DEFAULT (unixepoch())",
    metadata: "TEXT",
  },
};

export interface DatabaseOptions {
  dataDir: string;
  backupOnStart?: boolean;
  backupRetention?: number;
  logger?: Logger;
}

export interface IntegrityResult {
  exists: boolean;
  ok: boolean;
  result: string;
}

export interface MigrationReport {
  timestamp: string;
  backups: string[];
  beforeChecks: Array<{ file: string } & IntegrityResult>;
  afterChecks: Array<{ file: string } & IntegrityResult>;
  migration: Record<string, { created: boolean; added: string[] }>;
  compatibility: {
    before: Record<string, number | null>;
    after: Record<string, number | null>;
  };
  backupDir: string;
}

function quoteIdentifier(name: string): string {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function tableExists(db: Database.Database, table: string): boolean {
  return Boolean(
    db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table),
  );
}

function columns(db: Database.Database, table: string): Set<string> {
  if (!tableExists(db, table)) return new Set();
  const rows = db.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all() as Array<{
    name: string;
  }>;
  return new Set(rows.map((column) => column.name));
}

function createTable(db: Database.Database, table: string, schema: Record<string, string>): void {
  const definitions = Object.entries(schema).map(
    ([name, type]) => `${quoteIdentifier(name)} ${type}`,
  );
  db.exec(`CREATE TABLE IF NOT EXISTS ${quoteIdentifier(table)} (${definitions.join(", ")})`);
}

function addMissingColumns(
  db: Database.Database,
  table: string,
  schema: Record<string, string>,
): { created: boolean; added: string[] } {
  if (!tableExists(db, table)) {
    createTable(db, table, schema);
    return { created: true, added: [] };
  }
  const existing = columns(db, table);
  const added: string[] = [];
  for (const [name, type] of Object.entries(schema)) {
    if (existing.has(name)) continue;
    if (/PRIMARY KEY|AUTOINCREMENT/i.test(type)) {
      throw new Error(
        `既存テーブル ${table} に必須キー列 ${name} がありません。自動変換できないため停止しました。`,
      );
    }
    // ------------------------------------------------------------
    // SQLite rejects ADD COLUMN with a non-constant default such as
    // (unixepoch()); use 0 for the added column. Fresh tables keep the
    // original definition above.
    // ------------------------------------------------------------
    const alterType = type.replace(/DEFAULT \(unixepoch\(\)\)/i, "DEFAULT 0");
    db.exec(
      `ALTER TABLE ${quoteIdentifier(table)} ADD COLUMN ${quoteIdentifier(name)} ${alterType}`,
    );
    added.push(name);
  }
  return { created: false, added };
}

function migrateGames(
  db: Database.Database,
): Record<string, { created: boolean; added: string[] }> {
  const changes: Record<string, { created: boolean; added: string[] }> = {};
  for (const [table, schema] of Object.entries(GAME_REQUIRED)) {
    changes[table] = addMissingColumns(db, table, schema);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_game_logs_user_id ON game_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_game_logs_game ON game_logs(game);
    CREATE INDEX IF NOT EXISTS idx_game_logs_result ON game_logs(result);
    CREATE INDEX IF NOT EXISTS idx_game_logs_created_at ON game_logs(created_at);
  `);
  return changes;
}

// ------------------------------------------------------------
// Back up the database file (WAL checkpoint first; sidecars on failure).
// ------------------------------------------------------------
export function backupDatabaseFile(
  filePath: string,
  backupDir: string,
  timestamp: string,
  logger: Logger = createLogger(),
): string | null {
  if (!existsSync(filePath)) return null;
  mkdirSync(backupDir, { recursive: true });
  const directory = join(backupDir, timestamp);
  mkdirSync(directory, { recursive: true });

  let checkpointed = false;
  try {
    const db = new Database(filePath);
    try {
      db.pragma("busy_timeout = 5000");
      db.pragma("wal_checkpoint(TRUNCATE)");
      checkpointed = true;
    } finally {
      db.close();
    }
  } catch (error) {
    logger.warn(
      `⚠️ games.db のWALチェックポイントに失敗。関連ファイルをそのままバックアップします: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const destination = join(directory, GAME_DB_FILE);
  copyFileSync(filePath, destination);
  if (!checkpointed) {
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = `${filePath}${suffix}`;
      if (existsSync(sidecar)) copyFileSync(sidecar, `${destination}${suffix}`);
    }
  }
  return destination;
}

export function pruneBackups(backupDir: string, retention: number): void {
  if (!existsSync(backupDir)) return;
  const dirs = readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const dir of dirs.slice(retention)) {
    rmSync(join(backupDir, dir), { recursive: true, force: true });
  }
}

export function integrityCheck(filePath: string): IntegrityResult {
  if (!existsSync(filePath)) {
    return { exists: false, ok: true, result: "new database" };
  }
  const db = new Database(filePath, { readonly: true });
  try {
    const result = db.pragma("integrity_check", { simple: true }) as string;
    return { exists: true, ok: result === "ok", result };
  } finally {
    db.close();
  }
}

function tableRowCount(db: Database.Database, table: string): number | null {
  if (!tableExists(db, table)) return null;
  const row = db.prepare(`SELECT COUNT(*) AS count FROM ${quoteIdentifier(table)}`).get() as {
    count: number;
  };
  return row.count;
}

function snapshotCounts(db: Database.Database, tables: string[]): Record<string, number | null> {
  return Object.fromEntries(tables.map((table) => [table, tableRowCount(db, table)]));
}

function verifyCountsUnchanged(
  before: Record<string, number | null>,
  after: Record<string, number | null>,
): void {
  for (const [table, count] of Object.entries(before)) {
    if (count !== null && after[table] !== count) {
      throw new Error(
        `互換性チェック失敗: games.db の ${table} 件数が ${count} → ${after[table]} に変化しました。`,
      );
    }
  }
}

export function migrateDatabase(options: DatabaseOptions): MigrationReport {
  const logger = options.logger ?? createLogger();
  const backupDir = join(options.dataDir, "backups");
  mkdirSync(options.dataDir, { recursive: true });
  const timestamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const filePath = join(options.dataDir, GAME_DB_FILE);
  const shouldBackup = options.backupOnStart ?? true;
  const backups = shouldBackup
    ? [backupDatabaseFile(filePath, backupDir, timestamp, logger)].filter(
        (value): value is string => value !== null,
      )
    : [];

  const beforeChecks = [{ file: GAME_DB_FILE, ...integrityCheck(filePath) }];
  if (beforeChecks[0]!.exists && !beforeChecks[0]!.ok) {
    throw new Error(
      `SQLite整合性チェック失敗: games.db=${beforeChecks[0]!.result}。バックアップは保存済みです。`,
    );
  }

  const db = new Database(filePath);
  let migration: MigrationReport["migration"];
  let compatibility: MigrationReport["compatibility"];
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    db.exec("BEGIN");
    const tables = Object.keys(GAME_REQUIRED);
    const before = snapshotCounts(db, tables);
    migration = migrateGames(db);
    const after = snapshotCounts(db, tables);
    verifyCountsUnchanged(before, after);
    compatibility = { before, after };
    db.exec(`CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    db.prepare(
      `INSERT INTO schema_meta(key,value) VALUES('schema_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
    ).run(SCHEMA_VERSION);
    db.prepare(
      `INSERT INTO schema_meta(key,value) VALUES('last_migrated_at',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
    ).run(new Date().toISOString());
    db.exec("COMMIT");
    db.pragma("wal_checkpoint(TRUNCATE)");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // --------------------------------------------------
      // Prefer the original error over a rollback failure.
      // --------------------------------------------------
    }
    throw error;
  } finally {
    db.close();
  }

  pruneBackups(backupDir, Math.max(1, options.backupRetention ?? 10));
  const afterChecks = [{ file: GAME_DB_FILE, ...integrityCheck(filePath) }];
  if (!afterChecks[0]!.ok) {
    throw new Error(`移行後のSQLite整合性チェック失敗: games.db=${afterChecks[0]!.result}`);
  }
  return {
    timestamp,
    backups,
    beforeChecks,
    afterChecks,
    migration,
    compatibility,
    backupDir,
  };
}

export function printMigrationReport(
  report: MigrationReport,
  logger: Logger = createLogger(),
): void {
  logger.info("🗄️ Game Bot DB移行");
  for (const item of report.beforeChecks) {
    logger.info(`  ${item.file}: ${item.exists ? (item.ok ? "OK" : "NG") : "新規作成"}`);
  }
  if (report.backups.length) {
    logger.info(`  💾 バックアップ: ${report.backups.join(", ")}`);
  }
  const changed = Object.entries(report.migration).filter(
    ([, value]) => value.created || value.added.length,
  );
  logger.info(
    changed.length
      ? `  🔧 スキーマ更新: ${JSON.stringify(Object.fromEntries(changed))}`
      : "  ✅ スキーマ互換",
  );
  for (const item of report.afterChecks) {
    logger.info(`  ${item.file}: ${item.ok ? "整合性OK" : "整合性NG"}`);
  }
}
