import { describe, expect, it } from "vitest";
import { Bot, autoStruck, beaconHints, commonKnowledge, createGame, endRound, getPlayer, notebook, playerView, possibleCodes, submitAction, announce, ranking, type Signal } from "../src/index.js";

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

describe("indices sous les balises", () => {
  // Table fixe : 1..8, fréquences alternées rouge/ambre, phases n % 3.
  const signals = [{ n: 0, freq: "rouge", phase: 0 }, ...Array.from({ length: 8 }, (_, i) => ({ n: i + 1, freq: i % 2 === 0 ? "rouge" : "ambre", phase: (i + 1) % 3 }))] as Signal[];

  it("donne l'intervalle, les phases et la parité, en tenant compte de l'ordre de la file", () => {
    // rouge = 1,3,5,7 ; ambre = 2,4,6,8. File : rouge puis ambre.
    const [r, a] = beaconHints(["rouge", "ambre"], signals, new Set([7]));
    // L'ambre doit dépasser le plus petit rouge possible : 2 reste ; le rouge doit rester sous le plus grand ambre.
    expect(r!.candidates).toEqual([1, 3, 5]);
    expect(a!.candidates).toEqual([2, 4, 6, 8]);
    expect(r!.parity).toBe("odd");
    expect(a!.parity).toBe("even");
    expect(r!.phases).toEqual([0, 1, 2]);
    const [r2, a2] = beaconHints(["rouge", "ambre"], signals, new Set([2, 4, 6, 3]));
    expect(a2!.candidates).toEqual([8]);
    expect(r2!.candidates).toEqual([1, 5, 7]);
    const [r3] = beaconHints(["ambre", "rouge"], signals, new Set([1, 3, 5, 2, 4]));
    expect(r3!.candidates).toEqual([6]);
  });

  it("applique les réponses aux indices, à partir de la seule grille rayée", () => {
    // 1..16, fréquences en boucle rouge, ambre, vert, bleu ; phases n % 3.
    const freqs = ["rouge", "ambre", "vert", "bleu"] as const;
    const table = [{ n: 0, freq: "rouge", phase: 0 }, ...Array.from({ length: 16 }, (_, i) => ({ n: i + 1, freq: freqs[i % 4]!, phase: (i + 1) % 3 }))] as Signal[];
    const file = ["rouge", "ambre", "vert", "bleu"] as const;
    // Sans réponse : rien de rayé, tout reste possible dans l'ordre de la file.
    expect(beaconHints(file, table, new Set()).map((h) => h.candidates)).toEqual([[1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [4, 8, 12, 16]]);
    // « Le 12 est plus grand que toutes tes balises » et « Ta 2e balise est paire » (toutes les ambres sont paires ici : on prend la 3e, impaire).
    const hints = beaconHints(file, table, new Set(), [
      { kind: "situer", signal: 12, below: 4 },
      { kind: "echo", beacon: 2, even: false },
    ]);
    expect(Math.max(...hints.flatMap((h) => h.candidates))).toBeLessThan(12);
    expect(hints[2]!.parity).toBe("odd");
    expect(hints[3]!.candidates).toEqual([4, 8]);
    // Un numéro rayé à tort compte quand même : rayer le 1 et le 5 retire ces rouges, même si c'est faux.
    const struck = beaconHints(file, table, new Set([1, 5]), [{ kind: "situer", signal: 16, below: 4 }]);
    expect(struck.map((h) => h.candidates)).toEqual([[9], [10], [11], [12]]);
  });

  it("l'aide automatique raye exactement ce que le carnet exclut, et l'intersection commune exclut sa propre file", () => {
    const s = createGame(["a", "b", "c"], 7);
    const v = playerView(s, "a");
    const struck = autoStruck(v);
    const hints = beaconHints(v.myBeacons.map((b) => b.freq), v.signals, struck);
    expect(hints.map((h) => h.candidates)).toEqual(notebook(v));
    const common = commonKnowledge(v, "b");
    for (const n of getPlayer(s, "c").code) expect(common.has(n)).toBe(true);
    for (const n of getPlayer(s, "b").code) expect(common.has(n)).toBe(false);
    const bHints = beaconHints(getPlayer(s, "b").code.map((n) => v.signals[n]!.freq), v.signals, common);
    getPlayer(s, "b").code.forEach((n, i) => expect(bHints[i]!.candidates).toContain(n));
  });
});
