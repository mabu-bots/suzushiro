import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blackjackResult,
  dealerPlay,
  handTotal,
  hitBlackjack,
  startBlackjack,
} from "../src/domain/games/blackjack.js";
import { playCoin } from "../src/domain/games/coin.js";
import { playDice } from "../src/domain/games/dice.js";
import { playHighLow } from "../src/domain/games/highlow.js";
import { startNumberGuess } from "../src/domain/games/numberGuess.js";
import { QUIZ_QUESTIONS, randomQuizQuestion } from "../src/domain/games/quiz.js";
import { rouletteColor, spinRoulette } from "../src/domain/games/roulette.js";
import { playRps, rpsName } from "../src/domain/games/rps.js";
import { SLOT_SYMBOLS, playSlots } from "../src/domain/games/slots.js";

// --------------------------------------------------
// RNG returning the given values in order (cycling).
// --------------------------------------------------
function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

// --------------------------------------------------------
// RNG value that makes Math.floor(rng() * n) + 1 === face.
// --------------------------------------------------------
function face(faceValue: number, sides: number): number {
  return (faceValue - 1) / sides + 0.001;
}

test("dice: win/lose/draw follow the faces", () => {
  assert.deepEqual(playDice(sequence([face(6, 6), face(1, 6)])), {
    player: 6,
    bot: 1,
    result: "win",
  });
  assert.equal(playDice(sequence([face(1, 6), face(6, 6)])).result, "lose");
  assert.equal(playDice(sequence([face(3, 6), face(3, 6)])).result, "draw");
  for (let i = 0; i < 200; i++) {
    const dice = playDice();
    assert.ok(dice.player >= 1 && dice.player <= 6);
    assert.ok(dice.bot >= 1 && dice.bot <= 6);
  }
});

test("coin: below 0.5 is heads, otherwise tails", () => {
  assert.equal(
    playCoin(() => 0),
    "表",
  );
  assert.equal(
    playCoin(() => 0.4999),
    "表",
  );
  assert.equal(
    playCoin(() => 0.5),
    "裏",
  );
  assert.equal(
    playCoin(() => 0.9999),
    "裏",
  );
});

test("rps: full outcome matrix and display names", () => {
  const botAt = (index: number) => () => index / 3 + 0.001;
  // -----------------------------------------
  // bot order: rock(0), paper(1), scissors(2)
  // -----------------------------------------
  assert.equal(playRps("rock", botAt(2)).result, "win");
  assert.equal(playRps("rock", botAt(1)).result, "lose");
  assert.equal(playRps("rock", botAt(0)).result, "draw");
  assert.equal(playRps("paper", botAt(0)).result, "win");
  assert.equal(playRps("paper", botAt(2)).result, "lose");
  assert.equal(playRps("scissors", botAt(1)).result, "win");
  assert.equal(playRps("scissors", botAt(0)).result, "lose");
  assert.equal(rpsName("rock"), "✊ グー");
  assert.equal(rpsName("paper"), "✋ パー");
  assert.equal(rpsName("scissors"), "✌️ チョキ");
  const game = playRps("rock", botAt(2));
  assert.equal(game.playerName, "✊ グー");
  assert.equal(game.botName, "✌️ チョキ");
});

test("highlow: prediction, opposite, and equal cards draw", () => {
  assert.deepEqual(playHighLow("high", sequence([face(3, 13), face(10, 13)])), {
    first: 3,
    second: 10,
    result: "win",
  });
  assert.equal(playHighLow("low", sequence([face(3, 13), face(10, 13)])).result, "lose");
  assert.equal(playHighLow("low", sequence([face(10, 13), face(3, 13)])).result, "win");
  assert.equal(playHighLow("high", sequence([face(7, 13), face(7, 13)])).result, "draw");
  assert.equal(playHighLow("low", sequence([face(7, 13), face(7, 13)])).result, "draw");
});

test("slots: three of a kind is jackpot, a pair wins, otherwise lose", () => {
  const pick = (index: number) => index / SLOT_SYMBOLS.length + 0.001;
  const jackpot = playSlots(sequence([pick(0), pick(0), pick(0)]));
  assert.equal(jackpot.outcome, "jackpot");
  assert.equal(jackpot.points, 50);
  assert.deepEqual(jackpot.result, ["🍒", "🍒", "🍒"]);

  const pair = playSlots(sequence([pick(1), pick(2), pick(1)]));
  assert.equal(pair.outcome, "win");
  assert.equal(pair.points, 15);

  const lose = playSlots(sequence([pick(0), pick(1), pick(2)]));
  assert.equal(lose.outcome, "lose");
  assert.equal(lose.points, 0);

  for (let i = 0; i < 200; i++) {
    const slots = playSlots();
    assert.equal(slots.result.length, 3);
    if (slots.outcome === "jackpot") assert.equal(slots.points, 50);
  }
});

