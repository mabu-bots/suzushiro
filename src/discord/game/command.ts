import {
  ActionRowBuilder,
  ButtonStyle,
  ComponentType,
  ButtonBuilder,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from "discord.js";
import { playCoin } from "../../domain/games/coin.js";
import { playDice } from "../../domain/games/dice.js";
import { playHighLow, type HighLowChoice } from "../../domain/games/highlow.js";
import { playRps, type RpsChoice } from "../../domain/games/rps.js";
import { playSlots } from "../../domain/games/slots.js";
import { getGamePoints } from "../../domain/points.js";
import type { GameStore } from "../../platform/gameStore.js";
import type { Logger } from "../../platform/logger.js";
import { EXTENDED_GAMES, type ExtendedGameName, type ExtendedGameSessions } from "./extended.js";
import {
  createBackButton,
  createMenuEmbed,
  createMenuRows,
  formatGamePoints,
  resultColor,
} from "./menu.js";

export function gameCommand(displayName: string): SlashCommandBuilder {
  return new SlashCommandBuilder()
    .setName("game")
    .setDescription(`${displayName}ミニゲーム（通常＋拡張）`)
    .setDMPermission(false);
}

export interface GameCommandDeps {
  store: GameStore;
  displayName: string;
  logger: Logger;
  extendedSessions: ExtendedGameSessions;
}

async function playHighLowGame(
  button: ButtonInteraction,
  choice: HighLowChoice,
  interaction: ChatInputCommandInteraction,
  deps: GameCommandDeps,
): Promise<void> {
  const game = playHighLow(choice);
  const points = getGamePoints("highlow", game.result);
  const data = deps.store.recordGame({
    userId: interaction.user.id,
    username: interaction.user.username,
    game: "highlow",
    result: game.result,
    points,
    metadata: { choice, first: game.first, second: game.second },
  });
  const text =
    game.result === "win"
      ? "🎉 予想的中！"
      : game.result === "lose"
        ? "😢 予想失敗…"
        : "🤝 同じ数字でした！";
  const embed = new EmbedBuilder()
    .setTitle("🎯 HIGH & LOW")
    .setDescription(text)
    .addFields(
      { name: "最初のカード", value: `🃏 ${game.first}`, inline: true },
      {
        name: "あなたの予想",
        value: choice === "high" ? "⬆️ HIGH" : "⬇️ LOW",
        inline: true,
      },
      { name: "次のカード", value: `🃏 ${game.second}`, inline: true },
      { name: "ポイント変動", value: formatGamePoints(points), inline: true },
      { name: "所持ポイント", value: `${data.points}pt`, inline: true },
    )
    .setColor(resultColor(game.result));
  await button.update({ embeds: [embed], components: [createBackButton()] });
}

export async function handleGameCommand(
  interaction: ChatInputCommandInteraction,
  deps: GameCommandDeps,
): Promise<void> {
  const { store, displayName, logger } = deps;
  const user = store.getUser(interaction.user.id, interaction.user.username);
  await interaction.reply({
    embeds: [createMenuEmbed(user.points, displayName)],
    components: createMenuRows(),
  });
  const message = await interaction.fetchReply();

  // ------------------------------------------------------------
  // Buttons are accepted for 120 seconds; gameplus: buttons belong to
  // the extended-game handler and are excluded here.
  // ------------------------------------------------------------
  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 120000,
    filter: (button) => !button.customId.startsWith("gameplus:"),
  });

  collector.on("collect", async (button) => {
    try {
      if (button.user.id !== interaction.user.id) {
        await button.reply({
          content: "❌ このゲームを開始したユーザー以外は操作できません。",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (button.customId.startsWith("game_extended_")) {
        const game = button.customId.replace("game_extended_", "");
        if ((EXTENDED_GAMES as string[]).includes(game)) {
          await deps.extendedSessions.startFromButton(button, game as ExtendedGameName);
        }
        return;
      }

      if (button.customId === "game_back") {
        const current = store.getUser(interaction.user.id, interaction.user.username);
        await button.update({
          embeds: [createMenuEmbed(current.points, displayName)],
          components: createMenuRows(),
        });
        return;
      }

      if (button.customId === "game_dice") {
        const game = playDice();
        const points = getGamePoints("dice", game.result);
        const data = store.recordGame({
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "dice",
          result: game.result,
          points,
          metadata: { player: game.player, bot: game.bot },
        });
        const text =
          game.result === "win"
            ? "🎉 あなたの勝ち！"
            : game.result === "lose"
              ? "😢 あなたの負け…"
              : "🤝 引き分け！";
        const embed = new EmbedBuilder()
          .setTitle("🎲 サイコロ")
          .setDescription(text)
          .addFields(
            { name: "あなた", value: `🎲 ${game.player}`, inline: true },
            { name: "Bot", value: `🎲 ${game.bot}`, inline: true },
            {
              name: "ポイント変動",
              value: formatGamePoints(points),
              inline: true,
            },
            { name: "所持ポイント", value: `${data.points}pt` },
          )
          .setColor(resultColor(game.result));
        await button.update({
          embeds: [embed],
          components: [createBackButton()],
        });
        return;
      }

      if (button.customId === "game_coin") {
        // --------------------------------------------------------
        // Display-only game: recorded as a draw so no points move.
        // --------------------------------------------------------
        const result = playCoin();
        const points = getGamePoints("coin", "draw");
        const data = store.recordGame({
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "coin",
          result: "draw",
          points,
          metadata: { result },
        });
        const embed = new EmbedBuilder()
          .setTitle("🪙 コイントス")
          .setDescription(`コインの結果は……\n\n# ${result}！`)
          .addFields(
            {
              name: "ポイント変動",
              value: formatGamePoints(points),
              inline: true,
            },
            { name: "所持ポイント", value: `${data.points}pt`, inline: true },
          )
          .setColor(0xf1c40f);
        await button.update({
          embeds: [embed],
          components: [createBackButton()],
        });
        return;
      }

      if (button.customId === "game_rps") {
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId("rps_rock")
            .setLabel("グー")
            .setEmoji("✊")
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId("rps_paper")
            .setLabel("パー")
            .setEmoji("✋")
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId("rps_scissors")
            .setLabel("チョキ")
            .setEmoji("✌️")
            .setStyle(ButtonStyle.Primary),
        );
        await button.update({
          embeds: [
            new EmbedBuilder()
              .setTitle("✊ じゃんけん")
              .setDescription("手を選んでください！")
              .setColor(0x5865f2),
          ],
          components: [row],
        });
        return;
      }

      if (button.customId.startsWith("rps_")) {
        const choice = button.customId.replace("rps_", "") as RpsChoice;
        const game = playRps(choice);
        const points = getGamePoints("rps", game.result);
        const data = store.recordGame({
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "rps",
          result: game.result,
          points,
          metadata: {
            player: game.player,
            bot: game.bot,
            playerName: game.playerName,
            botName: game.botName,
          },
        });
        const text =
          game.result === "win"
            ? "🎉 勝ち！"
            : game.result === "lose"
              ? "😢 負け…"
              : "🤝 引き分け！";
        const embed = new EmbedBuilder()
          .setTitle("✊ じゃんけん結果")
          .setDescription(text)
          .addFields(
            { name: "あなた", value: game.playerName, inline: true },
            { name: "Bot", value: game.botName, inline: true },
            {
              name: "ポイント変動",
              value: formatGamePoints(points),
              inline: true,
            },
            { name: "所持ポイント", value: `${data.points}pt` },
          )
          .setColor(resultColor(game.result));
        await button.update({
          embeds: [embed],
          components: [createBackButton()],
        });
        return;
      }

      if (button.customId === "game_high") {
        await playHighLowGame(button, "high", interaction, deps);
        return;
      }
      if (button.customId === "game_low") {
        await playHighLowGame(button, "low", interaction, deps);
        return;
      }

      if (button.customId === "game_slots") {
        const game = playSlots();
        const result = game.outcome;
        const text =
          result === "jackpot"
            ? "🎉🎉 JACKPOT!! 🎉🎉"
            : result === "win"
              ? "🎉 当たり！"
              : "😢 ハズレ…";
        const points = getGamePoints("slots", result);
        const data = store.recordGame({
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "slots",
          result,
          points,
          metadata: { slots: game.result, outcome: game.outcome },
        });
        const embed = new EmbedBuilder()
          .setTitle("🎰 スロット")
          .setDescription(`# ${game.result.join(" | ")}\n\n${text}`)
          .addFields(
            {
              name: "ポイント変動",
              value: formatGamePoints(points),
              inline: true,
            },
            { name: "所持ポイント", value: `${data.points}pt`, inline: true },
          )
          .setColor(result === "jackpot" ? 0xffd700 : result === "win" ? 0x00ff00 : 0xff0000);
        await button.update({
          embeds: [embed],
          components: [createBackButton()],
        });
        return;
      }
    } catch (error) {
      logger.error("❌ Game Button Error:", error);
      if (!button.replied && !button.deferred) {
        await button
          .reply({
            content: "❌ ゲーム処理中にエラーが発生しました。",
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      }
    }
  });

  collector.on("end", async () => {
    logger.info(`🎮 Game collector終了: ${interaction.user.tag}`);
    try {
      const current = await interaction.fetchReply();
      const disabledRows = current.components
        .filter((row): row is Extract<typeof row, { components: unknown[] }> => "components" in row)
        .map((row) =>
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            (row.components as unknown as ButtonBuilder[]).map((component) =>
              ButtonBuilder.from(component).setDisabled(true),
            ),
          ),
        );
      await interaction.editReply({ components: disabledRows });
    } catch (error) {
      logger.warn(
        "⚠️ 期限切れゲームUIの無効化に失敗:",
        error instanceof Error ? error.message : String(error),
      );
    }
  });
}
