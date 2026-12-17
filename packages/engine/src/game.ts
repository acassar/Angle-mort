import { MAX_PLAYERS, MIN_PLAYERS, defaultConfig } from "./config.js";
import { GameError } from "./errors.js";
import { createRng, randInt, shuffle } from "./rng.js";
import {
  FREQUENCIES,
  type Action,
  type Answer,
  type GameConfig,
  type GameState,
  type Claim,
  type Frequency,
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

  const signals: Signal[] = [{ n: 0, freq: "rouge", phase: 0 }];
  if (cfg.layout === "reguliere") {
    for (let n = 1; n <= total; n++) signals.push(signalAt(n));
  } else {
    // Fréquences réparties au hasard sur la plage, en nombre égal ; phases au hasard.
    const freqs = shuffle(
      rng,
      Array.from({ length: total }, (_, i) => FREQUENCIES[i % FREQUENCIES.length]!),
    );
    for (let n = 1; n <= total; n++) signals.push({ n, freq: freqs[n - 1]!, phase: randInt(rng, 3) as Phase });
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
      announceCount: 0,
      pendingAction: null,
      vote: null,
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
    lastRound: null,
  };
  startRound(state, null);
  return state;
}

/**
 * Table régulière : les couleurs suivent une vague de 8 (rouge, ambre, vert, bleu, bleu, vert, ambre, rouge)
 * et les lunes un cycle de 3 (nouvelle, demi, pleine). Chaque couleur compte autant de pairs que d'impairs,
 * et autant de chaque phase : Écho et Comparer gardent leur intérêt. Les paquets de 48, 60 et 72 restent équilibrés.
 */
const WAVE: readonly Frequency[] = ["rouge", "ambre", "vert", "bleu", "bleu", "vert", "ambre", "rouge"];
export function signalAt(n: number): Signal {
  return { n, freq: WAVE[(n - 1) % WAVE.length]!, phase: ((n - 1) % 3) as Phase };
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
  if (!isAction(action)) throw new GameError("invalid_action", "Action inconnue ou mal formée");
  if (action.kind !== "echo" && !state.radar.includes(action.signal)) {
    throw new GameError("signal_not_on_radar", `Le signal ${action.signal} n'est pas sur le radar`);
  }
  if (action.kind !== "situer" && !(Number.isInteger(action.beacon) && action.beacon >= 0 && action.beacon < 4)) {
    throw new GameError("invalid_beacon", "Balise invalide (0 à 3)");
  }
  if (action.kind === "echo" && p.echoLeft <= 0) throw new GameError("no_echo_left", "Plus d'Écho disponible");
  // On peut changer d'avis jusqu'à la clôture : la nouvelle action remplace l'ancienne.
  p.pendingAction = action;
}

/** Couleurs qu'on peut encore voter : il en reste dans la pioche. */
export function votableColors(state: GameState): Frequency[] {
  return FREQUENCIES.filter((f) => state.pile.some((n) => state.signals[n]!.freq === f));
}

