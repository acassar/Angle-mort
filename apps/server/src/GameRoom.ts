import { randomInt } from "node:crypto";
import { Room, matchMaker, type Client } from "@colyseus/core";
import {
  Bot,
  GameError,
  announce,
  canAct,
  createGame,
  defaultConfig,
  endRound,
  forfeitFinal,
  playerView,
  ranking,
  submitAction,
  waitingFor,
  type GameState,
  type Guess,
  type PlayerId,
  type PlayerView,
  type RoundResolution,
} from "@angle-mort/engine";
import { roomCode } from "./code.js";
import {
  AVATAR_COUNT,
  DEFAULT_SETTINGS,
  mergeSettings,
  type GameSettings,
  MAX_SEATS,
  PLAYER_COLORS,
  isAvatar,
  NAME_MAX,
  type BotLevel,
  UNLIMITED,
  type LobbyMessage,
  type LobbyPlayer,
  type RoomStatus,
  type ViewMessage,
} from "@angle-mort/protocol";

interface Seat {
  id: PlayerId;
  name: string;
  color: string;
  avatar: number;
  bot: Bot | null;
  botLevel: BotLevel | null;
  client: Client | null;
  /** Joueur humain parti en cours de partie : un bot joue à sa place. */
  replaced: boolean;
  /** Visite guidée ouverte : le chrono de la table est en pause. */
  touring: boolean;
  /** Pause de visite déjà consommée par ce joueur pendant la partie. */
  tourUsedMs: number;
  tourSince: number | null;
  tourTimer: Delayed | null;
}

export interface Timing {
  roundMs: number;
  finalMs: number;
  botMinMs: number;
  botMaxMs: number;
  reconnectSeconds: number;
  /** Durée maximale, par joueur et par partie, pendant laquelle la visite guidée suspend le chrono. */
  tourMaxMs: number;
  /** Marge après la fin affichée du chrono : une action envoyée à la dernière seconde compte encore. */
  graceMs: number;
  /** Pause après la clôture d'une manche jouée, le temps de voir sa réponse se placer. */
  revealMs: number;
  /** Temps de préparation par défaut d'un nouveau salon (l'hôte peut le changer). */
  prepMs: number;
  /** Quand tout le monde a choisi, on attend encore ce délai sans changement avant de clore : chacun peut réagir aux réservations. */
  settleMs: number;
  /** Révélation allongée d'autant quand une roulette départage des joueurs. */
  rouletteMs: number;
}

const COLORS: readonly string[] = PLAYER_COLORS;
const BOT_NAMES = ["Nova", "Orion", "Véga", "Lyra", "Atlas", "Iris", "Castor", "Pixel"];

type Delayed = { clear(): void };

export class GameRoom extends Room {
  /** Réglages de temps ; les tests les raccourcissent. */
  static timing: Timing = {
    roundMs: 60_000,
    finalMs: 60_000,
    botMinMs: 3_000,
    botMaxMs: 12_000,
    reconnectSeconds: 60,
    tourMaxMs: 180_000,
    graceMs: 1_000,
    revealMs: 5_000,
    prepMs: 30_000,
    settleMs: 3_000,
    rouletteMs: 3_000,
  };

  override maxClients = MAX_SEATS;
  private seats: Seat[] = [];
  private hostId: PlayerId | null = null;
  private status: RoomStatus = "lobby";
  private game: GameState | null = null;
  /** Clôture réelle de la phase (fin affichée + marge), horloge du serveur. */
  private deadline: number | null = null;
  /** Pendant la pause de révélation : la vue de chaque joueur figée sur la manche qui vient de se clore. */
  private revealViews: Map<PlayerId, PlayerView> | null = null;
  private revealResolution: RoundResolution | null = null;
  /** Temps de préparation avant la première manche : joueurs déjà prêts. Null hors préparation. */
  private preparing: Set<PlayerId> | null = null;
  private roundTimer: Delayed | null = null;
  /** Clôture anticipée quand plus personne n'est attendu (annulée si quelqu'un change d'avis). */
  private settleTimer: Delayed | null = null;
  /** Fin de la phase de confirmation (horloge du serveur), null hors confirmation. */
  private settleDeadline: number | null = null;
  /** Temps restant de la phase quand le chrono est suspendu par une visite guidée. */
  private pausedMs: number | null = null;
  private botTimers: Delayed[] = [];
  private botCounter = 0;
  /** Réglages choisis par l'hôte ; la durée par défaut suit GameRoom.timing (tests, variable d'environnement). */
  private settings: GameSettings = DEFAULT_SETTINGS;

