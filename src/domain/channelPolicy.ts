// ------------------------------------------------------------
// Per-command channel allowlists, configured through environment
// variables: COMMAND_CHANNELS_<NAME> (command name upper-cased, every
// non-alphanumeric character replaced with "_", e.g. game-logs ->
// COMMAND_CHANNELS_GAME_LOGS) with DEFAULT_COMMAND_CHANNELS as the
// fallback. Unset/empty means "allowed everywhere". Thread executions
// are allowed when the parent channel is allowed.
// ------------------------------------------------------------

export type ChannelPolicyEnv = Record<string, string | undefined>;

export function commandKey(commandName: string): string {
  return `COMMAND_CHANNELS_${String(commandName || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")}`;
}

export function parseChannelIds(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return [
    ...new Set(
      value
        .split(/[\s,]+/)
        .map((channelId) => channelId.trim())
        .filter((channelId) => /^\d{17,20}$/.test(channelId)),
    ),
  ];
}

export function getAllowedChannelIds(
  commandName: string,
  env: ChannelPolicyEnv = {},
): string[] | null {
  const specificValue = env[commandKey(commandName)];
  if (specificValue !== undefined && specificValue.trim() !== "") {
    return parseChannelIds(specificValue);
  }
  const defaultValue = env.DEFAULT_COMMAND_CHANNELS;
  if (defaultValue !== undefined && defaultValue.trim() !== "") {
    return parseChannelIds(defaultValue);
  }
  return null;
}

export function isCommandAllowedInChannel(
  commandName: string,
  channelId: string | null | undefined,
  parentId: string | null = null,
  env: ChannelPolicyEnv = {},
): boolean {
  const allowedChannelIds = getAllowedChannelIds(commandName, env);
  if (allowedChannelIds === null) return true;
  if (allowedChannelIds.includes(String(channelId || ""))) return true;
  if (parentId && allowedChannelIds.includes(String(parentId))) return true;
  return false;
}

export function buildChannelRestrictionMessage(
  commandName: string,
  env: ChannelPolicyEnv = {},
): string {
  const allowedChannelIds = getAllowedChannelIds(commandName, env);
  if (!allowedChannelIds?.length) {
    return "❌ このコマンドは、このチャンネルでは実行できません。管理者に許可チャンネルの設定を確認してください。";
  }
  const channelMentions = allowedChannelIds.map((channelId) => `<#${channelId}>`).join(", ");
  return `❌ \`/${commandName}\` は ${channelMentions} でのみ実行できます。`;
}
