import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { GameStore } from "../../platform/gameStore.js";

export const profileCommand = new SlashCommandBuilder()
  .setName("profile")
  .setDescription("ゲームプロフィールを表示します")
  .addUserOption((option) =>
    option.setName("user").setDescription("対象ユーザー"),
  );

export async function handleProfile(
  interaction: ChatInputCommandInteraction,
  store: GameStore,
): Promise<void> {
  const user = interaction.options.getUser("user") || interaction.user;
  const data = store.getUser(user.id, user.username);
  const winRate =
    data.games > 0 ? ((data.wins / data.games) * 100).toFixed(1) : "0.0";
  const embed = new EmbedBuilder()
    .setTitle(`👤 ${user.username} のゲームプロフィール`)
    .setThumbnail(user.displayAvatarURL())
    .addFields(
      { name: "💰 ポイント", value: `${data.points}pt`, inline: true },
      { name: "🎮 プレイ回数", value: `${data.games}回`, inline: true },
      { name: "🏆 勝利", value: `${data.wins}回`, inline: true },
      { name: "💀 敗北", value: `${data.losses}回`, inline: true },
      { name: "📈 勝率", value: `${winRate}%`, inline: true },
    )
    .setColor(0x5865f2)
    .setTimestamp();
  await interaction.reply({ embeds: [embed] });
}

export const rankingCommand = new SlashCommandBuilder()
  .setName("ranking")
  .setDescription("ゲームポイントランキングを表示します");

export async function handleRanking(
  interaction: ChatInputCommandInteraction,
  store: GameStore,
  displayName: string,
): Promise<void> {
  const ranking = store.getRanking(10);
  if (ranking.length === 0) {
    await interaction.reply({
      content: "📊 まだランキングデータがありません。",
    });
    return;
  }
  const medals = ["🥇", "🥈", "🥉"];
  const lines = ranking.map((user, i) => {
    const medal = medals[i] ?? `${i + 1}.`;
    return `${medal} **${user.username || user.user_id}** — ${user.points}pt`;
  });
  const embed = new EmbedBuilder()
    .setTitle(`🏆 ${displayName}ゲームランキング`)
    .setDescription(lines.join("\n"))
    .setColor(0xffd700)
    .setTimestamp();
  await interaction.reply({ embeds: [embed] });
}
