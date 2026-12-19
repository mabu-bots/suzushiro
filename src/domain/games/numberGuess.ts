import type { Rng } from "../rng.js";

export interface NumberGuessState {
  answer: number;
  tries: number;
}

export function startNumberGuess(rng: Rng = Math.random): NumberGuessState {
  return { answer: Math.floor(rng() * 6) + 1, tries: 0 };
}
