// ------------------------------------------------------------
// Composition root: parse config, migrate the database, wire the
// Discord client, and own process-level error/shutdown handling.
// With no token the process exits before any network activity.
// ------------------------------------------------------------

import { ConfigError, parseConfig } from "./config/env.js";
import { createClient } from "./discord/app.js";
import { migrateDatabase } from "./platform/database.js";
import { GameStore } from "./platform/gameStore.js";
import { createLogger } from "./platform/logger.js";

let config;
try {
  config = parseConfig(process.env, { requireToken: true });
} catch (error) {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
}

const logger = createLogger(config.logLevel);
for (const warning of config.warnings) logger.warn(warning);

try {
  migrateDatabase({
    dataDir: config.dataDir,
    backupOnStart: config.backupOnStart,
    backupRetention: config.backupRetention,
    logger,
  });
} catch (error) {
  logger.error(
    "❌ ゲーム用データベースの初期化に失敗しました:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
}

const store = new GameStore(config.dataDir);
const { client, stopPresence } = createClient({ config, store, logger });

process.on("unhandledRejection", (reason) => {
  logger.error("unhandled rejection", reason);
});

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}, shutting down.`);
  stopPresence();
  try {
    client.destroy();
  } finally {
    store.close();
  }
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

client.login(config.token ?? "").catch((error: unknown) => {
  logger.error("❌ Discordへのログインに失敗しました:", error);
  store.close();
  process.exit(1);
});
