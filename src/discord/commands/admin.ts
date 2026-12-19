import {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { GameStore } from "../../platform/gameStore.js";

// ------------------------------------------------------------
// Admin commands require Manage Guild both in the command definition
// (default member permissions) and again at runtime, because the
// definition default can be overridden by guild integration settings.
// ------------------------------------------------------------

function hasManageGuild(interaction: ChatInputCommandInteraction): boolean {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
}

async function denyManageGuild(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.reply({
    content: "❌ このコマンドはサーバー管理権限が必要です。",
    flags: MessageFlags.Ephemeral,
  });
}

function formatPoints(amount: number): string {
  if (amount > 0) return `+${amount}pt`;
  return `${amount}pt`;
}

export const gamePointsCommand = new SlashCommandBuilder()
  .setName("game-points")
  .setDescription("ユーザーのゲームポイントを変更します")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addUserOption((option) =>
    option.setName("user").setDescription("対象ユーザー").setRequired(true),
  )
  .addIntegerOption((option) =>
    option
      .setName("amount")
      .setDescription("変更するポイント（マイナス可）")
      .setRequired(true)
      .setMinValue(-1000000)
      .setMaxValue(1000000),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("変更理由").setRequired(true).setMaxLength(200),
  );

export async function handleGamePoints(
  interaction: ChatInputCommandInteraction,
  store: GameStore,
): Promise<void> {
  if (!hasManageGuild(interaction)) {
    await denyManageGuild(interaction);
    return;
  }
  const target = interaction.options.getUser("user", true);
  const amount = interaction.options.getInteger("amount", true);
  const reason = interaction.options.getString("reason", true);

  const before = store.getUser(target.id, target.username);
  const after = store.adjustPoints({
    userId: target.id,
    username: target.username,
    amount,
    reason,
    executorId: interaction.user.id,
    executorName: interaction.user.username,
  });

  const embed = new EmbedBuilder()
    .setTitle("💰 ポイント変更")
    .addFields(
      { name: "対象ユーザー", value: `${target}`, inline: true },
      { name: "変更前", value: `${before.points}pt`, inline: true },
      { name: "変更量", value: formatPoints(amount), inline: true },
      { name: "変更後", value: `${after.points}pt`, inline: true },
      { name: "理由", value: reason },
      { name: "実行者", value: `${interaction.user}` },
    )
    .setColor(amount >= 0 ? 0x00ff00 : 0xff0000)
    .setTimestamp();

  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

const GAME_CHOICES = [
  { name: "🎲 サイコロ", value: "dice" },
  { name: "🪙 コイントス", value: "coin" },
  { name: "✊ じゃんけん", value: "rps" },
  { name: "🎯 HIGH & LOW", value: "highlow" },
  { name: "🎰 スロット", value: "slots" },
  { name: "🃏 ブラックジャック", value: "blackjack" },
  { name: "🎯 ルーレット", value: "roulette" },
  { name: "❓ クイズ", value: "quiz" },
  { name: "🔢 数字当て", value: "numberguess" },
  { name: "⚙️ システム", value: "system" },
];

export const gameLogsCommand = new SlashCommandBuilder()
  .setName("game-logs")
  .setDescription("ゲームの監査ログを確認します")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addUserOption((option) =>
    option.setName("user").setDescription("調査対象ユーザー").setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName("game")
      .setDescription("ゲームを指定")
      .setRequired(false)
      .addChoices(...GAME_CHOICES),
  );

function logGameName(game: string): string {
  // ------------------------------------------------------------
  // Basic games plus system only; extended games show their internal
  // name (preserved from the previous implementation).
  // ------------------------------------------------------------
  const names: Record<string, string> = {
    dice: "🎲 サイコロ",
    coin: "🪙 コイントス",
    rps: "✊ じゃんけん",
    highlow: "🎯 HIGH & LOW",
    slots: "🎰 スロット",
    system: "⚙️ システム",
  };
  return names[game] || game;
}

function formatDate(date: Date): string {
  return date.toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export async function handleGameLogs(
  interaction: ChatInputCommandInteraction,
  store: GameStore,
): Promise<void> {
  if (!hasManageGuild(interaction)) {
    await denyManageGuild(interaction);
    return;
  }
  const user = interaction.options.getUser("user");
  const game = interaction.options.getString("game");
  const logs = store.getGameLogs({
    userId: user?.id || null,
    game: game || null,
    limit: 20,
  });
  if (logs.length === 0) {
    await interaction.reply({
      content: "🔎 該当するゲーム履歴はありません。",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const lines = logs.map((log) => {
    const date = new Date(log.created_at * 1000);
    const sign = log.points_change >= 0 ? "+" : "";
    return (
      `**#${log.id}** ${formatDate(date)}\n` +
      `👤 ${log.username} \`${log.user_id}\`\n` +
      `🎮 ${logGameName(log.game)} — ${log.result}\n` +
      `💰 ${log.points_before}pt → **${log.points_after}pt** ` +
      `(${sign}${log.points_change}pt)`
    );
  });
  const embed = new EmbedBuilder()
    .setTitle("🔎 ゲーム監査ログ")
    .setDescription(lines.join("\n\n"))
    .setColor(0xfee75c)
    .setFooter({ text: "最新20件を表示しています" })
    .setTimestamp();
  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

export const gameStatsCommand = new SlashCommandBuilder()
  .setName("game-stats")
  .setDescription("ミニゲームの統計情報を表示します")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

function statsGameName(game: string): string {
  const names: Record<string, string> = {
    blackjack: "🃏 ブラックジャック",
    roulette: "🎯 ルーレット",
    quiz: "❓ クイズ",
    numberguess: "🔢 数字当て",
    dice: "🎲 サイコロ",
    coin: "🪙 コイントス",
    rps: "✊ じゃんけん",
    highlow: "🎯 HIGH & LOW",
    slots: "🎰 スロット",
  };
  return names[game] || game;
}

export async function handleGameStats(
  interaction: ChatInputCommandInteraction,
  store: GameStore,
  displayName: string,
): Promise<void> {
  if (!hasManageGuild(interaction)) {
    await denyManageGuild(interaction);
    return;
  }
  const global = store.getGlobalStats();
  const stats = store.getGameStats();
  const embed = new EmbedBuilder()
    .setTitle(`📊 ${displayName}ゲーム統計`)
    .addFields({
      name: "🌐 全体",
      value:
        `ゲーム数: **${global.games}**\n` +
        `参加人数: **${global.users}**\n` +
        `総ポイント変動: **${formatPoints(global.points)}**`,
    })
    .setColor(0x5865f2)
    .setTimestamp();
  if (stats.length > 0) {
    embed.addFields({
      name: "🎮 ゲーム別",
      value: stats
        .map(
          (stat) =>
            `**${statsGameName(stat.game)}**\n` +
            `プレイ: ${stat.games}回 / ` +
            `勝利: ${stat.wins}回 / ` +
            `敗北: ${stat.losses}回 / ` +
            `ポイント: ${formatPoints(stat.points)}`,
        )
        .join("\n\n"),
    });
  } else {
    embed.addFields({
      name: "🎮 ゲーム別",
      value: "まだゲーム履歴がありません。",
    });
  }
  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}
