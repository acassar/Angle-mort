import type { Answer, Frequency, Phase, PlayerId, Signal } from "./types.js";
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
  return consistentCodes(candidatesByPosition(view), view.myAnswers, view.signals);
}

/** Codes croissants pris dans les listes de candidats (une par position) et compatibles avec les réponses. */
export function consistentCodes(lists: readonly (readonly number[])[], answers: readonly Answer[], signals: readonly Signal[]): Code[] {
  const [c0, c1, c2, c3] = lists as [number[], number[], number[], number[]];
  const out: Code[] = [];
  for (const a of c0)
    for (const b of c1) {
      if (b <= a) continue;
      for (const c of c2) {
        if (c <= b) continue;
        for (const d of c3) {
          if (d <= c) continue;
          const code: Code = [a, b, c, d];
          if (isConsistent(code, answers, signals)) out.push(code);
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

/** Indices affichés sous une balise : ce qui reste possible d'après les numéros écartés. */
export interface BeaconHint {
  /** Numéros encore possibles, triés. */
  readonly candidates: readonly number[];
  /** Phases encore possibles, triées. */
  readonly phases: readonly Phase[];
  /** Parité commune à tous les candidats, ou null si les deux restent possibles. */
  readonly parity: "even" | "odd" | null;
}

/**
 * Indices pour une file de balises (une par fréquence, rangées par numéro croissant),
 * à partir des seuls numéros écartés (rayés), jamais de la vérité du jeu : on garde les numéros de la bonne fréquence,
 * puis l'ordre de la file élimine ceux qui ne peuvent pas s'enchaîner avec leurs voisines
 * (passe avant puis arrière, exacte pour une chaîne). Avec des réponses (Situer, Comparer, Écho),
 * on ne garde que les numéros qui figurent dans au moins un code compatible avec elles.
 */
export function beaconHints(
  freqs: readonly Frequency[],
  signals: readonly Signal[],
  excluded: ReadonlySet<number>,
  answers: readonly Answer[] = [],
): BeaconHint[] {
  const lists = freqs.map((f) => {
    const list: number[] = [];
    for (let n = 1; n < signals.length; n++) if (signals[n]!.freq === f && !excluded.has(n)) list.push(n);
    return list;
  });
  let floor = 0;
  for (let i = 0; i < lists.length; i++) {
    lists[i] = lists[i]!.filter((n) => n > floor);
    floor = lists[i]![0] ?? Infinity;
  }
  let ceil = Infinity;
  for (let i = lists.length - 1; i >= 0; i--) {
    lists[i] = lists[i]!.filter((n) => n < ceil);
    ceil = lists[i]![lists[i]!.length - 1] ?? -Infinity;
  }
  if (answers.length > 0 && lists.length === 4) {
    const sets = lists.map(() => new Set<number>());
    for (const code of consistentCodes(lists, answers, signals)) code.forEach((n, i) => sets[i]!.add(n));
    sets.forEach((set, i) => (lists[i] = [...set].sort((a, b) => a - b)));
  }
  return lists.map((candidates) => {
    const phases = [...new Set(candidates.map((n) => signals[n]!.phase))].sort() as Phase[];
    const even = candidates.filter((n) => n % 2 === 0).length;
    const parity = candidates.length === 0 ? null : even === candidates.length ? "even" : even === 0 ? "odd" : null;
    return { candidates, phases, parity };
  });
}

/** Numéros que le joueur `me` et l'adversaire `other` voient tous les deux : radar, archives et codes des autres. */
export function commonKnowledge(view: PlayerView, other: PlayerId): Set<number> {
  const seen = new Set<number>([...view.radar, ...view.archives]);
  for (const p of view.players) {
    if (p.id === view.me || p.id === other) continue;
    for (const n of p.code ?? []) seen.add(n);
  }
  return seen;
}

/** Numéros que l'aide automatique raye dans la grille : visibles, ou exclus par les réponses reçues. */
export function autoStruck(view: PlayerView): Set<number> {
  const keep = new Set(notebook(view).flat());
  const out = new Set<number>();
  for (let n = 1; n < view.signals.length; n++) if (!keep.has(n)) out.add(n);
  return out;
}
