import type { Action, AnnounceResult, Answer, Guess, PlayerId, PlayerView, RankingEntry } from "@angle-mort/engine";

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
  /** Durées effectives, en secondes, tirées des réglages. */
  readonly roundSeconds: number;
  readonly finalSeconds: number;
}

/** Réglages de la partie, choisis par l'hôte dans le salon. */
export interface GameSettings {
  /** Durée d'une manche, en secondes. */
  readonly roundSeconds: number;
  /** Aide automatique du carnet autorisée à cette table. */
  readonly autoHelp: boolean;
  /** Échos par joueur et par partie. */
  readonly echoes: number;
  /** Annonces ratées avant l'élimination. */
  readonly maxMisses: number;
  /** Manches avant les annonces finales. */
  readonly maxRounds: number;
}

/** Valeurs proposées pour chaque réglage (le serveur refuse le reste). */
export const SETTING_CHOICES = {
  roundSeconds: [15, 20, 30, 45, 60, 90],
  echoes: [0, 1, 2, 3],
  maxMisses: [1, 2, 3],
  maxRounds: [10, 15, 20, 30],
} as const satisfies Record<string, readonly number[]>;

export const DEFAULT_SETTINGS: GameSettings = { roundSeconds: 30, autoHelp: true, echoes: 2, maxMisses: 2, maxRounds: 20 };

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
    autoHelp: typeof p.autoHelp === "boolean" ? p.autoHelp : current.autoHelp,
    echoes: pick("echoes"),
    maxMisses: pick("maxMisses"),
    maxRounds: pick("maxRounds"),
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
  readonly ranking: readonly RankingEntry[] | null;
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
