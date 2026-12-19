import type { GameStore, UserRow } from "../platform/gameStore.js";
import { getGamePoints } from "./points.js";

// ------------------------------------------------------------
// Finish an extended game: look up the point delta and record the
// result. Throws (via the store) when the balance would go negative.
// ------------------------------------------------------------
export function finishGame(
  store: GameStore,
  input: {
    userId: string;
    username: string;
    game: string;
    result: string;
    metadata?: unknown;
  },
): { points: number; data: UserRow } {
  const points = getGamePoints(input.game, input.result);
  const data = store.recordGame({
    userId: input.userId,
    username: input.username,
    game: input.game,
    result: input.result,
    points,
    metadata: input.metadata ?? null,
  });
  return { points, data };
}
