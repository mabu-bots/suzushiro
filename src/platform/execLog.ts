// ------------------------------------------------------------
// One-line command execution log:
// [exec] <ISO> cmd=<name> route=<slash|prefix> guild=<id> channel=<id>
// user=<id> result=<ok|error> [error="<first line, <=120 chars>"]
// Only command names, IDs and the outcome are recorded; user input text
// is never included.
// ------------------------------------------------------------

export interface ExecLogEntry {
  cmd: string;
  route: "slash" | "prefix";
  guild: string | null | undefined;
  channel: string | null | undefined;
  user: string;
  result: "ok" | "error";
  error?: unknown;
  now?: Date;
}

export function formatExecLog(entry: ExecLogEntry): string {
  const id = (value: string | null | undefined) =>
    value === null || value === undefined || value === "" ? "-" : String(value);
  const now = entry.now ?? new Date();
  let line =
    `[exec] ${now.toISOString()} cmd=${entry.cmd} route=${entry.route}` +
    ` guild=${id(entry.guild)} channel=${id(entry.channel)}` +
    ` user=${id(entry.user)} result=${entry.result}`;
  if (entry.result === "error") {
    const message = entry.error instanceof Error ? entry.error.message : String(entry.error ?? "");
    const summary = (message.split("\n")[0] ?? "").replace(/"/g, "'").slice(0, 120);
    line += ` error="${summary}"`;
  }
  return line;
}

export function logExec(entry: ExecLogEntry): void {
  console.log(formatExecLog(entry));
}
