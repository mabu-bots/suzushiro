import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";

export function formatGamePoints(points: number): string {
  if (points > 0) return `📈 +${points}pt`;
  if (points < 0) return `📉 ${points}pt`;
  return "➖ 0pt";
}

export function resultColor(result: string): number {
  if (result === "win" || result === "jackpot") return 0x00ff00;
  if (result === "lose") return 0xff0000;
  return 0xffff00;
}

export function createMenuEmbed(
  points: number,
  displayName: string,
): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`🎮 ${displayName}ミニゲーム`)
    .setDescription(
      "遊びたいゲームを選択してください！\n\n" +
        `💰 所持ポイント: **${points}pt**`,
    )
    .addFields({
      name: "🎲 ゲーム一覧",
      value:
        "🎲 サイコロ　+10 / -5\n" +
        "🪙 コイントス　0pt\n" +
        "✊ じゃんけん　+15 / -5\n" +
        "🎯 HIGH & LOW　+20 / -5\n" +
        "🎰 スロット　+15 / -5\n" +
        "🎰 JACKPOT　+50\n\n" +
        "✨ 拡張ゲーム: Blackjack / Roulette / Quiz / 数字当て",
    })
    .setColor(0x5865f2);
}

function button(
  customId: string,
  label: string,
  emoji: string,
  style: ButtonStyle,
): ButtonBuilder {
  return new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setEmoji(emoji)
    .setStyle(style);
}

export function createMenuRows(): Array<ActionRowBuilder<ButtonBuilder>> {
  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button("game_dice", "サイコロ", "🎲", ButtonStyle.Primary),
    button("game_coin", "コイン", "🪙", ButtonStyle.Primary),
    button("game_rps", "じゃんけん", "✊", ButtonStyle.Success),
  );
  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button("game_high", "HIGH", "⬆️", ButtonStyle.Secondary),
    button("game_low", "LOW", "⬇️", ButtonStyle.Secondary),
    button("game_slots", "スロット", "🎰", ButtonStyle.Danger),
  );
  const row3 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button("game_extended_blackjack", "Blackjack", "🃏", ButtonStyle.Primary),
    button("game_extended_roulette", "Roulette", "🎯", ButtonStyle.Danger),
    button("game_extended_quiz", "Quiz", "❓", ButtonStyle.Success),
    button(
      "game_extended_numberguess",
      "数字当て",
      "🔢",
      ButtonStyle.Secondary,
    ),
  );
  return [row1, row2, row3];
}

export function createBackButton(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    button("game_back", "ゲーム選択に戻る", "🎮", ButtonStyle.Secondary),
  );
}