  override async onCreate(): Promise<void> {
    this.roomId = await uniqueRoomCode();
    this.autoDispose = true;
    this.settings = { ...DEFAULT_SETTINGS, roundSeconds: GameRoom.timing.roundMs / 1000, prepSeconds: GameRoom.timing.prepMs / 1000 };

    this.onMessage("profile", (client, msg: { name?: unknown; color?: unknown; avatar?: unknown }) => {
      const seat = this.seatOf(client);
      if (!seat) return;
      if (typeof msg?.name === "string") seat.name = cleanName(msg.name) || seat.name;
      if (this.colorFree(msg?.color, seat)) seat.color = msg.color;
      if (isAvatar(msg?.avatar)) seat.avatar = msg.avatar;
      this.sendLobby();
    });
    this.onMessage("addBot", (client, msg: { level?: unknown }) => {
      if (!this.isHost(client) || this.status !== "lobby") return this.fail(client, "not_allowed");
      if (this.seats.length >= MAX_SEATS) return this.fail(client, "room_full");
      const level: BotLevel = msg?.level === "facile" ? "facile" : "normal";
      const n = this.botCounter++;
      this.seats.push({
        id: `bot-${n}`,
        name: `Bot ${BOT_NAMES[n % BOT_NAMES.length]}`,
        color: this.freeColor(),
        avatar: this.freeAvatar(),
        bot: new Bot(level, randomInt(2 ** 31)),
        botLevel: level,
        client: null,
        replaced: false,
        ...freshTour(),
      });
      this.syncLock();
      this.sendLobby();
    });
    this.onMessage("removeBot", (client, msg: { id?: unknown }) => {
      if (!this.isHost(client) || this.status !== "lobby") return this.fail(client, "not_allowed");
      this.seats = this.seats.filter((s) => !(s.bot && !s.replaced && s.id === msg?.id));
      this.syncLock();
      this.sendLobby();
    });
    this.onMessage("settings", (client, msg: unknown) => {
      if (!this.isHost(client) || this.status !== "lobby") return this.fail(client, "not_allowed");
      this.settings = mergeSettings(this.settings, msg);
      this.sendLobby();
    });
    this.onMessage("start", (client) => {
      if (!this.isHost(client) || this.status !== "lobby") return this.fail(client, "not_allowed");
      if (this.seats.length < 2) return this.fail(client, "not_enough_players");
      this.startGame();
    });
    this.onMessage("ready", (client) => {
      const seat = this.seatOf(client);
      if (!seat || !this.preparing) return;
      this.preparing.add(seat.id);
      if (!this.endPrepIfReady()) this.sendViews();
    });
    this.onMessage("backToLobby", (client) => {
      if (!this.isHost(client) || this.status !== "ended") return this.fail(client, "not_allowed");
      this.backToLobby();
    });
    this.onMessage("action", (client, msg: unknown) => {
      const seat = this.seatOf(client);
      if (!seat || !this.game) return this.fail(client, "not_playing");
      if (this.revealViews) return this.fail(client, "round_closing");
      if (this.preparing) return this.fail(client, "preparing");
      if (this.guard(client, () => submitAction(this.game!, seat.id, msg as never))) this.afterChange();
    });
    this.onMessage("tour", (client, msg: { active?: unknown }) => {
      const seat = this.seatOf(client);
      if (!seat || seat.bot) return;
      this.setTouring(seat, msg?.active === true);
    });
    this.onMessage("announce", (client, msg: { guess?: unknown }) => {
      const seat = this.seatOf(client);
      if (!seat || !this.game) return this.fail(client, "not_playing");
      if (this.revealViews) return this.fail(client, "round_closing");
      if (this.preparing) return this.fail(client, "preparing");
      this.guard(client, () => this.doAnnounce(seat, msg?.guess as Guess));
    });
  }

  override onAuth(): boolean {
    // Les places se comptent bots compris, et on ne rejoint pas une partie en cours.
    if (this.status !== "lobby") throw new Error("game_in_progress");
    if (this.seats.length >= MAX_SEATS) throw new Error("room_full");
    return true;
  }

