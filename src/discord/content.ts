import { EmbedBuilder, SlashCommandBuilder, type User } from "discord.js";
import { drawOmikuji } from "../domain/content/omikuji.js";
import { getRandomMessage } from "../domain/content/random.js";
import { getTodayContent } from "../domain/content/today.js";

export const contentCommandBuilders = [
  new SlashCommandBuilder().setName("omikuji").setDescription("今日のおみくじを引きます"),
  new SlashCommandBuilder().setName("random").setDescription("今日のひとことガチャを引きます"),
  new SlashCommandBuilder().setName("today").setDescription("今日の○○を占います"),
];

// ------------------------------------------------------------
// Exact-match text commands (require the Message Content intent).
// ------------------------------------------------------------
export const PREFIX_COMMANDS = new Map<string, string>([
  ["!omikuji", "omikuji"],
  ["おみくじ", "omikuji"],
  ["random", "random"],
  ["ランダム", "random"],
  ["today", "today"],
  ["今日", "today"],
]);

export function createOmikujiEmbed(user: User): EmbedBuilder {
  const fortune = drawOmikuji();
  return new EmbedBuilder()
    .setTitle(`🔮 ${user.username} さんの運勢`)
    .setAuthor({ name: fortune.result })
    .setColor(fortune.color)
    .setDescription(`****\n${fortune.description}`)
    .addFields(fortune.fields)
    .setTimestamp();
}

export function createRandomMessage(): string {
  const result = getRandomMessage();
  return `🎲 **今日のひとことガチャ**\n\n${result.type}\n> ${result.text}`;
}

export function createTodayMessage(): string {
  const result = getTodayContent();
  return `🌞 **今日の○○**\n\n${result.type}\n> ${result.text}`;
}
