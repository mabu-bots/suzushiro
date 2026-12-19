import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  type ButtonInteraction,
} from "discord.js";
import {
  blackjackResult,
  hitBlackjack,
  startBlackjack,
  type BlackjackState,
} from "../../domain/games/blackjack.js";
import { startNumberGuess, type NumberGuessState } from "../../domain/games/numberGuess.js";
import { randomQuizQuestion, type QuizQuestion } from "../../domain/games/quiz.js";
import { spinRoulette } from "../../domain/games/roulette.js";
import { finishGame } from "../../domain/gameService.js";
import type { GameStore, UserRow } from "../../platform/gameStore.js";
import type { Logger } from "../../platform/logger.js";

export type ExtendedGameName = "blackjack" | "roulette" | "quiz" | "numberguess";

export const EXTENDED_GAMES: ExtendedGameName[] = ["blackjack", "roulette", "quiz", "numberguess"];

type ExtendedState =
  | { game: "blackjack"; userId: string; data: BlackjackState }
  | { game: "roulette"; userId: string }
  | { game: "quiz"; userId: string; data: QuizQuestion }
  | { game: "numberguess"; userId: string; data: NumberGuessState };

const SESSION_TIMEOUT_MS = 120000;

function extendedGameName(game: ExtendedGameName): string {
  return {
    blackjack: "ブラックジャック",
    roulette: "ルーレット",
    quiz: "クイズ",
    numberguess: "数字当て",
  }[game];
}

function createExtendedState(game: ExtendedGameName, userId: string): ExtendedState {
  switch (game) {
    case "blackjack":
      return { game, userId, data: startBlackjack() };
    case "quiz":
      return { game, userId, data: randomQuizQuestion() };
    case "numberguess":
      return { game, userId, data: startNumberGuess() };
    case "roulette":
      return { game, userId };
  }
}

function createExtendedEmbed(state: ExtendedState): EmbedBuilder {
  return new EmbedBuilder().setTitle(`🎮 ${extendedGameName(state.game)}`).setColor(0x5865f2);
}

function createNumberGuessRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    [1, 2, 3, 4, 5, 6].map((n) =>
      new ButtonBuilder()
        .setCustomId(`gameplus:${n}`)
        .setLabel(String(n))
        .setStyle(ButtonStyle.Secondary),
    ),
  );
}

function createExtendedPayload(state: ExtendedState): {
  embeds: EmbedBuilder[];
  components: Array<ActionRowBuilder<ButtonBuilder>>;
} {
  const embed = createExtendedEmbed(state);
  let row: ActionRowBuilder<ButtonBuilder>;
  if (state.game === "blackjack") {
    embed.setDescription(
      `あなた：**${state.data.player.join(" / ")}** = **${state.data.total}**\nDealer：**${state.data.dealer[0]} / ?**\n\nヒットするかスタンドしてください。`,
    );
    row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId("gameplus:hit")
        .setLabel("Hit")
        .setEmoji("🃏")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("gameplus:stand")
        .setLabel("Stand")
        .setEmoji("✋")
        .setStyle(ButtonStyle.Success),
    );
  } else if (state.game === "roulette") {
    embed.setDescription("色を選んでルーレットを回します。");
    row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId("gameplus:red")
        .setLabel("赤")
        .setEmoji("🔴")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId("gameplus:black")
        .setLabel("黒")
        .setEmoji("⚫")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("gameplus:green")
        .setLabel("緑")
        .setEmoji("🟢")
        .setStyle(ButtonStyle.Success),
    );
  } else if (state.game === "quiz") {
    embed.setDescription(`❓ ${state.data.q}`);
    row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      state.data.a.map((a, i) =>
        new ButtonBuilder()
          .setCustomId(`gameplus:${i}`)
          .setLabel(a.slice(0, 80))
          .setStyle(ButtonStyle.Primary),
      ),
    );
  } else {
    embed.setDescription("1〜6から数字を選んでください。残り3回。");
    row = createNumberGuessRow();
  }
  return { embeds: [embed], components: [row] };
}

// ------------------------------------------------------------
// Extended-game sessions keyed by message ID. A session expires after
// 120 seconds; only the player who started it may operate its buttons.
// ------------------------------------------------------------
export class ExtendedGameSessions {
  private sessions = new Map<string, ExtendedState>();

  constructor(
    private store: GameStore,
    private logger: Logger,
  ) {}

  async startFromButton(button: ButtonInteraction, game: ExtendedGameName): Promise<boolean> {
    const state = createExtendedState(game, button.user.id);
    this.sessions.set(button.message.id, state);
    await button.update(createExtendedPayload(state));
    setTimeout(() => {
      if (this.sessions.get(button.message.id) === state) {
        this.sessions.delete(button.message.id);
      }
    }, SESSION_TIMEOUT_MS).unref?.();
    return true;
  }

