import type { Rng } from "../rng.js";

export const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type RouletteColor = "red" | "black" | "green";

export interface RouletteSpin {
  number: number;
  color: RouletteColor;
}

export function rouletteColor(number: number): RouletteColor {
  return number === 0 ? "green" : ROULETTE_RED.has(number) ? "red" : "black";
}

export function spinRoulette(rng: Rng = Math.random): RouletteSpin {
  const number = Math.floor(rng() * 37);
  return { number, color: rouletteColor(number) };
}
