import { MAX_PLAYERS, MIN_PLAYERS, defaultConfig } from "./config.js";
import { GameError } from "./errors.js";
import { createRng, randInt, shuffle } from "./rng.js";
import {
  FREQUENCIES,
  type Action,
  type Answer,
  type GameConfig,
  type GameState,
  type Guess,
  type Phase,
  type PlayerId,
  type PlayerState,
  type Signal,
} from "./types.js";

/**
 * Crée une partie et démarre la manche 1.
 * La table des signaux (fréquence et phase de chaque numéro) est publique ;
 * seuls les codes des joueurs et l'ordre de la pioche sont secrets.
 */
export function createGame(playerIds: readonly PlayerId[], seed: number, config?: GameConfig): GameState {
  if (new Set(playerIds).size !== playerIds.length) {
    throw new RangeError("Identifiants de joueurs en double");
  }
  const cfg = config ?? defaultConfig(playerIds.length);
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS || playerIds.length > cfg.signalsPerFrequency) {
    throw new RangeError(`Nombre de joueurs invalide pour ce paquet : ${playerIds.length}`);
  }
  if (cfg.radarStart < 0 || cfg.radarStart > cfg.radarMax) throw new RangeError("radarStart invalide");
  const rng = createRng(seed);
  const total = cfg.signalsPerFrequency * FREQUENCIES.length;

  // Fréquences réparties au hasard sur la plage, en nombre égal ; phases au hasard.
  const freqs = shuffle(
    rng,
    Array.from({ length: total }, (_, i) => FREQUENCIES[i % FREQUENCIES.length]!),
  );
  const signals: Signal[] = [{ n: 0, freq: "rouge", phase: 0 }];
  for (let n = 1; n <= total; n++) {
    signals.push({ n, freq: freqs[n - 1]!, phase: randInt(rng, 3) as Phase });
  }

  const byFreq = new Map(FREQUENCIES.map((f) => [f, [] as number[]]));
  for (let n = 1; n <= total; n++) byFreq.get(signals[n]!.freq)!.push(n);
  for (const list of byFreq.values()) shuffle(rng, list);

  const players: PlayerState[] = playerIds.map((id) => {
    const code = FREQUENCIES.map((f) => byFreq.get(f)!.pop()!).sort((a, b) => a - b);
    return {
      id,
      code: code as unknown as [number, number, number, number],
      echoLeft: cfg.echoPerGame,
      misses: 0,
      jammedThrough: 0,
      eliminated: false,
      decodedAtRound: null,
      decodedRank: null,
      bestCorrect: 0,
      finalPending: false,
      finalCorrect: null,
      pendingAction: null,
      answers: [],
    };
  });

  const pile = shuffle(rng, [...byFreq.values()].flat());
  const radar = pile.splice(0, cfg.radarStart);
  const state: GameState = {
    seed,
    config: cfg,
    signals,
    players,
    pile,
    radar,
    archives: [],
    round: 0,
    status: "playing",
    winners: [],
  };
  startRound(state);
  return state;
}

export function getPlayer(state: GameState, id: PlayerId): PlayerState {
  const p = state.players.find((pl) => pl.id === id);
  if (!p) throw new GameError("unknown_player", `Joueur inconnu : ${id}`);
  return p;
}

/** Joueur encore en course : ni éliminé, ni déjà décodé. */
export function isContender(p: PlayerState): boolean {
  return !p.eliminated && p.decodedAtRound === null;
}

export function isJammed(state: GameState, p: PlayerState): boolean {
  return state.round <= p.jammedThrough;
}

export function canAct(state: GameState, id: PlayerId): boolean {
  const p = getPlayer(state, id);
  return state.status === "playing" && isContender(p) && !isJammed(state, p);
}

export function canAnnounce(state: GameState, id: PlayerId): boolean {
  const p = getPlayer(state, id);
  if (!isContender(p)) return false;
  if (state.status === "playing") return !isJammed(state, p);
  if (state.status === "final") return p.finalPending;
  return false;
}

