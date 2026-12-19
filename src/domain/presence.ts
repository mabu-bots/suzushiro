// ------------------------------------------------------------
// Presence cycle text: Playing status alternating every minute between
// uptime ("<name> | 起動して 1時間26分") and the current JST clock
// ("<name> | 現在時刻 19:24 JST"). The phase is the parity of the Unix
// minute, so every bot using this scheme switches at the same moment.
// Values are computed for the next minute boundary and sent
// PRESENCE_SEND_LEAD_MS early to cancel out presence propagation delay.
// ------------------------------------------------------------

export const PRESENCE_SEND_LEAD_MS = 200;

export function formatElapsedMinutes(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}時間${String(minutes).padStart(2, "0")}分` : `${minutes}分`;
}

export function presenceCycleText(botName: string, startedAt: number, at: Date): string {
  const phase = Math.floor(at.getTime() / 60000) % 2;
  if (phase === 1) {
    const jst = new Date(at.getTime() + 9 * 3600000);
    const hh = String(jst.getUTCHours()).padStart(2, "0");
    const mm = String(jst.getUTCMinutes()).padStart(2, "0");
    return `${botName} | 現在時刻 ${hh}:${mm} JST`;
  }
  return `${botName} | 起動して ${formatElapsedMinutes(at.getTime() - startedAt)}`;
}

export function nextPresenceSend(nowMs: number): {
  sendAt: number;
  boundary: number;
} {
  let boundary = Math.floor(nowMs / 60000) * 60000 + 60000;
  let sendAt = boundary - PRESENCE_SEND_LEAD_MS;
  if (sendAt <= nowMs) {
    boundary += 60000;
    sendAt = boundary - PRESENCE_SEND_LEAD_MS;
  }
  return { sendAt, boundary };
}