test("blackjack handTotal counts aces as 11 unless that busts", () => {
  assert.equal(handTotal([11, 6]), 17);
  assert.equal(handTotal([11, 11, 9]), 21);
  assert.equal(handTotal([5, 6, 11]), 12);
  assert.equal(handTotal([11, 11]), 12);
  assert.equal(handTotal([10, 10, 5]), 25);
  assert.equal(handTotal([]), 0);
});

test("blackjack start/hit/dealerPlay/result with a fixed shoe", () => {
  const card = (value: number) => (value - 1) / 11 + 0.001;
  const state = startBlackjack(sequence([card(10), card(9), card(10), card(7)]));
  assert.deepEqual(state.player, [10, 9]);
  assert.deepEqual(state.dealer, [10, 7]);
  assert.equal(state.total, 19);
  assert.equal(state.dealerTotal, 17);

  hitBlackjack(state, sequence([card(2)]));
  assert.equal(state.total, 21);

  const dealerState = startBlackjack(sequence([card(10), card(8), card(5), card(6)]));
  dealerPlay(dealerState, sequence([card(10)]));
  assert.deepEqual(dealerState.dealer, [5, 6, 10]);
  assert.equal(dealerState.dealerTotal, 21);

  // --------------------------------------------------
  // Player bust loses immediately without dealer play.
  // --------------------------------------------------
  const bust = {
    player: [10, 10, 5],
    dealer: [5, 6],
    total: 25,
    dealerTotal: 11,
  };
  assert.equal(blackjackResult(bust, sequence([card(10)])), "lose");
  assert.deepEqual(bust.dealer, [5, 6]);

  const win = { player: [10, 10], dealer: [10, 9], total: 20, dealerTotal: 19 };
  assert.equal(blackjackResult(win), "win");
  const draw = { player: [10, 9], dealer: [10, 9], total: 19, dealerTotal: 19 };
  assert.equal(blackjackResult(draw), "draw");
  const dealerBust = {
    player: [10, 8],
    dealer: [10, 6],
    total: 18,
    dealerTotal: 16,
  };
  assert.equal(blackjackResult(dealerBust, sequence([card(10)])), "win");
});

test("roulette: color mapping for every number and spin range", () => {
  assert.equal(rouletteColor(0), "green");
  const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  for (let n = 1; n <= 36; n++) {
    assert.equal(rouletteColor(n), reds.includes(n) ? "red" : "black", `${n}`);
  }
  assert.deepEqual(
    spinRoulette(() => 0),
    { number: 0, color: "green" },
  );
  assert.equal(spinRoulette(() => 0.9999).number, 36);
  for (let i = 0; i < 200; i++) {
    const spin = spinRoulette();
    assert.ok(spin.number >= 0 && spin.number <= 36);
    assert.equal(spin.color, rouletteColor(spin.number));
  }
});

test("quiz: questions are well-formed and selection is in range", () => {
  assert.equal(QUIZ_QUESTIONS.length, 5);
  for (const question of QUIZ_QUESTIONS) {
    assert.equal(question.a.length, 4);
    assert.ok(question.correct >= 0 && question.correct < 4);
    assert.ok(question.a[question.correct]);
  }
  assert.equal(
    randomQuizQuestion(() => 0),
    QUIZ_QUESTIONS[0],
  );
  assert.equal(
    randomQuizQuestion(() => 0.9999),
    QUIZ_QUESTIONS[4],
  );
});

test("numberGuess: answer in 1..6, tries start at 0", () => {
  assert.deepEqual(
    startNumberGuess(() => 0),
    { answer: 1, tries: 0 },
  );
  assert.deepEqual(
    startNumberGuess(() => 0.9999),
    { answer: 6, tries: 0 },
  );
  for (let i = 0; i < 100; i++) {
    const guess = startNumberGuess();
    assert.ok(guess.answer >= 1 && guess.answer <= 6);
    assert.equal(guess.tries, 0);
  }
});
