import { LAYOUTS, type Action, type AnnounceResult, type Answer, type Guess, type Layout, type PlayerId, type PlayerView, type RankingEntry, type RoundResolution } from "@angle-mort/engine";

/** Messages échangés entre le client et le serveur. Le serveur n'envoie que des codes, jamais de texte : le client traduit. */
export type BotLevel = "facile" | "normal";
export type RoomStatus = "lobby" | "playing" | "ended";

export interface LobbyPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly color: string;
  /** Index dans la galerie d'avatars du client (0 à AVATAR_COUNT - 1). */
  readonly avatar: number;
  readonly isBot: boolean;
  readonly botLevel: BotLevel | null;
  readonly connected: boolean;
}

export interface LobbyMessage {
  readonly code: string;
  readonly hostId: PlayerId | null;
  readonly status: RoomStatus;
  readonly players: readonly LobbyPlayer[];
  readonly settings: GameSettings;
  /** Durées effectives, en secondes, tirées des réglages (0 = sans limite de temps). */
  readonly roundSeconds: number;
  readonly finalSeconds: number;
  /** Durée du temps de préparation avant la première manche, en secondes (0 = aucun). Sans limite de temps, il dure jusqu'à ce que tous soient prêts. */
  readonly prepSeconds: number;
}

/** Réglages de la partie, choisis par l'hôte dans le salon. */
export interface GameSettings {
  /** Durée d'une manche, en secondes ; 0 = sans limite (la manche se clôt quand tout le monde a choisi). */
  readonly roundSeconds: number;
  /**
   * Difficulté du salon. Facile : aide automatique autorisée et indices sous les codes.
   * Normal : indices, mais on raye sa grille à la main. Difficile : ni aide ni indices.
   */
  readonly difficulty: Difficulty;
  /** Temps de préparation avant la première manche, en secondes (0 = on commence tout de suite). */
  readonly prepSeconds: number;
  /** Échos par joueur et par partie. */
  readonly echoes: number;
  /** Annonces ratées avant l'élimination. */
  readonly maxMisses: number;
  /** Manches avant les annonces finales. */
  readonly maxRounds: number;
  /** Couleurs et lunes : motif fixe (régulière) ou tirées au hasard à chaque partie. */
  readonly layout: Layout;
}

/** Valeur de roundSeconds qui retire la limite de temps. */
export const UNLIMITED = 0;

export const DIFFICULTIES = ["facile", "normal", "difficile"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** L'aide automatique du carnet n'est permise qu'en facile. */
export function allowsAutoHelp(d: Difficulty): boolean {
  return d === "facile";
}

/** Les indices sous les codes (les miens et ceux des adversaires) disparaissent en difficile. */
export function showsHints(d: Difficulty): boolean {
  return d !== "difficile";
}

/** Valeurs proposées pour chaque réglage (le serveur refuse le reste). */
export const SETTING_CHOICES = {
  roundSeconds: [30, 45, 60, 90, 120, UNLIMITED],
  prepSeconds: [0, 15, 30, 60, 90],
  echoes: [0, 1, 2, 3],
  maxMisses: [1, 2, 3],
  maxRounds: [10, 15, 20, 30],
} as const satisfies Record<string, readonly number[]>;

export const DEFAULT_SETTINGS: GameSettings = { roundSeconds: 60, difficulty: "facile", prepSeconds: 30, echoes: 2, maxMisses: 2, maxRounds: 20, layout: "reguliere" };

/** Applique un changement de réglages venu du client, en ignorant les valeurs non proposées. */
export function mergeSettings(current: GameSettings, patch: unknown): GameSettings {
  if (typeof patch !== "object" || patch === null) return current;
  const p = patch as Record<string, unknown>;
  const pick = (key: keyof typeof SETTING_CHOICES): number => {
    const v = p[key];
    return typeof v === "number" && (SETTING_CHOICES[key] as readonly number[]).includes(v) ? v : current[key];
  };
  return {
    roundSeconds: pick("roundSeconds"),
    difficulty: (DIFFICULTIES as readonly unknown[]).includes(p.difficulty) ? (p.difficulty as Difficulty) : current.difficulty,
    prepSeconds: pick("prepSeconds"),
    echoes: pick("echoes"),
    maxMisses: pick("maxMisses"),
    maxRounds: pick("maxRounds"),
    layout: (LAYOUTS as readonly unknown[]).includes(p.layout) ? (p.layout as Layout) : current.layout,
  };
}

export interface ViewMessage {
  readonly view: PlayerView;
  /**
   * Temps restant affiché au moment de l'envoi, en millisecondes. Relatif plutôt qu'une date absolue :
   * l'horloge du téléphone peut être décalée de plusieurs secondes par rapport au serveur.
   */
  readonly remainingMs: number | null;
  /** Temps restant quand le chrono est suspendu (visite guidée ouverte à la table), sinon null. */
  readonly pausedMs: number | null;
  /** Manche close, réponses en cours d'affichage : la suivante démarre sous peu, aucune action possible. */
  readonly revealing: boolean;
  /**
   * Temps de préparation avant la première manche : on peut rayer sa grille, pas encore agir.
   * Joueurs déjà prêts et humains attendus (la manche démarre dès que tous le sont), sinon null.
   */
  readonly preparing: {
    readonly ready: readonly PlayerId[];
    /** Humains dont la manche attend le « prêt » (les bots et les joueurs remplacés n'en font pas partie). */
    readonly waitingFor: readonly PlayerId[];
  } | null;
  readonly ranking: readonly RankingEntry[] | null;
  /** Pendant la révélation : prises et roulettes de la manche qui vient de se clore. */
  readonly resolution: RoundResolution | null;
  /**
   * Phase de confirmation : tout le monde a choisi, la manche se clôt dans ce délai (ms) sauf changement,
   * qui la relance. Null hors confirmation.
   */
  readonly confirmingMs: number | null;
}

export interface PublicEvent {
  readonly type: "announce";
  readonly playerId: PlayerId;
  readonly decoded: boolean;
  readonly eliminated: boolean;
}

export interface ClientMessages {
  profile: { name?: string; color?: string; avatar?: number };
  addBot: { level: BotLevel };
  removeBot: { id: PlayerId };
  settings: Partial<GameSettings>;
  start: Record<string, never>;
  /** Prêt avant la fin du temps de préparation. */
  ready: Record<string, never>;
  backToLobby: Record<string, never>;
  action: Action;
  announce: { guess: Guess };
}

export interface ServerMessages {
  lobby: LobbyMessage;
  view: ViewMessage;
  answer: Answer;
  announceResult: AnnounceResult;
  event: PublicEvent;
  error: { code: string };
}

export const MAX_SEATS = 8;
export const NAME_MAX = 16;

/** Nombre d'avatars proposés ; le client les dessine, le serveur ne connaît que l'index. */
export const AVATAR_COUNT = 12;

/** Couleurs de joueur autorisées (une par place). */
export const PLAYER_COLORS = ["#5EEAD4", "#FBBF24", "#60A5FA", "#F472B6", "#A3E635", "#FB923C", "#22D3EE", "#C4B5FD"] as const;

/** Options envoyées en rejoignant ou en créant un salon. */
export interface JoinOptions {
  name?: string;
  avatar?: number;
  color?: string;
}

export function isAvatar(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < AVATAR_COUNT;
}
