import type { Answer, Signal } from "./types.js";
import type { PlayerView } from "./view.js";

export type Code = readonly [number, number, number, number];

/** Numéros visibles par le joueur : codes adverses, radar et archives. */
export function visibleNumbers(view: PlayerView): Set<number> {
  const seen = new Set<number>([...view.radar, ...view.archives]);
  for (const p of view.players) {
    if (p.id === view.me) continue;
    for (const n of p.code ?? []) seen.add(n);
  }
  return seen;
}

/** Candidats par position, en ne tenant compte que de la fréquence et des numéros visibles. */
export function candidatesByPosition(view: PlayerView): number[][] {
  const seen = visibleNumbers(view);
  return view.myBeacons.map((b) => {
    const list: number[] = [];
    for (let n = 1; n < view.signals.length; n++) {
      if (!seen.has(n) && view.signals[n]!.freq === b.freq) list.push(n);
    }
    return list;
  });
}

export function isConsistent(code: Code, answers: readonly Answer[], signals: readonly Signal[]): boolean {
  for (const a of answers) {
    switch (a.kind) {
      case "situer":
        if (code.filter((n) => n < a.signal).length !== a.below) return false;
        break;
      case "comparer":
        if ((signals[code[a.beacon]!]!.phase === signals[a.signal]!.phase) !== a.samePhase) return false;
        break;
      case "echo":
        if ((code[a.beacon]! % 2 === 0) !== a.even) return false;
        break;
    }
  }
  return true;
}

/**
 * Tous les codes encore possibles pour le joueur, d'après ce qu'il voit et ses réponses.
 * Au pire ~12^4 combinaisons, filtrées par l'ordre croissant : rapide à recalculer à chaque manche.
 */
export function possibleCodes(view: PlayerView): Code[] {
  const [c0, c1, c2, c3] = candidatesByPosition(view) as [number[], number[], number[], number[]];
  const out: Code[] = [];
  for (const a of c0)
    for (const b of c1) {
      if (b <= a) continue;
      for (const c of c2) {
        if (c <= b) continue;
        for (const d of c3) {
          if (d <= c) continue;
          const code: Code = [a, b, c, d];
          if (isConsistent(code, view.myAnswers, view.signals)) out.push(code);
        }
      }
    }
  return out;
}

/** Résumé pour le carnet : numéros encore possibles à chaque position. */
export function notebook(view: PlayerView): number[][] {
  const sets: Set<number>[] = [new Set(), new Set(), new Set(), new Set()];
  for (const code of possibleCodes(view)) code.forEach((n, i) => sets[i]!.add(n));
  return sets.map((s) => [...s].sort((a, b) => a - b));
}
