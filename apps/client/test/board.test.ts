import { describe, expect, it } from "vitest";
import { seatAround, seatCounts } from "../src/board";

describe("plateau ordinateur", () => {
  it("place tout le monde en haut jusqu'à 3 adversaires", () => {
    expect(seatCounts(1)).toEqual({ left: 0, top: 1, right: 0 });
    expect(seatCounts(3)).toEqual({ left: 0, top: 3, right: 0 });
  });

  it("ouvre les côtés à partir de 4 adversaires, deux par côté à 7", () => {
    expect(seatCounts(4)).toEqual({ left: 1, top: 2, right: 1 });
    expect(seatCounts(5)).toEqual({ left: 1, top: 3, right: 1 });
    expect(seatCounts(6)).toEqual({ left: 1, top: 4, right: 1 });
    expect(seatCounts(7)).toEqual({ left: 2, top: 3, right: 2 });
  });

  it("garde chaque adversaire une seule fois, dans le sens des aiguilles d'une montre", () => {
    for (let n = 1; n <= 7; n++) {
      const others = Array.from({ length: n }, (_, i) => i);
      const s = seatAround(others);
      expect([...s.left, ...s.top, ...s.right].sort()).toEqual(others);
    }
    // À 7 : 0 et 1 à gauche (1 en haut), 2 à 4 en haut, 5 et 6 à droite.
    expect(seatAround([0, 1, 2, 3, 4, 5, 6])).toEqual({ left: [1, 0], top: [2, 3, 4], right: [5, 6] });
  });
});
