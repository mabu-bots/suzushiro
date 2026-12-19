import type { Rng } from "../rng.js";

export interface RandomMessage {
  type: string;
  text: string;
}

export const MESSAGES: RandomMessage[] = [
  { type: "🍀 ラッキー", text: "今日は小さな挑戦がいい結果につながるかも！" },
  { type: "😂 ネタ", text: "今日は何をしてもだいたいヨシ！" },
  { type: "💪 励まし", text: "無理しなくても大丈夫。ちょっとずつ進もう！" },
  { type: "🤔 謎の一言", text: "冷蔵庫を開けると、何かが起こるかもしれない。" },
  { type: "😴 ひとやすみ", text: "今日は少し休むのも立派な仕事です。" },
  { type: "✨ 名言っぽい", text: "迷ったら、とりあえずやってみよう。" },
  { type: "🐱 にゃんこ", text: "にゃーん。今日はそれでいい。" },
  { type: "🎮 ゲーム", text: "今日はセーブを忘れずに。" },
  { type: "🍜 食欲", text: "何か美味しいものを食べると幸せになれそう。" },
  { type: "🌱 成長", text: "昨日の自分より1ミリだけ前へ進もう。" },
];

// =================================
// 2. 激レアメッセージ
// 👑 5%の確率でこちらから選ばれる。
// =================================
export const RARE_MESSAGES: string[] = [
  "今日は何をやってもうまくいく……かもしれない！",
  "すごく良いことが起こる予感！",
  "このメッセージを見たあなたは超ラッキー！",
  "今日は主人公の日です。",
  "何か新しいことを始めるなら今日！",
];

// ------------------------------------
// 5% of draws come from the rare list.
// ------------------------------------
export function getRandomMessage(rng: Rng = Math.random): RandomMessage {
  if (rng() < 0.05) {
    const text = RARE_MESSAGES[Math.floor(rng() * RARE_MESSAGES.length)]!;
    return { type: "👑 激レア", text };
  }
  return MESSAGES[Math.floor(rng() * MESSAGES.length)]!;
}