  override onJoin(client: Client, options?: { name?: unknown; color?: unknown; avatar?: unknown }): void {
    // Revérifié ici : entre onAuth et onJoin, la partie a pu démarrer ou un bot a pu prendre la place.
    if (this.status !== "lobby") throw new Error("game_in_progress");
    if (this.seats.length >= MAX_SEATS) throw new Error("room_full");
    const name = (typeof options?.name === "string" && cleanName(options.name)) || `Joueur ${this.seats.length + 1}`;
    const color = this.colorFree(options?.color) ? options.color : this.freeColor();
    const avatar = isAvatar(options?.avatar) ? options.avatar : this.freeAvatar();
    this.seats.push({ id: client.sessionId, name, color, avatar, bot: null, botLevel: null, client, replaced: false, ...freshTour() });
    this.hostId ??= client.sessionId;
    this.syncLock();
    this.sendLobby();
  }

  override async onDrop(client: Client): Promise<void> {
    const seat = this.seatOf(client);
    if (seat) {
      seat.client = null;
      this.setTouring(seat, false);
    }
    this.sendLobby();
    await this.allowReconnection(client, GameRoom.timing.reconnectSeconds);
  }

  override onReconnect(client: Client): void {
    const seat = this.seats.find((s) => s.id === client.sessionId);
    if (!seat) return;
    seat.client = client;
    this.hostId ??= seat.id;
    this.sendLobby();
    if (this.game) this.sendView(seat);
  }

  override onLeave(client: Client): void {
    const seat = this.seats.find((s) => s.id === client.sessionId);
    if (!seat) return;
    seat.client = null;
    this.setTouring(seat, false);
    if (this.status === "lobby") {
      this.seats = this.seats.filter((s) => s !== seat);
    } else if (!seat.bot) {
      // Départ définitif en cours de partie : un bot « normal » reprend la place.
      seat.bot = new Bot("normal", randomInt(2 ** 31));
      seat.replaced = true;
      if (this.status === "playing") this.scheduleBot(seat);
    }
    if (this.hostId === seat.id) {
      // Priorité à un humain connecté, sinon à un humain en cours de reconnexion.
      const humans = this.seats.filter((s) => !s.bot);
      this.hostId = (humans.find((s) => s.client) ?? humans[0])?.id ?? null;
    }
    this.syncLock();
    this.sendLobby();
    this.endPrepIfReady();
  }

  override onDispose(): void {
    this.clearTimers();
    for (const seat of this.seats) seat.tourTimer?.clear();
  }

  // --- Partie -------------------------------------------------------------

  private startGame(): void {
    const { maxMisses, maxRounds, layout } = this.settings;
    const config = { ...defaultConfig(this.seats.length), maxMisses, maxRounds, layout };
    this.game = createGame(
      this.seats.map((s) => s.id),
      randomInt(2 ** 31),
      config,
    );
    this.status = "playing";
    for (const seat of this.seats) {
      seat.tourTimer?.clear();
      Object.assign(seat, { ...freshTour(), touring: seat.touring && seat.client !== null });
      if (seat.touring) this.armTourCap(seat);
    }
    this.syncLock();
    this.sendLobby();
    const prepMs = this.settings.prepSeconds * 1000;
    if (prepMs > 0) this.beginPrep(this.unlimited() ? null : prepMs);
    else this.beginPhase();
  }

  /**
   * Temps de préparation : le chrono tourne, chacun peut rayer sa grille, personne n'agit encore.
   * Sans limite de temps (ms null), il dure jusqu'à ce que tous les humains soient prêts.
   */
  private beginPrep(ms: number | null): void {
    this.clearTimers();
    this.preparing = new Set(this.seats.filter((s) => s.bot && !s.replaced).map((s) => s.id));
    this.armClock(ms);
    this.sendViews();
  }

  /** Démarre le chrono de la phase, ou le met en attente si une visite guidée est ouverte. Rien sans limite de temps. */
  private armClock(ms: number | null): void {
    this.pausedMs = null;
    this.deadline = null;
    if (ms === null) return;
    if (this.anyTouring()) this.pausedMs = ms;
    else this.startClock(ms);
  }

