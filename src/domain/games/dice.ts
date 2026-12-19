import type { Rng } from "../rng.js";

export interface DiceResult {
  player: number;
  bot: number;
  result: "win" | "lose" | "draw";
}

export function playDice(rng: Rng = Math.random): DiceResult {
  const player = Math.floor(rng() * 6) + 1;
  const bot = Math.floor(rng() * 6) + 1;
  const result = player > bot ? "win" : player < bot ? "lose" : "draw";
  return { player, bot, result };
}
