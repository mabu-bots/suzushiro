import { ActivityType, type Client } from "discord.js";
import { nextPresenceSend, presenceCycleText } from "../domain/presence.js";
import type { Logger } from "../platform/logger.js";

// ------------------------------------------------------------
// Start the one-minute presence cycle. The uptime origin is fixed at
// the first start; calling again re-applies the current value without
// starting a second timer. Returns a stop function.
// ------------------------------------------------------------
export function startPresenceCycle(client: Client, logger: Logger): () => void {
  let startedAtMs: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const applyPresence = (at: Date) => {
    if (!client.user || startedAtMs === null) return;
    const text = presenceCycleText(client.user.username, startedAtMs, at);
    try {
      client.user.setActivity(text, { type: ActivityType.Playing });
      logger.info(`[presence-cycle] ${text}`);
    } catch (error) {
      logger.error("[presence-cycle] presence update failed:", error);
    }
  };

  if (startedAtMs === null) startedAtMs = Date.now();
  applyPresence(new Date());

  const tick = () => {
    if (stopped) return;
    const { sendAt, boundary } = nextPresenceSend(Date.now());
    timer = setTimeout(
      () => {
        // ----------------------------------------------------
        // Use the value for the boundary, sent slightly early.
        // ----------------------------------------------------
        applyPresence(new Date(boundary));
        tick();
      },
      Math.max(0, sendAt - Date.now()),
    );
    timer.unref?.();
  };
  tick();

  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
  };
}
