import type { Rng } from "../rng.js";

export type HighLowChoice = "high" | "low";

export interface HighLowResult {
  first: number;
  second: number;
  result: "win" | "lose" | "draw";
}

function drawCard(rng: Rng): number {
  return Math.floor(rng() * 13) + 1;
}

// -----------------------------------------------
// Equal cards are a draw regardless of the guess.
// -----------------------------------------------
export function playHighLow(choice: HighLowChoice, rng: Rng = Math.random): HighLowResult {
  const first = drawCard(rng);
  const second = drawCard(rng);
  let result: HighLowResult["result"];
  if (first === second) {
    result = "draw";
  } else if (choice === "high" && second > first) {
    result = "win";
  } else if (choice === "low" && second < first) {
    result = "win";
  } else {
    result = "lose";
  }
  return { first, second, result };
}
