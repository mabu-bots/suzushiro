// ------------------------------------------------------------
// Point table per game/result. A combination that is not listed here is
// an error, which surfaces caller typos instead of silently awarding 0.
// ------------------------------------------------------------

export type GameName =
  "blackjack" | "roulette" | "quiz" | "numberguess" | "dice" | "coin" | "rps" | "highlow" | "slots";

export type GameResult = "win" | "lose" | "draw" | "jackpot";

export const POINT_RULES: Record<GameName, Partial<Record<GameResult, number>>> = {
  blackjack: { win: 25, lose: -10, draw: 5 },
  roulette: { win: 20, lose: -10 },
  quiz: { win: 15, lose: -5 },
  numberguess: { win: 20, lose: -5 },
  dice: { win: 10, lose: -5, draw: 0 },
  coin: { win: 10, lose: -5, draw: 0 },
  rps: { win: 15, lose: -5, draw: 0 },
  highlow: { win: 20, lose: -5, draw: 0 },
  slots: { win: 15, lose: -5, draw: 0, jackpot: 50 },
};

export function getGamePoints(game: string, result: string): number {
  const rules = (POINT_RULES as Record<string, Partial<Record<string, number>>>)[game];
  if (!rules) {
    throw new Error(`Unknown game: ${game}`);
  }
  if (!Object.prototype.hasOwnProperty.call(rules, result)) {
    throw new Error(`Unknown result "${result}" for game "${game}"`);
  }
  return rules[result]!;
}

export function getGameRules(game: string): Partial<Record<GameResult, number>> | null {
  return (POINT_RULES as Record<string, Partial<Record<GameResult, number>>>)[game] ?? null;
}

export function getAllGameRules(): typeof POINT_RULES {
  return { ...POINT_RULES };
}

export function isValidGame(game: string): game is GameName {
  return Object.prototype.hasOwnProperty.call(POINT_RULES, game);
}

export function isValidResult(game: string, result: string): boolean {
  const rules = getGameRules(game);
  if (!rules) return false;
  return Object.prototype.hasOwnProperty.call(rules, result);
}