  /**
   * Clôt la préparation dès que chaque humain s'est déclaré prêt. Renvoie vrai si la manche 1 démarre.
   * Un joueur en cours de reconnexion n'est pas prêt ; parti pour de bon, un bot le remplace et ne bloque plus.
   */
  private endPrepIfReady(): boolean {
    const ready = this.preparing;
    if (!ready || this.status !== "playing") return false;
    if (!this.seats.every((s) => s.bot !== null || ready.has(s.id))) return false;
    this.preparing = null;
    this.beginPhase();
    return true;
  }

  /** Démarre le chrono de la manche (ou des annonces finales) et réveille les bots. */
  private beginPhase(): void {
    const game = this.game!;
    this.clearTimers();
    if (game.status === "ended") return this.finish();
    this.armClock(game.status === "final" ? this.finalMs() : this.roundMs());
    for (const seat of this.seats) if (seat.bot) this.scheduleBot(seat);
    this.sendViews();
  }

  /** Lance le chrono : `ms` est la durée affichée, la phase se clôt après la marge. */
  private startClock(ms: number): void {
    const total = ms + GameRoom.timing.graceMs;
    this.deadline = Date.now() + total;
    this.roundTimer = this.clock.setTimeout(() => this.closePhase(), total);
  }

  /** Temps restant affiché aux joueurs (sans la marge). */
  private displayedRemaining(): number | null {
    return this.deadline === null ? null : Math.max(0, this.deadline - Date.now() - GameRoom.timing.graceMs);
  }

  private anyTouring(): boolean {
    return this.seats.some((s) => s.touring && s.client !== null);
  }

  /** Ouvre ou ferme la visite guidée d'un joueur, puis suspend ou relance le chrono de la table. */
  private setTouring(seat: Seat, active: boolean): void {
    if (seat.touring === active) return;
    const now = Date.now();
    if (active) {
      if (this.status === "playing" && seat.tourUsedMs >= GameRoom.timing.tourMaxMs) return;
      seat.touring = true;
      seat.tourSince = now;
      if (this.status === "playing") this.armTourCap(seat);
    } else {
      if (seat.tourSince !== null && this.status === "playing") seat.tourUsedMs += now - seat.tourSince;
      seat.touring = false;
      seat.tourSince = null;
      seat.tourTimer?.clear();
      seat.tourTimer = null;
    }
    this.syncPause();
  }

  /** Une visite oubliée ouverte ne bloque pas la table indéfiniment. */
  private armTourCap(seat: Seat): void {
    seat.tourTimer?.clear();
    seat.tourSince = Date.now();
    const left = Math.max(0, GameRoom.timing.tourMaxMs - seat.tourUsedMs);
    seat.tourTimer = this.clock.setTimeout(() => this.setTouring(seat, false), left);
  }

  private syncPause(): void {
    const game = this.game;
    if (!game || this.status !== "playing" || (game.status !== "playing" && game.status !== "final")) return;
    const touring = this.anyTouring();
    if (touring && this.roundTimer && this.deadline !== null) {
      this.pausedMs = this.displayedRemaining();
      this.roundTimer.clear();
      this.roundTimer = null;
      this.deadline = null;
      this.sendViews();
    } else if (!touring && this.pausedMs !== null) {
      // Petit délai de grâce pour reprendre ses esprits après la visite.
      const ms = Math.max(this.pausedMs, Math.min(5_000, this.roundMs() ?? 5_000));
      this.pausedMs = null;
      this.startClock(ms);
      this.sendViews();
    }
  }

  private closePhase(): void {
    const game = this.game;
    if (!game) return;
    if (this.preparing) {
      this.preparing = null;
      return this.beginPhase();
    }
    if (game.status === "playing") {
      // Vues figées sur la manche close, envoyées pendant la révélation.
      const frozen = new Map(this.seats.map((s) => [s.id, playerView(game, s.id)] as const));
      const answers = endRound(game);
      const resolution = game.lastRound;
      const reveal = (answers.size > 0 || (resolution?.claims.length ?? 0) > 0) && GameRoom.timing.revealMs > 0;
      if (reveal) {
        this.clearTimers();
        this.deadline = null;
        this.pausedMs = null;
        this.revealViews = frozen;
        this.revealResolution = resolution;
        this.sendViews();
      }
      for (const [id, answer] of answers) {
        const seat = this.seats.find((s) => s.id === id);
        seat?.client?.send("answer", answer);
      }
      if (reveal) {
        // La manche suivante attend un instant : chacun voit les prises, les roulettes et sa réponse se placer.
        const roulette = resolution?.claims.some((c) => c.rivals.length > 0) ? GameRoom.timing.rouletteMs : 0;
        this.roundTimer = this.clock.setTimeout(() => this.beginPhase(), GameRoom.timing.revealMs + roulette);
        return;
      }
    } else if (game.status === "final") {
      for (const p of game.players) forfeitFinal(game, p.id);
    }
    this.beginPhase();
  }