/** Joueurs dont on attend encore une action pour cette manche. */
export function waitingFor(state: GameState): PlayerId[] {
  if (state.status !== "playing") return [];
  return state.players.filter((p) => canAct(state, p.id) && p.pendingAction === null).map((p) => p.id);
}

export function submitAction(state: GameState, id: PlayerId, action: Action): void {
  const p = getPlayer(state, id);
  if (state.status !== "playing") throw new GameError("not_playing", "La partie n'est pas en cours");
  if (!canAct(state, id)) throw new GameError("cannot_act", "Ce joueur ne peut pas agir cette manche");
  if (p.pendingAction) throw new GameError("already_acted", "Action déjà choisie pour cette manche");
  if (!isAction(action)) throw new GameError("invalid_action", "Action inconnue ou mal formée");
  if (action.kind !== "echo" && !state.radar.includes(action.signal)) {
    throw new GameError("signal_not_on_radar", `Le signal ${action.signal} n'est pas sur le radar`);
  }
  if (action.kind !== "situer" && !(Number.isInteger(action.beacon) && action.beacon >= 0 && action.beacon < 4)) {
    throw new GameError("invalid_beacon", "Balise invalide (0 à 3)");
  }
  if (action.kind === "echo" && p.echoLeft <= 0) throw new GameError("no_echo_left", "Plus d'Écho disponible");
  p.pendingAction = action;
}

function isAction(a: unknown): a is Action {
  if (typeof a !== "object" || a === null) return false;
  const o = a as Record<string, unknown>;
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  switch (o.kind) {
    case "situer":
      return int(o.signal);
    case "comparer":
      return int(o.signal) && int(o.beacon);
    case "echo":
      return int(o.beacon);
    default:
      return false;
  }
}

export function answerFor(state: GameState, p: PlayerState, action: Action): Answer {
  switch (action.kind) {
    case "situer":
      return { kind: "situer", signal: action.signal, below: p.code.filter((n) => n < action.signal).length };
    case "comparer": {
      const beaconPhase = state.signals[p.code[action.beacon]!]!.phase;
      const samePhase = beaconPhase === state.signals[action.signal]!.phase;
      return { kind: "comparer", signal: action.signal, beacon: action.beacon, samePhase };
    }
    case "echo":
      return { kind: "echo", beacon: action.beacon, even: p.code[action.beacon]! % 2 === 0 };
  }
}

/**
 * Clôt la manche : calcule les réponses privées, puis démarre la suivante
 * (ou passe aux annonces finales). Renvoie les réponses par joueur.
 */
export function endRound(state: GameState): Map<PlayerId, Answer> {
  if (state.status !== "playing") throw new GameError("not_playing", "La partie n'est pas en cours");
  const answers = new Map<PlayerId, Answer>();
  for (const p of state.players) {
    if (!p.pendingAction) continue;
    const answer = answerFor(state, p, p.pendingAction);
    if (p.pendingAction.kind === "echo") p.echoLeft--;
    p.answers.push(answer);
    answers.set(p.id, answer);
    p.pendingAction = null;
  }
  if (state.round >= state.config.maxRounds) enterFinal(state);
  else startRound(state);
  return answers;
}

function startRound(state: GameState): void {
  const next = state.pile.shift();
  if (next === undefined) {
    enterFinal(state);
    return;
  }
  state.round++;
  state.radar.push(next);
  while (state.radar.length > state.config.radarMax) state.archives.push(state.radar.shift()!);
}

function enterFinal(state: GameState): void {
  state.status = "final";
  for (const p of state.players) {
    p.pendingAction = null;
    p.finalPending = isContender(p);
  }
  checkEnd(state);
}

export interface AnnounceResult {
  readonly correct: number;
  readonly decoded: boolean;
  readonly eliminated: boolean;
  readonly jammedThrough: number;
}

