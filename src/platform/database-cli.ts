// ------------------------------------------------------------
// Standalone DB migration / backup check (npm run db:check / db:backup).
// Does not need a Discord token and never connects to Discord.
// ------------------------------------------------------------

import { ConfigError, parseConfig } from "../config/env.js";
import { migrateDatabase, printMigrationReport } from "./database.js";
import { createLogger } from "./logger.js";

try {
  const config = parseConfig(process.env);
  const logger = createLogger(config.logLevel);
  for (const warning of config.warnings) logger.warn(warning);
  printMigrationReport(
    migrateDatabase({
      dataDir: config.dataDir,
      backupOnStart: config.backupOnStart,
      backupRetention: config.backupRetention,
      logger,
    }),
    logger,
  );
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error("❌ DB移行失敗:", error instanceof Error ? error.message : String(error));
  }
  process.exitCode = 1;
}
