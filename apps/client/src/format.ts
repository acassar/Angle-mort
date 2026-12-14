import type { Answer } from "@angle-mort/engine";
import type { MessageKey, T } from "./i18n";

export const ordKey = (pos: number) => `ord.${pos + 1}` as MessageKey;

/** Texte d'une réponse privée, dans la langue du joueur. */
export function answerText(t: T, a: Answer): string {
  switch (a.kind) {
    case "situer":
      if (a.below === 0) return t("answer.situer.0", { s: a.signal });
      if (a.below === 4) return t("answer.situer.4", { s: a.signal });
      return t("answer.situer.mid", { s: a.signal, a: t(ordKey(a.below - 1)), b: t(ordKey(a.below)) });
    case "comparer":
      return t(a.samePhase ? "answer.comparer.same" : "answer.comparer.diff", { pos: t(ordKey(a.beacon)), s: a.signal });
    case "echo":
      return t(a.even ? "answer.echo.even" : "answer.echo.odd", { pos: t(ordKey(a.beacon)) });
  }
}

export function errorKey(code: string): MessageKey {
  const key = `error.${code}` as MessageKey;
  return key;
}