  /**
   * Après une action : si plus personne n'est attendu, la manche se clôt après un court délai
   * (chacun peut encore réagir aux réservations des autres ; un changement ne relance pas le délai), sans attendre le chrono.
   */
  private afterChange(): void {
    const game = this.game;
    if (!game) return;
    if (game.status === "ended") return this.finish();
    const allChosen = game.status === "playing" && waitingFor(game).length === 0;
    // Phase de confirmation : tout le monde a choisi, chacun peut encore changer d'avis
    // pendant ce délai, mais un changement ne relance pas le décompte.
    if (allChosen && this.settleTimer) return this.sendViews();
    this.settleTimer?.clear();
    this.settleTimer = null;
    this.settleDeadline = null;
    if (allChosen) {
      const settle = GameRoom.timing.settleMs;
      if (settle <= 0) return this.closePhase();
      this.settleDeadline = Date.now() + settle;
      this.settleTimer = this.clock.setTimeout(() => {
        this.settleTimer = null;
        this.settleDeadline = null;
        if (this.game === game && game.status === "playing" && waitingFor(game).length === 0) this.closePhase();
      }, settle);
    }
    this.sendViews();
  }

  private doAnnounce(seat: Seat, guess: Guess): void {
    const game = this.game!;
    const phaseBefore = game.status;
    const result = announce(game, seat.id, guess);
    seat.client?.send("announceResult", result);
    this.broadcast("event", { type: "announce", playerId: seat.id, decoded: result.decoded, eliminated: result.eliminated });
    if (phaseBefore === "final" && game.status === "final") this.sendViews();
    else if (phaseBefore !== "final" && game.status === "final") this.beginPhase();
    else this.afterChange();
  }

  private scheduleBot(seat: Seat): void {
    const { botMinMs, botMaxMs } = GameRoom.timing;
    const delay = botMinMs + randomInt(Math.max(1, botMaxMs - botMinMs + 1));
    const timer = this.clock.setTimeout(() => this.botTurn(seat), delay);
    this.botTimers.push(timer);
  }

  private botTurn(seat: Seat, attempt = 0): void {
    const game = this.game;
    if (!game || !seat.bot || game.status === "ended") return;
    if (this.revealViews || this.preparing) return;
    const decision = seat.bot.decide(playerView(game, seat.id));
    try {
      if (decision.guess) this.doAnnounce(seat, decision.guess);
      else if (decision.action && canAct(game, seat.id) && !game.players.find((p) => p.id === seat.id)!.pendingAction) {
        submitAction(game, seat.id, decision.action);
        this.afterChange();
      }
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
    }
    // Décision sans effet : on retente pour ne pas faire attendre la table jusqu'au chrono.
    if (this.game === game && waitingFor(game).includes(seat.id) && attempt < 3) {
      this.botTimers.push(this.clock.setTimeout(() => this.botTurn(seat, attempt + 1), GameRoom.timing.botMinMs));
    }
  }

  private finish(): void {
    this.clearTimers();
    this.status = "ended";
    this.deadline = null;
    this.pausedMs = null;
    this.sendLobby();
    this.sendViews();
  }

  private backToLobby(): void {
    this.clearTimers();
    this.game = null;
    this.pausedMs = null;
    this.status = "lobby";
    // Les joueurs partis pendant la partie libèrent leur place.
    this.seats = this.seats.filter((s) => !s.replaced);
    this.syncLock();
    this.sendLobby();
  }

  // --- Utilitaires --------------------------------------------------------

  private unlimited(): boolean {
    return this.settings.roundSeconds === UNLIMITED;
  }

  /** Durée d'une manche, null sans limite de temps. */
  private roundMs(): number | null {
    return this.unlimited() ? null : this.settings.roundSeconds * 1000;
  }

  /** Les annonces finales gardent au moins leur durée par défaut : saisir 4 numéros prend du temps. Null sans limite. */
  private finalMs(): number | null {
    const round = this.roundMs();
    return round === null ? null : Math.max(GameRoom.timing.finalMs, round);
  }

