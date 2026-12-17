import { describe, expect, it } from "vitest";
import { announceCue, countdownCue, viewCues, type CueFrame } from "../src/audio/cues";
import { DEFAULT_PREFS, parsePrefs, sliderGain } from "../src/audio/prefs";

type Status = CueFrame["view"]["status"];
const frame = (o: { status?: Status; round?: number; acted?: string[]; revealing?: boolean; winners?: string[]; preparing?: boolean } = {}): CueFrame => ({
  view: {
    me: "a",
    status: o.status ?? "playing",
    round: o.round ?? 1,
    winners: o.winners ?? [],
    players: ["a", "b", "c"].map((id) => ({ id, code: null, echoLeft: 2, jammed: false, eliminated: false, decodedAtRound: null, hasActed: (o.acted ?? []).includes(id), claim: null, vote: null })),
  },
  revealing: o.revealing ?? false,
  preparing: o.preparing ?? false,
});

describe("sons de la partie", () => {
  it("salue le début de partie, mais se tait en reprenant une partie en cours", () => {
    expect(viewCues(null, frame({ round: 1 }))).toEqual(["start"]);
    expect(viewCues(null, frame({ round: 1, acted: ["b"] }))).toEqual([]);
    expect(viewCues(null, frame({ round: 4 }))).toEqual([]);
    expect(viewCues(null, frame({ status: "final", round: 20 }))).toEqual([]);
  });

  it("se tait pendant la préparation et donne le départ à sa fin", () => {
    expect(viewCues(null, frame({ preparing: true }))).toEqual([]);
    expect(viewCues(frame({ preparing: true }), frame({ preparing: true }))).toEqual([]);
    expect(viewCues(frame({ preparing: true }), frame())).toEqual(["start"]);
  });

  it("annonce la nouvelle manche, la révélation et les annonces finales", () => {
    expect(viewCues(frame({ round: 1 }), frame({ round: 2 }))).toEqual(["round"]);
    expect(viewCues(frame(), frame({ revealing: true }))).toEqual(["reveal"]);
    // Le dernier coup déclenche la révélation : un seul son.
    expect(viewCues(frame({ acted: ["b"] }), frame({ acted: ["a", "b"], revealing: true }))).toEqual(["reveal"]);
    expect(viewCues(frame({ round: 20 }), frame({ round: 20, status: "final" }))).toEqual(["final"]);
  });

  it("distingue mon coup de celui des autres, une seule fois", () => {
    expect(viewCues(frame(), frame({ acted: ["a"] }))).toEqual(["send"]);
    expect(viewCues(frame(), frame({ acted: ["b", "c"] }))).toEqual(["otherActed"]);
    expect(viewCues(frame({ acted: ["b"] }), frame({ acted: ["b"] }))).toEqual([]);
    // Nouvelle manche : les coups remis à zéro ne déclenchent rien d'autre que la manche.
    expect(viewCues(frame({ acted: ["a", "b"] }), frame({ round: 2 }))).toEqual(["round"]);
  });

  it("joue victoire ou fin selon le classement, puis se tait", () => {
    expect(viewCues(frame(), frame({ status: "ended", winners: ["a"] }))).toEqual(["win"]);
    expect(viewCues(frame(), frame({ status: "ended", winners: ["b"] }))).toEqual(["end"]);
    expect(viewCues(frame({ status: "ended" }), frame({ status: "ended", winners: ["a"] }))).toEqual([]);
  });

  it("donne le son des annonces, les miennes et celles des autres", () => {
    const ev = (playerId: string, decoded: boolean, eliminated = false) => ({ type: "announce" as const, playerId, decoded, eliminated });
    expect(announceCue(ev("a", true), "a")).toBe("decoded");
    expect(announceCue(ev("a", false), "a")).toBe("miss");
    expect(announceCue(ev("a", false, true), "a")).toBe("out");
    expect(announceCue(ev("b", true), "a")).toBe("otherDecoded");
    expect(announceCue(ev("b", false), "a")).toBe("otherMiss");
  });

  it("compte les 5 dernières secondes, une fois chacune, seulement pour qui doit jouer", () => {
    expect(countdownCue(null, 6, true)).toBeNull();
    expect(countdownCue(6, 5, true)).toBe("tick");
    expect(countdownCue(5, 5, true)).toBeNull();
    expect(countdownCue(2, 1, true)).toBe("tickLast");
    expect(countdownCue(1, 0, true)).toBeNull();
    expect(countdownCue(4, 3, false)).toBeNull();
    // Estimation qui remonte (vue reçue avec plus de retard) : pas de bip en double.
    expect(countdownCue(4, 5, true)).toBeNull();
    expect(countdownCue(5, 4, true)).toBe("tick");
  });
});

describe("réglages du son", () => {
  it("relit les réglages en écartant les valeurs abîmées", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("pas du json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"muted":true,"music":2,"sfx":-1}')).toEqual({ muted: true, music: 1, sfx: 0 });
    expect(parsePrefs('{"muted":"oui","music":0.3}')).toEqual({ ...DEFAULT_PREFS, music: 0.3 });
  });

  it("suit une courbe de volume perceptive", () => {
    expect(sliderGain(0)).toBe(0);
    expect(sliderGain(1)).toBe(1);
    expect(sliderGain(0.5)).toBeCloseTo(0.25);
  });
});
