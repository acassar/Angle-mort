export const FREQUENCIES = ["rouge", "ambre", "vert", "bleu"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** 0 = nouvelle lune, 1 = demi-lune, 2 = pleine lune */
export type Phase = 0 | 1 | 2;

/**
 * Disposition des fréquences et des phases sur la plage de numéros.
 * aleatoire : tirées au hasard à chaque partie.
 * reguliere : motif fixe, identique d'une partie à l'autre (voir signalAt dans game.ts).
 */
export const LAYOUTS = ["aleatoire", "reguliere"] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface Signal {
  readonly n: number;
  readonly freq: Frequency;
  readonly phase: Phase;
}

export type PlayerId = string;

export type Action =
  | { readonly kind: "situer"; readonly signal: number }
  | { readonly kind: "comparer"; readonly signal: number; readonly beacon: number }
  | { readonly kind: "echo"; readonly beacon: number };

/** Réponse privée renvoyée au joueur qui a choisi l'action. */
export type Answer =
  | { readonly kind: "situer"; readonly signal: number; readonly below: number }
  | { readonly kind: "comparer"; readonly signal: number; readonly beacon: number; readonly samePhase: boolean }
  | { readonly kind: "echo"; readonly beacon: number; readonly even: boolean };

/** Annonce : un numéro par position de balise (file triée, de 0 à 3). */
export type Guess = readonly [number, number, number, number];

export type GameStatus = "playing" | "final" | "ended";

export interface PlayerState {
  readonly id: PlayerId;
  /** Numéros des 4 balises, triés par ordre croissant. Secret pour le joueur lui-même. */
  readonly code: readonly [number, number, number, number];
  echoLeft: number;
  misses: number;
  /** Le joueur ne peut ni agir ni annoncer tant que round <= jammedThrough
   *  (après une annonce ratée : le reste de la manche en cours, puis 2 manches pleines). */
  jammedThrough: number;
  eliminated: boolean;
  decodedAtRound: number | null;
  /** Ordre d'arrivée parmi les décodeurs (0 = premier). */
  decodedRank: number | null;
  /** Meilleur nombre de balises justes lors d'une annonce (pour le classement final). */
  bestCorrect: number;
  /** Doit encore faire son annonce finale (fixé à l'entrée en phase finale). */
  finalPending: boolean;
  /** Balises justes lors de l'annonce finale, null si aucune. */
  finalCorrect: number | null;
  /** Nombre d'annonces faites (0 = n'a jamais annoncé). */
  announceCount: number;
  /** Action choisie pour la manche ; modifiable jusqu'à la clôture. Situer et Comparer réservent leur signal, à la vue de tous. */
  pendingAction: Action | null;
  /** Couleur votée pour les signaux qui rempliront le radar à la fin de la manche. */
  vote: Frequency | null;
  answers: Answer[];
}

/** Prise d'un signal à la clôture d'une manche. */
export interface Claim {
  readonly id: PlayerId;
  /** Signal demandé. */
  readonly wanted: number;
  /** Signal obtenu : celui demandé, ou un autre tiré au hasard après une roulette perdue (null si plus rien à tirer). */
  readonly got: number | null;
  /** Joueurs qui voulaient le même signal (roulette), lui compris ; vide sans conflit. */
  readonly rivals: readonly PlayerId[];
}

/** Ce qui s'est passé à la clôture d'une manche : prises, roulettes, vote et signaux ajoutés. */
export interface RoundResolution {
  readonly round: number;
  readonly claims: readonly Claim[];
  readonly votes: readonly { readonly id: PlayerId; readonly freq: Frequency }[];
  /** Couleur retenue par le vote (null sans vote valable : signaux tirés au hasard). */
  readonly color: Frequency | null;
  /** Signaux arrivés sur le radar pour la manche suivante. */
  readonly added: readonly number[];
}

export interface GameState {
  readonly seed: number;
  readonly config: GameConfig;
  /** Table publique des signaux, indexée par numéro. L'index 0 est un bouche-trou à ignorer. */
  readonly signals: readonly Signal[];
  readonly players: PlayerState[];
  pile: number[];
  radar: number[];
  archives: number[];
  round: number;
  status: GameStatus;
  winners: PlayerId[];
  /** Résolution de la dernière manche close, null avant la première clôture. */
  lastRound: RoundResolution | null;
}

export interface GameConfig {
  readonly signalsPerFrequency: number;
  /** Signaux sur le radar au départ. */
  readonly radarStart: number;
  /** Taille du radar : complété jusqu'à ce nombre à chaque manche (joueurs + 1). */
  readonly radarMax: number;
  readonly layout: Layout;
  readonly echoPerGame: number;
  readonly jamRounds: number;
  readonly maxMisses: number;
  readonly maxRounds: number;
  readonly podiumSize: number;
}
