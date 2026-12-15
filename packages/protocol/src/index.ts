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
  readonly roundSeconds: number;
  readonly finalSeconds: number;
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
