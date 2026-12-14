import type { Action, AnnounceResult, Answer, Guess, PlayerId, PlayerView, RankingEntry } from "@angle-mort/engine";

/** Messages échangés entre le client et le serveur. Le serveur n'envoie que des codes, jamais de texte : le client traduit. */
export type BotLevel = "facile" | "normal";
export type RoomStatus = "lobby" | "playing" | "ended";

export interface LobbyPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly color: string;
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
  /** Fin de la manche (ou des annonces finales), en millisecondes depuis l'époque Unix. */
  readonly deadline: number | null;
  readonly ranking: readonly RankingEntry[] | null;
}

export interface PublicEvent {
  readonly type: "announce";
  readonly playerId: PlayerId;
  readonly decoded: boolean;
  readonly eliminated: boolean;
}

export interface ClientMessages {
  profile: { name: string; color: string };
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
