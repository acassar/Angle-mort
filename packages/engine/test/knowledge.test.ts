import { describe, expect, it } from "vitest";
import { Bot, createGame, endRound, getPlayer, notebook, playerView, possibleCodes, submitAction, announce, ranking } from "../src/index.js";

describe("déduction", () => {
  it("garde toujours le vrai code parmi les possibles", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = createGame(["a", "b", "c", "d", "e"], seed);
      const bots = new Map(s.players.map((p, i) => [p.id, new Bot("normal", seed * 10 + i)]));
      for (let r = 0; r < 6 && s.status === "playing"; r++) {
        for (const p of s.players) {
          const d = bots.get(p.id)!.decide(playerView(s, p.id));
          if (d.action) submitAction(s, p.id, d.action);
        }
        endRound(s);
        for (const p of s.players) {
          const codes = possibleCodes(playerView(s, p.id)).map((c) => c.join(","));
          expect(codes).toContain(getPlayer(s, p.id).code.join(","));
        }
      }
    }
  });

  it("le carnet se resserre au fil des manches", () => {
    const s = createGame(["a", "b"], 3);
    const before = notebook(playerView(s, "a")).reduce((n, l) => n + l.length, 0);
    const bot = new Bot("normal", 1);
    for (let r = 0; r < 4; r++) {
      const d = bot.decide(playerView(s, "a"));
      if (d.action) submitAction(s, "a", d.action);
      endRound(s);
    }
    const after = notebook(playerView(s, "a")).reduce((n, l) => n + l.length, 0);
    expect(after).toBeLessThan(before);
  });
});

describe("bots", () => {
  it.each([2, 4, 8])("terminent une partie à %i joueurs", (n) => {
    const s = createGame(Array.from({ length: n }, (_, i) => `b${i}`), 99 + n);
    const bots = new Map(s.players.map((p, i) => [p.id, new Bot(i % 2 ? "facile" : "normal", i)]));
    let guard = 0;
    // Le statut change dans announce() : on le relit via une fonction pour éviter un rétrécissement de type erroné.
    const isOver = () => s.status === "ended";
    while (s.status !== "ended" && guard++ < 100) {
      for (const p of s.players) {
        if (isOver()) break;
        const d = bots.get(p.id)!.decide(playerView(s, p.id));
        if (d.guess) announce(s, p.id, d.guess);
        else if (d.action) submitAction(s, p.id, d.action);
      }
      if (s.status === "playing") endRound(s);
    }
    expect(s.status).toBe("ended");
    expect(ranking(s)).toHaveLength(n);
  });
});
