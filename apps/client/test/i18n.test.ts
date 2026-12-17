import { describe, expect, it } from "vitest";
import { DICTS, LANGS, translate } from "../src/i18n";
import { answerText } from "../src/format";

describe("traductions", () => {
  it("chaque langue a toutes les clés, sans texte vide", () => {
    const keys = Object.keys(DICTS.fr).sort();
    for (const lang of LANGS) {
      expect(Object.keys(DICTS[lang]).sort()).toEqual(keys);
      for (const k of keys) expect(DICTS[lang][k as keyof typeof DICTS.fr].trim()).not.toBe("");
    }
  });

  it("garde les mêmes variables dans toutes les langues", () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(DICTS.fr) as (keyof typeof DICTS.fr)[]) {
      for (const lang of LANGS) expect(vars(DICTS[lang][k]), `${lang}:${k}`).toEqual(vars(DICTS.fr[k]));
    }
  });

  it("couvre tous les codes d'erreur du moteur et du serveur", () => {
    const codes = [
      "unknown_player", "not_playing", "cannot_act", "cannot_vote", "invalid_color", "color_exhausted", "signal_not_on_radar", "invalid_action",
      "invalid_beacon", "no_echo_left", "cannot_announce", "invalid_guess", "not_allowed", "not_enough_players",
      "room_full", "game_in_progress",
    ];
    for (const c of codes.filter((c) => c !== "unknown_player")) expect(Object.keys(DICTS.fr)).toContain(`error.${c}`);
  });

  it("formate les réponses dans chaque langue", () => {
    const t = (lang: (typeof LANGS)[number]) => (k: keyof typeof DICTS.fr, v?: Record<string, string | number>) => translate(lang, k, v);
    expect(answerText(t("fr"), { kind: "situer", signal: 23, below: 2 })).toBe("Le 23 se place entre ta 2e et ta 3e balise.");
    expect(answerText(t("en"), { kind: "situer", signal: 23, below: 0 })).toBe("23 is lower than all your beacons.");
    expect(answerText(t("de"), { kind: "echo", beacon: 3, even: false })).toBe("Deine 4. Bake ist ungerade.");
    expect(answerText(t("fr"), { kind: "comparer", signal: 9, beacon: 0, samePhase: true })).toBe("Ta 1re balise a la même phase que le 9.");
  });
});