export function announce(state: GameState, id: PlayerId, guess: Guess): AnnounceResult {
  const p = getPlayer(state, id);
  if (!canAnnounce(state, id)) throw new GameError("cannot_announce", "Annonce impossible pour ce joueur");
  const total = state.signals.length - 1;
  if (!Array.isArray(guess) || guess.length !== 4 || guess.some((n) => !Number.isInteger(n) || n < 1 || n > total)) {
    throw new GameError("invalid_guess", `Une annonce contient 4 numéros entiers de 1 à ${total}`);
  }
  const correct = guess.filter((n, i) => n === p.code[i]).length;
  p.bestCorrect = Math.max(p.bestCorrect, correct);
  const decoded = correct === 4;

  if (state.status === "final") {
    p.finalPending = false;
    p.finalCorrect = correct;
    if (decoded) markDecoded(state, p);
  } else if (decoded) {
    markDecoded(state, p);
  } else {
    p.misses++;
    p.jammedThrough = state.round + state.config.jamRounds;
    p.pendingAction = null;
    if (p.misses >= state.config.maxMisses) p.eliminated = true;
  }
  checkEnd(state);
  return { correct, decoded, eliminated: p.eliminated, jammedThrough: p.jammedThrough };
}

/** Fin du temps des annonces finales : un joueur qui n'a pas annoncé marque 0 balise juste. */
export function forfeitFinal(state: GameState, id: PlayerId): void {
  const p = getPlayer(state, id);
  if (state.status !== "final" || !p.finalPending) return;
  p.finalPending = false;
  p.finalCorrect = 0;
  checkEnd(state);
}

function markDecoded(state: GameState, p: PlayerState): void {
  p.decodedAtRound = state.round;
  p.decodedRank = state.winners.length;
  p.pendingAction = null;
  state.winners.push(p.id);
}

function checkEnd(state: GameState): void {
  if (state.status === "playing") {
    const podiumFull = state.winners.length >= state.config.podiumSize;
    if (podiumFull || !state.players.some(isContender)) state.status = "ended";
  } else if (state.status === "final") {
    // En phase finale, tout le monde annonce avant de clore, même si le podium se remplit.
    if (!state.players.some((p) => p.finalPending)) state.status = "ended";
  }
}

export interface RankingEntry {
  readonly id: PlayerId;
  readonly place: number;
  readonly decodedAtRound: number | null;
  readonly correct: number;
  /** A fait au moins une annonce (sinon `correct` ne veut rien dire). */
  readonly announced: boolean;
  readonly eliminated: boolean;
}

/** Balises justes retenues pour le classement : l'annonce finale si elle a eu lieu, sinon la meilleure annonce. */
export function correctForRanking(p: PlayerState): number {
  return p.finalCorrect ?? p.bestCorrect;
}

/** Classement : décodeurs dans l'ordre d'arrivée, puis balises justes, éliminés en dernier. */
export function ranking(state: GameState): RankingEntry[] {
  const key = (p: PlayerState): [number, number] => {
    if (p.decodedRank !== null) return [0, p.decodedRank];
    return [p.eliminated ? 2 : 1, -correctForRanking(p)];
  };
  const sorted = [...state.players].sort((a, b) => {
    const [ga, va] = key(a);
    const [gb, vb] = key(b);
    return ga - gb || va - vb;
  });
  const result: RankingEntry[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    const tied = prev !== undefined && key(prev)[0] === key(p)[0] && key(prev)[1] === key(p)[1] && key(p)[0] !== 0;
    const place = tied ? result[i - 1]!.place : i + 1;
    result.push({ id: p.id, place, decodedAtRound: p.decodedAtRound, correct: correctForRanking(p), announced: p.finalCorrect !== null || p.misses > 0 || p.decodedAtRound !== null, eliminated: p.eliminated });
  });
  return result;
}
