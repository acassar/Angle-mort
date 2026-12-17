export type GameErrorCode =
  | "unknown_player"
  | "not_playing"
  | "cannot_act"
  | "cannot_vote"
  | "invalid_color"
  | "color_exhausted"
  | "signal_not_on_radar"
  | "invalid_action"
  | "invalid_beacon"
  | "no_echo_left"
  | "cannot_announce"
  | "invalid_guess";

export class GameError extends Error {
  constructor(
    readonly code: GameErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GameError";
  }
}
