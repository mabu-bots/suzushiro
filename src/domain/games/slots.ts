import type { Rng } from "../rng.js";

export const SLOT_SYMBOLS = ["🍒", "🍋", "🍊", "🍇", "🔔", "⭐", "7️⃣"];

export interface SlotsResult {
  result: [string, string, string];
  // ------------------------------------------------------------
  // Display hint; the awarded amount comes from the point table.
  // ------------------------------------------------------------
  points: number;
  outcome: "jackpot" | "win" | "lose";
}

export function spinSlots(rng: Rng = Math.random): [string, string, string] {
  const reel = () => SLOT_SYMBOLS[Math.floor(rng() * SLOT_SYMBOLS.length)]!;
  return [reel(), reel(), reel()];
}

// --------------------------------------------------
// Three of a kind is the jackpot, any pair is a win.
// --------------------------------------------------
export function playSlots(rng: Rng = Math.random): SlotsResult {
  const result = spinSlots(rng);
  let points = 0;
  let outcome: SlotsResult["outcome"] = "lose";
  if (result[0] === result[1] && result[1] === result[2]) {
    points = 50;
    outcome = "jackpot";
  } else if (result[0] === result[1] || result[1] === result[2] || result[0] === result[2]) {
    points = 15;
    outcome = "win";
  }
  return { result, points, outcome };
}
