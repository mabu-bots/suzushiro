// ------------------------------------------------------------
// Environment parsing and validation. Old variable names keep working:
// SUZUSHIRO_DATA_DIR / MABUSABA_DATA_DIR, DB_BACKUP_ON_START,
// DB_BACKUP_RETENTION, DEFAULT_COMMAND_CHANNELS, COMMAND_CHANNELS_<NAME>.
// ------------------------------------------------------------

import { resolve } from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface SuzushiroConfig {
  token: string | null;
  dataDir: string;
  backupOnStart: boolean;
  backupRetention: number;
  displayName: string;
  // ------------------------------------------------------------
  // Privileged Message Content intent; required for prefix commands.
  // ------------------------------------------------------------
  enableMessageContentIntent: boolean;
  logLevel: LogLevel;
  // ----------------------------------------------
  // Raw env subset consumed by the channel policy.
  // ----------------------------------------------
  channelPolicyEnv: Record<string, string | undefined>;
  warnings: string[];
}

export class ConfigError extends Error {}

const COMMAND_NAMES = [
  "omikuji",
  "random",
  "today",
  "game",
  "game-logs",
  "game-points",
  "game-stats",
  "profile",
  "ranking",
];

const KNOWN_KEYS = new Set([
  "DISCORD_TOKEN",
  "SUZUSHIRO_DATA_DIR",
  "MABUSABA_DATA_DIR",
  "SUZUSHIRO_DISPLAY_NAME",
  "DB_BACKUP_ON_START",
  "DB_BACKUP_RETENTION",
  "DEFAULT_COMMAND_CHANNELS",
  "ENABLE_MESSAGE_CONTENT_INTENT",
  "LOG_LEVEL",
  "NODE_ENV",
  ...COMMAND_NAMES.map(
    (name) => `COMMAND_CHANNELS_${name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
  ),
]);

const WATCHED_PREFIXES = [
  "SUZUSHIRO_",
  "MABUSABA_",
  "COMMAND_CHANNELS_",
  "DB_BACKUP_",
  "DISCORD_",
  "ENABLE_",
];

function parseBool(
  env: Record<string, string | undefined>,
  key: string,
  fallback: boolean,
): boolean {
  const raw = env[key]?.trim().toLowerCase();
  if (raw === undefined || raw === "") return fallback;
  if (["true", "1", "yes", "on"].includes(raw)) return true;
  if (["false", "0", "no", "off"].includes(raw)) return false;
  throw new ConfigError(`${key} must be a boolean (true/false), got ${JSON.stringify(env[key])}.`);
}

function parseRetention(env: Record<string, string | undefined>): number {
  const raw = env.DB_BACKUP_RETENTION?.trim();
  if (!raw) return 10;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new ConfigError(
      `DB_BACKUP_RETENTION must be an integer >= 1, got ${JSON.stringify(raw)}.`,
    );
  }
  return value;
}

function parseLogLevel(env: Record<string, string | undefined>): LogLevel {
  const raw = env.LOG_LEVEL?.trim().toLowerCase();
  if (!raw) return "info";
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  throw new ConfigError(`LOG_LEVEL must be debug/info/warn/error, got ${JSON.stringify(raw)}.`);
}

export function parseConfig(
  env: Record<string, string | undefined> = process.env,
  options: { requireToken?: boolean; cwd?: string } = {},
): SuzushiroConfig {
  const warnings: string[] = [];
  for (const key of Object.keys(env)) {
    if (KNOWN_KEYS.has(key)) continue;
    if (WATCHED_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      warnings.push(`Unknown environment variable ${key} (possible typo; it is ignored).`);
    }
  }

  const token = env.DISCORD_TOKEN?.trim() || null;
  if (options.requireToken && !token) {
    throw new ConfigError(
      "❌ DISCORD_TOKEN が環境変数に設定されていません。" +
        " Copy .env.example to .env and set DISCORD_TOKEN.",
    );
  }

  const channelPolicyEnv: Record<string, string | undefined> = {};
  for (const key of KNOWN_KEYS) {
    if (key === "DEFAULT_COMMAND_CHANNELS" || key.startsWith("COMMAND_CHANNELS_")) {
      channelPolicyEnv[key] = env[key];
    }
  }

  return {
    token,
    dataDir: resolve(
      options.cwd ?? process.cwd(),
      env.SUZUSHIRO_DATA_DIR?.trim() || env.MABUSABA_DATA_DIR?.trim() || "data",
    ),
    backupOnStart: parseBool(env, "DB_BACKUP_ON_START", true),
    backupRetention: parseRetention(env),
    displayName: env.SUZUSHIRO_DISPLAY_NAME?.trim() || "suzushiro",
    enableMessageContentIntent: parseBool(env, "ENABLE_MESSAGE_CONTENT_INTENT", false),
    logLevel: parseLogLevel(env),
    channelPolicyEnv,
    warnings,
  };
}
