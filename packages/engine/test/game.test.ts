import { describe, expect, it } from "vitest";
import {
  FREQUENCIES,
  GameError,
  announce,
  createGame,
  defaultConfig,
  endRound,
  getPlayer,
  playerView,
  ranking,
  submitAction,
  waitingFor,
  type Guess,
} from "../src/index.js";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const codeOf = (state: ReturnType<typeof createGame>, id: string) => [...getPlayer(state, id).code] as unknown as Guess;

describe("config", () => {
  it("adapte le paquet à la taille de la table", () => {
    expect(defaultConfig(2).signalsPerFrequency).toBe(12);
    expect(defaultConfig(4).signalsPerFrequency).toBe(12);
    expect(defaultConfig(5).signalsPerFrequency).toBe(15);
    expect(defaultConfig(6).signalsPerFrequency).toBe(15);
    expect(defaultConfig(7).signalsPerFrequency).toBe(18);
    expect(defaultConfig(8).signalsPerFrequency).toBe(18);
  });
  it("podium à 3 à partir de 5 joueurs", () => {
    expect(defaultConfig(4).podiumSize).toBe(1);
    expect(defaultConfig(5).podiumSize).toBe(3);
  });
  it("refuse moins de 2 ou plus de 8 joueurs", () => {
    expect(() => defaultConfig(1)).toThrow(RangeError);
    expect(() => defaultConfig(9)).toThrow(RangeError);
  });
});

describe("mise en place", () => {
  it("est déterministe pour une même graine", () => {
    expect(createGame(ids(4), 42)).toEqual(createGame(ids(4), 42));
    expect(createGame(ids(4), 42)).not.toEqual(createGame(ids(4), 43));
  });

  it.each([2, 5, 8])("distribue des codes valides à %i joueurs", (n) => {
    const s = createGame(ids(n), 7);
    const total = s.config.signalsPerFrequency * 4;
    expect(s.signals).toHaveLength(total + 1);
    for (const f of FREQUENCIES) expect(s.signals.filter((x) => x.n > 0 && x.freq === f)).toHaveLength(s.config.signalsPerFrequency);
    const all = new Set<number>();
    for (const p of s.players) {
      expect([...p.code]).toEqual([...p.code].sort((a, b) => a - b));
      expect(new Set(p.code.map((c) => s.signals[c]!.freq)).size).toBe(4);
      p.code.forEach((c) => all.add(c));
    }
    s.radar.forEach((c) => all.add(c));
    s.pile.forEach((c) => all.add(c));
    expect(all.size).toBe(total);
  });

  it("démarre à la manche 1 avec 4 signaux sur le radar", () => {
    const s = createGame(ids(3), 1);
    expect(s.round).toBe(1);
    expect(s.radar).toHaveLength(4);
    expect(s.status).toBe("playing");
  });
});

describe("actions", () => {
  it("répond correctement à Situer, Comparer et Écho", () => {
    const s = createGame(ids(2), 3);
    const p = getPlayer(s, "p1");
    const signal = s.radar[0]!;
    submitAction(s, "p1", { kind: "situer", signal });
    submitAction(s, "p2", { kind: "comparer", signal, beacon: 2 });
    const answers = endRound(s);
    expect(answers.get("p1")).toEqual({ kind: "situer", signal, below: p.code.filter((n) => n < signal).length });
    const p2 = getPlayer(s, "p2");
    expect(answers.get("p2")).toEqual({
      kind: "comparer",
      signal,
      beacon: 2,
      samePhase: s.signals[p2.code[2]!]!.phase === s.signals[signal]!.phase,
    });
    submitAction(s, "p1", { kind: "echo", beacon: 1 });
    expect(endRound(s).get("p1")).toEqual({ kind: "echo", beacon: 1, even: p.code[1]! % 2 === 0 });
    expect(p.echoLeft).toBe(1);
    expect(p.answers).toHaveLength(2);
  });

  it("refuse les actions invalides", () => {
    const s = createGame(ids(2), 3);
    const off = s.pile[0]!;
    const err = (fn: () => void) => {
      try {
        fn();
      } catch (e) {
        return (e as GameError).code;
      }
      return null;
    };
    expect(err(() => submitAction(s, "zz", { kind: "situer", signal: s.radar[0]! }))).toBe("unknown_player");
    expect(err(() => submitAction(s, "p1", { kind: "situer", signal: off }))).toBe("signal_not_on_radar");
    expect(err(() => submitAction(s, "p1", { kind: "echo", beacon: 4 }))).toBe("invalid_beacon");
    submitAction(s, "p1", { kind: "situer", signal: s.radar[0]! });
    expect(err(() => submitAction(s, "p1", { kind: "situer", signal: s.radar[0]! }))).toBe("already_acted");
    expect(waitingFor(s)).toEqual(["p2"]);
  });

  it("limite les Échos à 2 par partie", () => {
    const s = createGame(ids(2), 5);
    for (let i = 0; i < 2; i++) {
      submitAction(s, "p1", { kind: "echo", beacon: 0 });
      endRound(s);
    }
    expect(() => submitAction(s, "p1", { kind: "echo", beacon: 0 })).toThrow(GameError);
  });

  it("garde au plus 5 signaux sur le radar et archive les plus anciens", () => {
    const s = createGame(ids(2), 9);
    const first = s.radar[0]!;
    endRound(s);
    endRound(s);
    expect(s.radar).toHaveLength(5);
    expect(s.archives).toEqual([first]);
  });
});

