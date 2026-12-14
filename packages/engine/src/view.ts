import { canAct, canAnnounce, getPlayer, isJammed } from "./game.js";
import type { Answer, Frequency, GameConfig, GameState, GameStatus, PlayerId, Signal } from "./types.js";

export interface OwnBeaconView {
  readonly position: number;
  readonly freq: Frequency;
  /** Révélé seulement en fin de partie. */
  readonly n: number | null;
}

export interface PlayerPublicView {
  readonly id: PlayerId;
  /** Code visible : null pour le joueur qui regarde (sauf en fin de partie). */
  readonly code: readonly number[] | null;
  readonly echoLeft: number;
  readonly jammed: boolean;
  readonly eliminated: boolean;
  readonly decodedAtRound: number | null;
  readonly hasActed: boolean;
}

/** Ce qu'un joueur a le droit de voir. Son propre code n'y figure jamais pendant la partie. */
export interface PlayerView {
  readonly me: PlayerId;
  readonly config: GameConfig;
  readonly status: GameStatus;
  readonly round: number;
  /** Table publique des signaux, indexée par numéro (index 0 à ignorer). */
  readonly signals: readonly Signal[];
  readonly radar: readonly number[];
  readonly archives: readonly number[];
  readonly pileSize: number;
  readonly players: readonly PlayerPublicView[];
  readonly myBeacons: readonly OwnBeaconView[];
  readonly myAnswers: readonly Answer[];
  readonly canAct: boolean;
  readonly canAnnounce: boolean;
  readonly winners: readonly PlayerId[];
}

export function playerView(state: GameState, me: PlayerId): PlayerView {
  const self = getPlayer(state, me);
  const reveal = state.status === "ended";
  return {
    me,
    config: state.config,
    status: state.status,
    round: state.round,
    signals: state.signals,
    radar: [...state.radar],
    archives: [...state.archives],
    pileSize: state.pile.length,
    players: state.players.map((p) => ({
      id: p.id,
      code: p.id === me && !reveal ? null : [...p.code],
      echoLeft: p.echoLeft,
      jammed: state.status === "playing" && isJammed(state, p),
      eliminated: p.eliminated,
      decodedAtRound: p.decodedAtRound,
      hasActed: p.pendingAction !== null,
    })),
    myBeacons: self.code.map((n, position) => ({
      position,
      freq: state.signals[n]!.freq,
      n: reveal ? n : null,
    })),
    myAnswers: [...self.answers],
    canAct: canAct(state, me),
    canAnnounce: canAnnounce(state, me),
    winners: [...state.winners],
  };
}
