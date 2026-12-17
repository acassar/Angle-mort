import { candidatesByPosition, possibleCodes, type Code } from "./knowledge.js";
import { createRng, randInt, type Rng } from "./rng.js";
import type { Action, Frequency, Guess } from "./types.js";
import type { PlayerView } from "./view.js";

export type BotLevel = "facile" | "normal";

export interface BotDecision {
  readonly action: Action | null;
  readonly guess: Guess | null;
  /** Couleur à voter pour remplir le radar (null : pas d'avis). */
  readonly vote?: Frequency | null;
}

/** Score d'une action : somme des carrés des tailles de groupes de réponses (plus petit = plus informatif). */
function splitScore(codes: readonly Code[], key: (c: Code) => number | boolean): number {
  const groups = new Map<number | boolean, number>();
  for (const c of codes) {
    const k = key(c);
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  let s = 0;
  for (const v of groups.values()) s += v * v;
  return s;
}

export function candidateActions(view: PlayerView): Action[] {
  const actions: Action[] = [];
  for (const signal of view.radar) {
    actions.push({ kind: "situer", signal });
    for (let beacon = 0; beacon < 4; beacon++) actions.push({ kind: "comparer", signal, beacon });
  }
  const me = view.players.find((p) => p.id === view.me);
  if (me && me.echoLeft > 0) for (let beacon = 0; beacon < 4; beacon++) actions.push({ kind: "echo", beacon });
  return actions;
}

export function bestAction(view: PlayerView, codes: readonly Code[]): Action | null {
  let best: { action: Action; score: number } | null = null;
  for (const action of candidateActions(view)) {
    let score: number;
    if (action.kind === "situer") score = splitScore(codes, (c) => c.filter((n) => n < action.signal).length);
    else if (action.kind === "comparer") {
      const phase = view.signals[action.signal]!.phase;
      score = splitScore(codes, (c) => view.signals[c[action.beacon]!]!.phase === phase);
    } else {
      // Écho limité : on ne le dépense que s'il est nettement meilleur.
      score = splitScore(codes, (c) => c[action.beacon]! % 2 === 0) / 0.8;
    }
    // Un signal déjà réservé par un autre se joue à la roulette : on lui préfère un signal libre à peine moins bon.
    if (action.kind !== "echo" && view.players.some((p) => p.id !== view.me && p.claim === action.signal)) score *= 1.3;
    if (!best || score < best.score) best = { action, score };
  }
  return best?.action ?? null;
}

/**
 * Annonce la plus prometteuse quand le doute reste (annonce finale forcée) :
 * le code possible dont les numéros reviennent le plus souvent, position par position,
 * ce qui maximise le nombre attendu de balises justes.
 */
export function likeliestGuess(codes: readonly Code[]): Guess | null {
  if (codes.length === 0) return null;
  const freq = [new Map<number, number>(), new Map<number, number>(), new Map<number, number>(), new Map<number, number>()];
  for (const c of codes) c.forEach((n, i) => freq[i]!.set(n, (freq[i]!.get(n) ?? 0) + 1));
  let best = codes[0]!;
  let bestScore = -1;
  for (const c of codes) {
    const score = c.reduce((s, n, i) => s + freq[i]!.get(n)!, 0);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return [...best] as unknown as Guess;
}

/** Vote du bot : la couleur de la balise la plus incertaine, parmi celles qu'on peut encore voter. */
export function bestVote(view: PlayerView, codes: readonly Code[]): Frequency | null {
  let best: { freq: Frequency; spread: number } | null = null;
  view.myBeacons.forEach((b, i) => {
    if (!view.votable.includes(b.freq)) return;
    const spread = new Set(codes.map((c) => c[i])).size;
    if (!best || spread > best.spread) best = { freq: b.freq, spread };
  });
  return (best as { freq: Frequency } | null)?.freq ?? view.votable[0] ?? null;
}

export class Bot {
  private readonly rng: Rng;
  constructor(
    readonly level: BotLevel,
    seed: number,
  ) {
    this.rng = createRng(seed);
  }

  decide(view: PlayerView): BotDecision {
    const codes = possibleCodes(view);
    if (view.status === "final") {
      if (!view.canAnnounce) return { action: null, guess: null };
      // Repli si la déduction ne trouve rien : premier candidat de chaque position (ou 1).
      const fallback = candidatesByPosition(view).map((l) => l[0] ?? 1) as unknown as Guess;
      return { action: null, guess: likeliestGuess(codes) ?? fallback };
    }
    if (view.canAnnounce && codes.length === 1) return { action: null, guess: [...codes[0]!] as unknown as Guess };
    if (!view.canAct) return { action: null, guess: null };
    if (this.level === "facile" && this.rng() < 0.5) {
      const options = candidateActions(view);
      const vote = view.votable[randInt(this.rng, view.votable.length)] ?? null;
      return { action: options[randInt(this.rng, options.length)] ?? null, guess: null, vote };
    }
    return { action: bestAction(view, codes), guess: null, vote: bestVote(view, codes) };
  }
}
