import type { Rng } from "../rng.js";

// ------------------------------------------------------------
// Hands are arrays of card values; 11 counts as an ace and is re-counted
// as 1 when the total would bust.
// ------------------------------------------------------------

export interface BlackjackState {
  player: number[];
  dealer: number[];
  total: number;
  dealerTotal: number;
}

export function drawCard(rng: Rng = Math.random): number {
  return Math.floor(rng() * 11) + 1;
}

export function handTotal(hand: number[]): number {
  let total = hand.reduce((a, b) => a + b, 0);
  let aces = hand.filter((v) => v === 11).length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

export function startBlackjack(rng: Rng = Math.random): BlackjackState {
  const player = [drawCard(rng), drawCard(rng)];
  const dealer = [drawCard(rng), drawCard(rng)];
  return {
    player,
    dealer,
    total: handTotal(player),
    dealerTotal: handTotal(dealer),
  };
}

export function hitBlackjack(state: BlackjackState, rng: Rng = Math.random): BlackjackState {
  state.player.push(drawCard(rng));
  state.total = handTotal(state.player);
  return state;
}

// ----------------------------------------
// Dealer draws until reaching at least 17.
// ----------------------------------------
export function dealerPlay(state: BlackjackState, rng: Rng = Math.random): BlackjackState {
  while (handTotal(state.dealer) < 17) state.dealer.push(drawCard(rng));
  state.dealerTotal = handTotal(state.dealer);
  return state;
}

export function blackjackResult(
  state: BlackjackState,
  rng: Rng = Math.random,
): "win" | "lose" | "draw" {
  if (state.total > 21) return "lose";
  dealerPlay(state, rng);
  if (state.dealerTotal > 21) return "win";
  if (state.total > state.dealerTotal) return "win";
  if (state.total < state.dealerTotal) return "lose";
  return "draw";
}
