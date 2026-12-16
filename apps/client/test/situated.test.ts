import { describe, expect, it } from "vitest";
import type { Answer } from "@angle-mort/engine";
import { situatedByGap } from "../src/situated";

describe("signaux situés", () => {
  it("range chaque signal situé dans son intervalle, trié, sans doublon", () => {
    const answers: Answer[] = [
      { kind: "situer", signal: 30, below: 2 },
      { kind: "comparer", signal: 12, beacon: 1, samePhase: true },
      { kind: "situer", signal: 5, below: 0 },
      { kind: "situer", signal: 22, below: 2 },
      { kind: "echo", beacon: 0, even: false },
      { kind: "situer", signal: 30, below: 2 },
      { kind: "situer", signal: 47, below: 4 },
    ];
    expect(situatedByGap(answers, 4)).toEqual([[5], [], [22, 30], [], [47]]);
  });

  it("ne garde rien sans réponse Situer", () => {
    expect(situatedByGap([], 4)).toEqual([[], [], [], [], []]);
  });
});