  private clearTimers(): void {
    this.revealViews = null;
    this.revealResolution = null;
    this.settleTimer?.clear();
    this.settleTimer = null;
    this.settleDeadline = null;
    this.preparing = null;
    this.roundTimer?.clear();
    this.roundTimer = null;
    for (const t of this.botTimers) t.clear();
    this.botTimers = [];
  }

  private seatOf(client: Client): Seat | undefined {
    return this.seats.find((s) => s.client === client || (s.id === client.sessionId && !s.bot));
  }

  private isHost(client: Client): boolean {
    return client.sessionId === this.hostId;
  }

  /** Couleur autorisée et libre (sa propre couleur compte comme libre). */
  private colorFree(color: unknown, self?: Seat): color is string {
    return typeof color === "string" && COLORS.includes(color) && !this.seats.some((s) => s !== self && s.color === color);
  }

  /** Avatar au hasard, de préférence pas encore porté dans le salon. */
  private freeAvatar(): number {
    const used = new Set(this.seats.map((s) => s.avatar));
    const free = [...Array(AVATAR_COUNT).keys()].filter((a) => !used.has(a));
    return free.length > 0 ? free[randomInt(free.length)]! : randomInt(AVATAR_COUNT);
  }

  private freeColor(): string {
    const used = new Set(this.seats.map((s) => s.color));
    return COLORS.find((c) => !used.has(c)) ?? COLORS[0]!;
  }

  private syncLock(): void {
    // Les bots occupent des places : Colyseus ne compte que les humains et les réservations.
    this.maxClients = MAX_SEATS - this.seats.filter((s) => s.bot && !s.replaced).length;
    const full = this.seats.length >= MAX_SEATS;
    if (this.status !== "lobby" || full) void this.lock();
    else void this.unlock();
  }

  /** Exécute fn ; renvoie false et signale le code d'erreur au client si le moteur refuse. */
  private guard(client: Client, fn: () => void): boolean {
    try {
      fn();
      return true;
    } catch (e) {
      if (e instanceof GameError) {
        this.fail(client, e.code);
        return false;
      }
      throw e;
    }
  }

  private fail(client: Client, code: string): void {
    client.send("error", { code });
  }

  private lobbyMessage(): LobbyMessage {
    const players: LobbyPlayer[] = this.seats.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      avatar: s.avatar,
      isBot: s.bot !== null && !s.replaced,
      botLevel: s.replaced ? null : s.botLevel,
      connected: s.bot !== null || s.client !== null,
    }));
    return { code: this.roomId, hostId: this.hostId, status: this.status, players, settings: this.settings, roundSeconds: (this.roundMs() ?? 0) / 1000, finalSeconds: (this.finalMs() ?? 0) / 1000, prepSeconds: this.settings.prepSeconds };
  }

  private sendLobby(): void {
    this.broadcast("lobby", this.lobbyMessage());
  }

  private sendView(seat: Seat): void {
    const game = this.game;
    if (!game || !seat.client || !game.players.some((p) => p.id === seat.id)) return;
    const frozen = this.revealViews?.get(seat.id);
    const msg: ViewMessage = {
      view: frozen ?? playerView(game, seat.id),
      remainingMs: frozen ? 0 : this.displayedRemaining(),
      pausedMs: this.pausedMs,
      revealing: frozen !== undefined,
      preparing: this.preparing
        ? { ready: [...this.preparing], waitingFor: this.seats.filter((s) => s.bot === null).map((s) => s.id) }
        : null,
      ranking: game.status === "ended" ? ranking(game) : null,
      resolution: frozen ? this.revealResolution : null,
      confirmingMs: !frozen && this.settleDeadline !== null ? Math.max(0, this.settleDeadline - Date.now()) : null,
    };
    seat.client.send("view", msg);
  }

  private sendViews(): void {
    for (const seat of this.seats) this.sendView(seat);
  }
}

async function uniqueRoomCode(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = roomCode();
    if ((await matchMaker.query({ roomId: code })).length === 0) return code;
  }
  throw new Error("no_room_code");
}

function freshTour(): Pick<Seat, "touring" | "tourUsedMs" | "tourSince" | "tourTimer"> {
  return { touring: false, tourUsedMs: 0, tourSince: null, tourTimer: null };
}

function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, NAME_MAX);
}