describe("annonces", () => {
  it("une annonce juste fait gagner et termine une partie à 4", () => {
    const s = createGame(ids(4), 11);
    const r = announce(s, "p3", codeOf(s, "p3"));
    expect(r).toMatchObject({ correct: 4, decoded: true });
    expect(s.status).toBe("ended");
    expect(s.winners).toEqual(["p3"]);
    expect(ranking(s)[0]).toMatchObject({ id: "p3", place: 1 });
  });

  it("une annonce ratée brouille 2 manches, la 2e élimine", () => {
    const s = createGame(ids(2), 12);
    const code = codeOf(s, "p1");
    const wrong = [code[0], code[1], code[2], 999] as unknown as Guess;
    const r = announce(s, "p1", wrong);
    expect(r).toMatchObject({ correct: 3, decoded: false, eliminated: false, jammedThrough: 3 });
    expect(() => submitAction(s, "p1", { kind: "situer", signal: s.radar[0]! })).toThrow(GameError);
    // Brouillé pour le reste de la manche 1, puis les manches 2 et 3.
    endRound(s);
    endRound(s);
    expect(waitingFor(s)).toEqual(["p2"]);
    endRound(s);
    expect(waitingFor(s)).toEqual(["p1", "p2"]);
    announce(s, "p1", wrong);
    expect(getPlayer(s, "p1").eliminated).toBe(true);
    expect(s.status).toBe("playing");
  });

  it("continue jusqu'au podium de 3 à partir de 5 joueurs", () => {
    const s = createGame(ids(6), 13);
    announce(s, "p1", codeOf(s, "p1"));
    announce(s, "p4", codeOf(s, "p4"));
    expect(s.status).toBe("playing");
    expect(() => submitAction(s, "p1", { kind: "situer", signal: s.radar[0]! })).toThrow(GameError);
    announce(s, "p2", codeOf(s, "p2"));
    expect(s.status).toBe("ended");
    expect(ranking(s).slice(0, 3).map((e) => e.id)).toEqual(["p1", "p4", "p2"]);
  });

  it("passe aux annonces finales après 20 manches et classe aux balises justes", () => {
    const s = createGame(ids(3), 14);
    while (s.status === "playing") endRound(s);
    expect(s.status).toBe("final");
    expect(s.round).toBe(20);
    const c1 = codeOf(s, "p1");
    const c2 = codeOf(s, "p2");
    announce(s, "p1", [c1[0], c1[1], 0, 0]);
    announce(s, "p2", [c2[0], c2[1], c2[2], 0]);
    expect(s.status).toBe("final");
    announce(s, "p3", [0, 0, 0, 0]);
    expect(s.status).toBe("ended");
    expect(ranking(s).map((e) => [e.id, e.place])).toEqual([
      ["p2", 1],
      ["p1", 2],
      ["p3", 3],
    ]);
  });

  it("donne la même place aux ex aequo", () => {
    const s = createGame(ids(3), 15);
    while (s.status === "playing") endRound(s);
    for (const id of ids(3)) announce(s, id, [0, 0, 0, 0]);
    expect(ranking(s).map((e) => e.place)).toEqual([1, 1, 1]);
  });
});

describe("vue joueur", () => {
  it("ne contient jamais le code du joueur pendant la partie", () => {
    const s = createGame(ids(3), 16);
    const v = playerView(s, "p2");
    const own = getPlayer(s, "p2").code;
    expect(v.players.find((p) => p.id === "p2")!.code).toBeNull();
    expect(v.myBeacons.every((b) => b.n === null)).toBe(true);
    expect(v.players.find((p) => p.id === "p1")!.code).toEqual([...getPlayer(s, "p1").code]);
    expect(JSON.stringify({ ...v, signals: [] })).not.toContain(`"code":[${own.join(",")}]`);
    expect(v.myBeacons.map((b) => b.freq)).toEqual(own.map((n) => s.signals[n]!.freq));
  });

  it("révèle tout en fin de partie", () => {
    const s = createGame(ids(2), 17);
    announce(s, "p1", codeOf(s, "p1"));
    const v = playerView(s, "p2");
    expect(v.myBeacons.map((b) => b.n)).toEqual([...getPlayer(s, "p2").code]);
  });
});
