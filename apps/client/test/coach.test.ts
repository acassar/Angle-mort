import { describe, expect, it } from "vitest";
import { placeCard } from "../src/components/Coach";

const card = { width: 420, height: 130 };
const inside = (p: { top: number; left: number }, vw: number, vh: number) =>
  p.top >= 0 && p.left >= 0 && p.top + card.height <= vh && p.left + card.width <= vw;
const overlaps = (p: { top: number; left: number }, r: { top: number; bottom: number; left: number; right: number }) =>
  p.left < r.right && p.left + card.width > r.left && p.top < r.bottom && p.top + card.height > r.top;

describe("placement de la bulle de visite", () => {
  it("se met à côté d'une colonne haute sur ordinateur, sans sortir de l'écran", () => {
    // Colonne des adversaires : presque toute la hauteur, à gauche.
    const rect = { top: 110, bottom: 780, left: 90, right: 410 };
    const p = placeCard(rect, card, 1475, 790);
    expect(inside(p, 1475, 790)).toBe(true);
    expect(overlaps(p, rect)).toBe(false);
    expect(p.left).toBeGreaterThan(rect.right);
  });

  it("se met sous une zone du haut sur mobile", () => {
    const rect = { top: 70, bottom: 180, left: 12, right: 378 };
    const p = placeCard(rect, { width: 366, height: 130 }, 390, 844);
    expect(p.top).toBeGreaterThan(rect.bottom);
  });

  it("se met au-dessus d'une zone du bas", () => {
    const rect = { top: 760, bottom: 820, left: 12, right: 378 };
    const p = placeCard(rect, { width: 366, height: 130 }, 390, 844);
    expect(p.top + 130).toBeLessThan(rect.top);
  });

  it("reste dans l'écran quand la zone couvre tout", () => {
    const p = placeCard({ top: 0, bottom: 790, left: 0, right: 1475 }, card, 1475, 790);
    expect(inside(p, 1475, 790)).toBe(true);
  });
});