/** Vote pour la couleur des signaux qui rempliront le radar (null retire le vote). Modifiable jusqu'à la clôture. */
export function voteColor(state: GameState, id: PlayerId, freq: Frequency | null): void {
  const p = getPlayer(state, id);
  if (state.status !== "playing") throw new GameError("not_playing", "La partie n'est pas en cours");
  if (!isContender(p)) throw new GameError("cannot_vote", "Ce joueur ne peut pas voter");
  if (freq !== null && !(FREQUENCIES as readonly unknown[]).includes(freq)) throw new GameError("invalid_color", "Couleur inconnue");
  if (freq !== null && !votableColors(state).includes(freq)) throw new GameError("color_exhausted", "Plus aucun signal de cette couleur");
  p.vote = freq;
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
 * Clôt la manche : chaque signal réservé va à son joueur ; si plusieurs le veulent, une roulette désigne
 * qui le prend, et les autres reçoivent un signal libre tiré au hasard (radar, sinon pioche).
 * Les signaux pris partent aux archives, ceux que personne n'a pris restent sur le radar.
 * Puis le radar est complété avec la couleur votée et la manche suivante démarre (ou les annonces finales).
 * Renvoie les réponses par joueur ; le détail est gardé dans state.lastRound.
 */
export function endRound(state: GameState): Map<PlayerId, Answer> {
  if (state.status !== "playing") throw new GameError("not_playing", "La partie n'est pas en cours");
  const rng = createRng((state.seed ^ Math.imul(state.round + 1, 0x9e3779b1)) >>> 0);
  const answers = new Map<PlayerId, Answer>();

  // Roulettes : un gagnant par signal disputé.
  const bySignal = new Map<number, PlayerState[]>();
  for (const p of state.players) {
    const a = p.pendingAction;
    if (a && a.kind !== "echo") bySignal.set(a.signal, [...(bySignal.get(a.signal) ?? []), p]);
  }
  const got = new Map<PlayerId, number | null>();
  const losers: PlayerState[] = [];
  for (const [signal, list] of bySignal) {
    const winner = list[randInt(rng, list.length)]!;
    got.set(winner.id, signal);
    for (const p of list) if (p !== winner) losers.push(p);
  }
  // Les perdants reçoivent un signal que personne n'a demandé : d'abord sur le radar, sinon dans la pioche.
  const free = shuffle(rng, state.radar.filter((n) => !bySignal.has(n)));
  const taken: number[] = [...bySignal.keys()];
  for (const p of losers) {
    const n = free.shift() ?? state.pile.shift() ?? null;
    got.set(p.id, n);
    if (n !== null) taken.push(n);
  }

  const claims: Claim[] = [];
  for (const p of state.players) {
    let action = p.pendingAction;
    if (!action) continue;
    if (action.kind !== "echo") {
      const n = got.get(p.id) ?? null;
      const rivals = bySignal.get(action.signal)!;
      claims.push({ id: p.id, wanted: action.signal, got: n, rivals: rivals.length > 1 ? rivals.map((r) => r.id) : [] });
      action = n === null ? null : { ...action, signal: n };
    }
    if (action) {
      const answer = answerFor(state, p, action);
      if (action.kind === "echo") p.echoLeft--;
      p.answers.push(answer);
      answers.set(p.id, answer);
    }
    p.pendingAction = null;
  }
  const takenSet = new Set(taken);
  state.radar = state.radar.filter((n) => !takenSet.has(n));
  state.archives.push(...taken);

  // Vote : la couleur la plus demandée parmi celles qui restent ; égalité tirée au hasard.
  const available = votableColors(state);
  const votes = state.players.filter((p) => p.vote !== null && isContender(p)).map((p) => ({ id: p.id, freq: p.vote! }));
  const tally = new Map<Frequency, number>();
  for (const v of votes) if (available.includes(v.freq)) tally.set(v.freq, (tally.get(v.freq) ?? 0) + 1);
  const top = Math.max(0, ...tally.values());
  const tied = [...tally].filter(([, c]) => c === top && top > 0).map(([f]) => f);
  const color = tied.length > 0 ? tied[randInt(rng, tied.length)]! : null;
  for (const p of state.players) p.vote = null;

  const resolution = { round: state.round, claims, votes, color };
  if (state.round >= state.config.maxRounds) {
    state.lastRound = { ...resolution, added: [] };
    enterFinal(state);
  } else {
    const before = new Set(state.radar);
    startRound(state, color);
    state.lastRound = { ...resolution, added: state.radar.filter((n) => !before.has(n)) };
  }
  return answers;
}

/** Complète le radar (de préférence avec la couleur votée) et démarre la manche ; annonces finales si plus rien à prendre. */
function startRound(state: GameState, color: Frequency | null): void {
  while (state.radar.length < state.config.radarMax && state.pile.length > 0) {
    const i = color === null ? -1 : state.pile.findIndex((n) => state.signals[n]!.freq === color);
    state.radar.push(state.pile.splice(Math.max(0, i), 1)[0]!);
  }
  if (state.radar.length === 0) {
    enterFinal(state);
    return;
  }
  state.round++;
}

function enterFinal(state: GameState): void {
  state.status = "final";
  for (const p of state.players) {
    p.pendingAction = null;
    p.vote = null;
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
  p.announceCount++;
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
    result.push({ id: p.id, place, decodedAtRound: p.decodedAtRound, correct: correctForRanking(p), announced: p.announceCount > 0, eliminated: p.eliminated });
  });
  return result;
}
