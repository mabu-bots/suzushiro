import type { Rng } from "../rng.js";

export function playCoin(rng: Rng = Math.random): "表" | "裏" {
  return rng() < 0.5 ? "表" : "裏";
}
