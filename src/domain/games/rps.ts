import type { Rng } from "../rng.js";

export type RpsChoice = "rock" | "paper" | "scissors";

export const RPS_CHOICES: RpsChoice[] = ["rock", "paper", "scissors"];

const NAMES: Record<RpsChoice, string> = {
  rock: "✊ グー",
  paper: "✋ パー",
  scissors: "✌️ チョキ",
};

export function rpsName(choice: RpsChoice): string {
  return NAMES[choice];
}

export interface RpsResult {
  player: RpsChoice;
  bot: RpsChoice;
  result: "win" | "lose" | "draw";
  playerName: string;
  botName: string;
}

export function playRps(player: RpsChoice, rng: Rng = Math.random): RpsResult {
  const bot = RPS_CHOICES[Math.floor(rng() * RPS_CHOICES.length)]!;
  let result: RpsResult["result"];
  if (player === bot) {
    result = "draw";
  } else if (
    (player === "rock" && bot === "scissors") ||
    (player === "paper" && bot === "rock") ||
    (player === "scissors" && bot === "paper")
  ) {
    result = "win";
  } else {
    result = "lose";
  }
  return {
    player,
    bot,
    result,
    playerName: rpsName(player),
    botName: rpsName(bot),
  };
}