  // ------------------------------------------------------------
  // Returns true when the button belonged to an extended session.
  // ------------------------------------------------------------
  async handleButton(interaction: ButtonInteraction): Promise<boolean> {
    const state = this.sessions.get(interaction.message.id);
    if (!state || !interaction.customId.startsWith("gameplus:")) return false;
    if (interaction.user.id !== state.userId) {
      await interaction.reply({
        content: "❌ このゲームを開始したユーザー以外は操作できません。",
        flags: MessageFlags.Ephemeral,
      });
      return true;
    }

    const action = interaction.customId.split(":")[1] ?? "";
    try {
      if (state.game === "blackjack") {
        if (action === "hit") {
          hitBlackjack(state.data);
          if (state.data.total > 21) {
            const record = finishGame(this.store, {
              userId: interaction.user.id,
              username: interaction.user.username,
              game: "blackjack",
              result: "lose",
              metadata: {
                player: state.data.player,
                dealer: state.data.dealer,
              },
            });
            return this.finish(
              interaction,
              state,
              `💥 バースト！合計 **${state.data.total}**`,
              "lose",
              record,
            );
          }
          await interaction.update(createExtendedPayload(state));
          return true;
        }
        if (action === "stand") {
          const result = blackjackResult(state.data);
          const record = finishGame(this.store, {
            userId: interaction.user.id,
            username: interaction.user.username,
            game: "blackjack",
            result,
            metadata: { player: state.data.player, dealer: state.data.dealer },
          });
          return this.finish(
            interaction,
            state,
            `結果：あなた **${state.data.total}** / Dealer **${state.data.dealerTotal}**`,
            result,
            record,
          );
        }
      }

      if (state.game === "roulette" && ["red", "black", "green"].includes(action)) {
        const spin = spinRoulette();
        const result = spin.color === action ? "win" : "lose";
        const record = finishGame(this.store, {
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "roulette",
          result,
          metadata: { choice: action, number: spin.number, color: spin.color },
        });
        return this.finish(
          interaction,
          state,
          `出目：**${spin.number} ${spin.color}**\nあなたの選択：**${action}**`,
          result,
          record,
        );
      }

      if (state.game === "quiz") {
        const index = Number(action);
        const correct = index === state.data.correct;
        const result = correct ? "win" : "lose";
        const record = finishGame(this.store, {
          userId: interaction.user.id,
          username: interaction.user.username,
          game: "quiz",
          result,
          metadata: {
            question: state.data.q,
            choice: index,
            correct: state.data.correct,
          },
        });
        return this.finish(
          interaction,
          state,
          `${correct ? "🎉 正解！" : "❌ 不正解…"}\n正解：**${state.data.a[state.data.correct]}**`,
          result,
          record,
        );
      }

      if (state.game === "numberguess") {
        const number = Number(action);
        if (![1, 2, 3, 4, 5, 6].includes(number)) return true;
        state.data.tries++;
        if (number === state.data.answer) {
          const record = finishGame(this.store, {
            userId: interaction.user.id,
            username: interaction.user.username,
            game: "numberguess",
            result: "win",
            metadata: { answer: state.data.answer, tries: state.data.tries },
          });
          return this.finish(
            interaction,
            state,
            `🎯 正解！答えは **${state.data.answer}** でした。`,
            "win",
            record,
          );
        }
        if (state.data.tries >= 3) {
          const record = finishGame(this.store, {
            userId: interaction.user.id,
            username: interaction.user.username,
            game: "numberguess",
            result: "lose",
            metadata: { answer: state.data.answer, tries: state.data.tries },
          });
          return this.finish(
            interaction,
            state,
            `💥 3回使い切りました。答えは **${state.data.answer}** でした。`,
            "lose",
            record,
          );
        }
        const hint = number < state.data.answer ? "⬆️ もっと大きい" : "⬇️ もっと小さい";
        await interaction.update({
          embeds: [
            createExtendedEmbed(state).setDescription(
              `${hint}\n残り **${3 - state.data.tries}回**`,
            ),
          ],
          components: [createNumberGuessRow()],
        });
        return true;
      }
    } catch (error) {
      this.logger.error("❌ /game 拡張ゲーム処理:", error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: "❌ ゲーム処理中にエラーが発生しました。",
          flags: MessageFlags.Ephemeral,
        });
      }
    }
    return true;
  }

  private async finish(
    interaction: ButtonInteraction,
    state: ExtendedState,
    text: string,
    result: string,
    record: { points: number; data: UserRow },
  ): Promise<boolean> {
    this.sessions.delete(interaction.message.id);
    const icon = result === "win" ? "🎉" : result === "lose" ? "😢" : "🤝";
    const points = record.points >= 0 ? `+${record.points}pt` : `${record.points}pt`;
    const embed = createExtendedEmbed(state)
      .setDescription(`${text}\n\n${icon} **${result.toUpperCase()}**`)
      .addFields(
        { name: "ポイント変動", value: points, inline: true },
        {
          name: "所持ポイント",
          value: `${record.data.points}pt`,
          inline: true,
        },
      )
      .setTimestamp();
    await interaction.update({ embeds: [embed], components: [] });
    return true;
  }
}
