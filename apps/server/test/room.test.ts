import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { boot, type ColyseusTestServer } from "@colyseus/testing";
import type { Room as ClientRoom } from "@colyseus/sdk";
import { createServer } from "../src/app.config.js";
import { GameRoom } from "../src/GameRoom.js";
import type { LobbyMessage, ViewMessage } from "@angle-mort/protocol";
import type { GameState, Guess } from "@angle-mort/engine";

let colyseus: ColyseusTestServer;

beforeAll(async () => {
  colyseus = await boot(createServer());
});
afterAll(async () => {
  await colyseus.shutdown();
});
beforeEach(async () => {
  GameRoom.timing = { roundMs: 2_000, finalMs: 2_000, botMinMs: 5, botMaxMs: 20, reconnectSeconds: 1, tourMaxMs: 60_000, graceMs: 0, revealMs: 0, prepMs: 0, settleMs: 0, rouletteMs: 0 };
  await colyseus.cleanup();
});

/** Enregistre les messages reçus et permet d'attendre le prochain qui vérifie une condition. */
function recorder(room: ClientRoom) {
  const log: { type: string; payload: any }[] = [];
  const waiters: { type: string; pred: (p: any) => boolean; resolve: (p: any) => void; from: number }[] = [];
  room.onMessage("*", (type, payload) => {
    log.push({ type: String(type), payload });
    for (const w of [...waiters]) {
      if (w.type === type && w.pred(payload)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(payload);
      }
    }
  });
  return {
    log,
    last<T = any>(type: string): T | undefined {
      return [...log].reverse().find((m) => m.type === type)?.payload as T | undefined;
    },
    next<T = any>(type: string, pred: (p: T) => boolean = () => true, timeoutMs = 3_000): Promise<T> {
      const found = log.find((m) => m.type === type && pred(m.payload));
      if (found) return Promise.resolve(found.payload as T);
      return new Promise<T>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`pas de message ${type}`)), timeoutMs);
        waiters.push({ type, pred: pred as (p: any) => boolean, from: log.length, resolve: (p) => (clearTimeout(t), resolve(p)) });
      });
    },
    clear() {
      log.length = 0;
    },
  };
}

async function hostRoom(name = "Adrien") {
  const room = await colyseus.sdk.create("partie", { name });
  const rec = recorder(room);
  const lobby = await rec.next<LobbyMessage>("lobby");
  return { room, rec, lobby };
}

async function joinRoom(code: string, name: string) {
  const room = await colyseus.sdk.joinById(code, { name });
  const rec = recorder(room);
  await rec.next<LobbyMessage>("lobby", (l) => l.players.some((p) => p.id === room.sessionId));
  return { room, rec };
}

const serverGame = (code: string) => (colyseus.getRoomById(code) as unknown as { game: GameState }).game;

describe("salon", () => {
  it("crée un salon avec un code court et l'hôte", async () => {
    const { room, lobby } = await hostRoom();
    expect(lobby.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(room.roomId).toBe(lobby.code);
    expect(lobby.hostId).toBe(room.sessionId);
    expect(lobby.players[0]).toMatchObject({ name: "Adrien", isBot: false, connected: true });
  });

  it("accueille 8 places bots compris, puis refuse le 9e", async () => {
    const { room, lobby, rec } = await hostRoom();
    for (let i = 0; i < 3; i++) await joinRoom(lobby.code, `Ami ${i}`);
    for (let i = 0; i < 4; i++) room.send("addBot", { level: "normal" });
    const full = await rec.next<LobbyMessage>("lobby", (l) => l.players.length === 8);
    expect(full.players.filter((p) => p.isBot)).toHaveLength(4);
    await expect(colyseus.sdk.joinById(lobby.code, { name: "Neuf" })).rejects.toThrow();
  });

  it("réserve les commandes à l'hôte", async () => {
    const { lobby } = await hostRoom();
    const guest = await joinRoom(lobby.code, "Léa");
    guest.room.send("start", {});
    expect(await guest.rec.next("error")).toEqual({ code: "not_allowed" });
  });

  it("applique les réglages de l'hôte, ignore les valeurs non proposées et les transmet au moteur", async () => {
    const host = await hostRoom();
    expect(host.lobby.settings).toMatchObject({ difficulty: "facile", maxMisses: 2, maxRounds: 20 });
    host.room.send("settings", { roundSeconds: 45, difficulty: "difficile", prepSeconds: 7, maxMisses: 1, maxRounds: 99 });
    const l = await host.rec.next<LobbyMessage>("lobby", (m) => m.settings.roundSeconds === 45);
    expect(l.settings).toEqual({ roundSeconds: 45, difficulty: "difficile", prepSeconds: 0, maxMisses: 1, maxRounds: 20, layout: "reguliere" });
    host.rec.clear();
    host.room.send("settings", { difficulty: "impossible" });
    host.room.send("settings", { maxRounds: 15 });
    expect((await host.rec.next<LobbyMessage>("lobby", (m) => m.settings.maxRounds === 15)).settings.difficulty).toBe("difficile");
    host.room.send("settings", { maxRounds: 20 });
    await host.rec.next<LobbyMessage>("lobby", (m) => m.settings.maxRounds === 20);
    expect(l.roundSeconds).toBe(45);
    expect(l.finalSeconds).toBe(45);

    const guest = await joinRoom(host.lobby.code, "Léa");
    guest.room.send("settings", { maxMisses: 3 });
    expect(await guest.rec.next("error")).toEqual({ code: "not_allowed" });

    host.room.send("start", {});
    const view = await host.rec.next<ViewMessage>("view");
    expect(view.view.config).toMatchObject({ maxMisses: 1, maxRounds: 20 });
    expect(view.remainingMs).toBeGreaterThan(40_000);
    host.room.send("settings", { maxMisses: 3 });
    expect(await host.rec.next("error")).toEqual({ code: "not_allowed" });
  });

  it("refuse une couleur déjà prise", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    const hostColor = host.lobby.players[0]!.color;
    guest.room.send("profile", { name: "Léa B", color: hostColor });
    const l = await guest.rec.next<LobbyMessage>("lobby", (m) => m.players.some((p) => p.name === "Léa B"));
    expect(l.players.find((p) => p.id === guest.room.sessionId)!.color).not.toBe(hostColor);
  });

  it("garde l'avatar et la couleur choisis, et refuse un avatar invalide", async () => {
    const host = await hostRoom();
    const room = await colyseus.sdk.joinById(host.lobby.code, { name: "Zoé", avatar: 7, color: "#F472B6" });
    const me = () => host.rec.next<LobbyMessage>("lobby", (m) => m.players.some((p) => p.id === room.sessionId));
    let p = (await me()).players.find((x) => x.id === room.sessionId)!;
    expect(p.avatar).toBe(7);
    expect(p.color).toBe("#F472B6");
    room.send("profile", { avatar: 99 });
    room.send("profile", { avatar: 3, name: "Zoé 2" });
    const l = await host.rec.next<LobbyMessage>("lobby", (m) => m.players.some((x) => x.name === "Zoé 2"));
    p = l.players.find((x) => x.id === room.sessionId)!;
    expect(p.avatar).toBe(3);
    await room.leave(true);
  });

  it("transmet le rôle d'hôte quand l'hôte part", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    await host.room.leave(true);
    const l = await guest.rec.next<LobbyMessage>("lobby", (m) => m.players.length === 1);
    expect(l.hostId).toBe(guest.room.sessionId);
  });

  it("refuse de démarrer seul", async () => {
    const { room, rec } = await hostRoom();
    room.send("start", {});
    expect(await rec.next("error")).toEqual({ code: "not_enough_players" });
  });
});

describe("partie", () => {
  it("n'envoie jamais à un joueur son propre code", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("addBot", { level: "normal" });
    await host.rec.next<LobbyMessage>("lobby", (l) => l.players.length === 3);
    host.room.send("start", {});
    const v1 = await host.rec.next<ViewMessage>("view");
    const v2 = await guest.rec.next<ViewMessage>("view");
    const game = serverGame(host.lobby.code);
    for (const [view, id] of [
      [v1, host.room.sessionId],
      [v2, guest.room.sessionId],
    ] as const) {
      expect(view.view.players.find((p) => p.id === id)!.code).toBeNull();
      expect(view.view.myBeacons.every((b) => b.n === null)).toBe(true);
      const own = game.players.find((p) => p.id === id)!.code;
      expect(JSON.stringify({ ...view.view, signals: [] })).not.toContain(own.join(","));
      expect(view.remainingMs).toBeGreaterThan(0);
      expect(view.revealing).toBe(false);
    }
    const others = v1.view.players.filter((p) => p.id !== host.room.sessionId);
    expect(others.every((p) => p.code?.length === 4)).toBe(true);
  });

  it("clôt la manche dès que tout le monde a joué et renvoie les réponses privées", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    const signal = v.view.radar[0]!;
    host.room.send("action", { kind: "situer", signal });
    guest.room.send("action", { kind: "comparer", signal: v.view.radar[1]!, beacon: 0 });
    const a1 = await host.rec.next("answer");
    const a2 = await guest.rec.next("answer");
    expect(a1).toMatchObject({ kind: "situer", signal });
    expect(a2).toMatchObject({ kind: "comparer", signal: v.view.radar[1]!, beacon: 0 });
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
  });

  it("fige la manche close quelques instants pour montrer les réponses", async () => {
    GameRoom.timing.revealMs = 400;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    const signal = v.view.radar[0]!;
    host.room.send("action", { kind: "situer", signal });
    guest.room.send("action", { kind: "situer", signal });
    const frozen = await host.rec.next<ViewMessage>("view", (m) => m.revealing);
    expect(frozen.view.round).toBe(1);
    expect(frozen.remainingMs).toBe(0);
    await host.rec.next("answer");
    const t0 = Date.now();
    host.room.send("action", { kind: "situer", signal });
    expect(await host.rec.next("error")).toEqual({ code: "round_closing" });
    const next = await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
    expect(next.revealing).toBe(false);
    expect(Date.now() - t0).toBeGreaterThan(250);
  });

  it("montre qui réserve quoi et règle les conflits à la roulette", async () => {
    GameRoom.timing.revealMs = 300;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    const [a, b] = v.view.radar as [number, number];
    host.room.send("action", { kind: "situer", signal: b });
    const seen = await guest.rec.next<ViewMessage>("view", (m) => m.view.players.some((p) => p.id === host.room.sessionId && p.claim === b));
    expect(seen.view.round).toBe(1);
    // Changement d'avis : le même signal que l'invitée, roulette à la clôture.
    host.room.send("action", { kind: "situer", signal: a });
    await guest.rec.next<ViewMessage>("view", (m) => m.view.players.some((p) => p.id === host.room.sessionId && p.claim === a));
    guest.room.send("action", { kind: "comparer", signal: a, beacon: 0 });
    const frozen = await host.rec.next<ViewMessage>("view", (m) => m.revealing);
    expect(frozen.resolution!.claims.map((c) => [...c.rivals].sort())).toEqual([[host.room.sessionId, guest.room.sessionId].sort(), [host.room.sessionId, guest.room.sessionId].sort()]);
    const next = await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
    expect(next.resolution).toBeNull();
    expect(next.view.lastRound!.added).toHaveLength(2);
    expect(next.view.radar).toHaveLength(3);
  });

  it("attend un court délai sans changement avant de clore une manche où tout le monde a choisi", async () => {
    GameRoom.timing.settleMs = 300;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    const t0 = Date.now();
    host.room.send("action", { kind: "situer", signal: v.view.radar[0]! });
    guest.room.send("action", { kind: "situer", signal: v.view.radar[1]! });
    const confirming = await host.rec.next<ViewMessage>("view", (m) => m.confirmingMs !== null);
    expect(confirming.confirmingMs).toBeGreaterThan(200);
    expect(confirming.view.round).toBe(1);
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
    expect(Date.now() - t0).toBeGreaterThan(250);
  });

  it("changer d'avis pendant la confirmation ne relance pas le délai", async () => {
    GameRoom.timing.settleMs = 600;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    host.room.send("action", { kind: "situer", signal: v.view.radar[0]! });
    guest.room.send("action", { kind: "situer", signal: v.view.radar[1]! });
    await host.rec.next<ViewMessage>("view", (m) => m.confirmingMs !== null);
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, 300));
    host.room.send("action", { kind: "situer", signal: v.view.radar[2]! });
    const changed = await host.rec.next<ViewMessage>("view", (m) => m.view.myAction?.signal === v.view.radar[2]);
    expect(changed.confirmingMs).not.toBeNull();
    expect(changed.confirmingMs!).toBeLessThan(450);
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2 || m.revealing);
    expect(Date.now() - t0).toBeLessThan(800);
  });

  it("sans limite de temps : pas de chrono, la manche attend tout le monde", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("settings", { roundSeconds: 0 });
    const l = await host.rec.next<LobbyMessage>("lobby", (m) => m.settings.roundSeconds === 0);
    expect(l.roundSeconds).toBe(0);
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    expect(v.remainingMs).toBeNull();
    host.room.send("action", { kind: "situer", signal: v.view.radar[0]! });
    await new Promise((r) => setTimeout(r, 2_300));
    expect(host.rec.last<ViewMessage>("view")!.view.round).toBe(1);
    guest.room.send("action", { kind: "situer", signal: v.view.radar[1]! });
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
  });

  it("laisse une marge après la fin affichée du chrono", async () => {
    GameRoom.timing.roundMs = 200;
    GameRoom.timing.graceMs = 300;
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    const v = await host.rec.next<ViewMessage>("view");
    expect(v.remainingMs).toBeLessThanOrEqual(200);
    await new Promise((r) => setTimeout(r, 350));
    expect(serverGame(host.lobby.code).round).toBe(1);
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
  });

  it("avance au chrono quand personne ne joue", async () => {
    GameRoom.timing.roundMs = 150;
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 3);
  });

  it("ouvre la partie par un temps de préparation où l'on ne peut pas encore agir", async () => {
    GameRoom.timing.prepMs = 300;
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("addBot", { level: "normal" });
    await host.rec.next<LobbyMessage>("lobby", (l) => l.players.length === 3);
    expect(host.lobby.prepSeconds).toBe(0.3);
    host.room.send("start", {});
    const prep = await host.rec.next<ViewMessage>("view");
    expect(prep.preparing).not.toBeNull();
    expect(prep.view.round).toBe(1);
    expect(prep.remainingMs).toBeLessThanOrEqual(300);
    host.room.send("action", { kind: "situer", signal: prep.view.radar[0]! });
    expect(await host.rec.next("error")).toEqual({ code: "preparing" });
    expect(serverGame(host.lobby.code).players.every((p) => p.pendingAction === null)).toBe(true);
    const round = await host.rec.next<ViewMessage>("view", (m) => m.preparing === null);
    expect(round.view.round).toBe(1);
    expect(round.remainingMs).toBeGreaterThan(1_000);
  });

  it("démarre la manche 1 dès que tous les joueurs sont prêts", async () => {
    GameRoom.timing.prepMs = 20_000;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("addBot", { level: "normal" });
    await host.rec.next<LobbyMessage>("lobby", (l) => l.players.length === 3);
    host.room.send("start", {});
    await host.rec.next<ViewMessage>("view", (m) => m.preparing !== null);
    host.room.send("ready", {});
    const half = await guest.rec.next<ViewMessage>("view", (m) => m.preparing?.ready.includes(host.room.sessionId) ?? false);
    expect(half.preparing!.ready).toHaveLength(2);
    expect(half.preparing!.waitingFor).toEqual([host.room.sessionId, guest.room.sessionId]);
    guest.room.send("ready", {});
    const round = await host.rec.next<ViewMessage>("view", (m) => m.preparing === null);
    expect(round.remainingMs).toBeGreaterThan(1_000);
    expect(round.view.round).toBe(1);
  });

  it("suspend le chrono pendant la visite guidée, puis le relance", async () => {
    GameRoom.timing.roundMs = 300;
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next<ViewMessage>("view");
    host.room.send("tour", { active: true });
    const paused = await host.rec.next<ViewMessage>("view", (m) => m.pausedMs !== null);
    expect(paused.remainingMs).toBeNull();
    expect(paused.view.round).toBe(1);
    // Bien au-delà de la manche : elle ne doit pas avoir avancé.
    await new Promise((r) => setTimeout(r, 700));
    expect(serverGame(host.lobby.code).round).toBe(1);
    host.rec.clear();
    host.room.send("tour", { active: false });
    const resumed = await host.rec.next<ViewMessage>("view", (m) => m.pausedMs === null && m.remainingMs !== null && m.view.round === 1);
    expect(resumed.remainingMs).toBeGreaterThan(0);
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2);
  });

  it("ne suspend pas le chrono au-delà du plafond de visite", async () => {
    GameRoom.timing.roundMs = 300;
    GameRoom.timing.tourMaxMs = 200;
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next<ViewMessage>("view");
    host.room.send("tour", { active: true });
    await host.rec.next<ViewMessage>("view", (m) => m.pausedMs !== null);
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2, 2_000);
  });

  it("signale une action invalide par un code", async () => {
    const host = await hostRoom();
    await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next("view");
    host.room.send("action", { kind: "situer", signal: 9999 });
    expect(await host.rec.next("error")).toEqual({ code: "signal_not_on_radar" });
  });

  it("termine sur une annonce juste, publie l'événement et le classement", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next("view");
    const code = serverGame(host.lobby.code).players.find((p) => p.id === guest.room.sessionId)!.code;
    guest.room.send("announce", { guess: [...code] as unknown as Guess });
    expect(await guest.rec.next("announceResult")).toMatchObject({ correct: 4, decoded: true });
    expect(await host.rec.next("event")).toMatchObject({ type: "announce", playerId: guest.room.sessionId, decoded: true });
    const end = await host.rec.next<ViewMessage>("view", (m) => m.view.status === "ended");
    expect(end.ranking![0]).toMatchObject({ id: guest.room.sessionId, place: 1 });
    expect(end.view.myBeacons.every((b) => b.n !== null)).toBe(true);
    host.room.send("backToLobby", {});
    await host.rec.next<LobbyMessage>("lobby", (l) => l.status === "lobby");
  });

  it("joue une partie complète à 8 avec des bots", async () => {
    GameRoom.timing.roundMs = 300;
    GameRoom.timing.finalMs = 300;
    const host = await hostRoom();
    for (let i = 0; i < 7; i++) host.room.send("addBot", { level: i % 2 ? "facile" : "normal" });
    await host.rec.next<LobbyMessage>("lobby", (l) => l.players.length === 8);
    host.room.send("start", {});
    const end = await host.rec.next<ViewMessage>("view", (m) => m.view.status === "ended", 15_000);
    expect(end.ranking).toHaveLength(8);
    expect(serverGame(host.lobby.code).config.signalsPerFrequency).toBe(24);
  }, 20_000);

  it("remplace par un bot un joueur parti en cours de partie", async () => {
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await host.rec.next("view");
    const id = guest.room.sessionId;
    await guest.room.leave(true);
    const lobby = await host.rec.next<LobbyMessage>("lobby", (l) => l.players.some((p) => p.id === id && p.connected));
    expect(lobby.players.find((p) => p.id === id)!.isBot).toBe(false);
    // Le bot remplaçant joue : la manche se clôt sans attendre le chrono de 2 s.
    const v = host.rec.last<ViewMessage>("view")!;
    host.room.send("action", { kind: "situer", signal: v.view.radar[0]! });
    await host.rec.next<ViewMessage>("view", (m) => m.view.round === 2, 1_500);
  });

  it("garde la place pendant une coupure et renvoie la vue au retour", async () => {
    GameRoom.timing.reconnectSeconds = 5;
    const host = await hostRoom();
    const guest = await joinRoom(host.lobby.code, "Léa");
    host.room.send("start", {});
    await guest.rec.next("view");
    const token = guest.room.reconnectionToken;
    const id = guest.room.sessionId;
    // Coupure brutale (sans « consented »).
    (guest.room as unknown as { connection: { close(code?: number): void } }).connection.close(4999);
    await host.rec.next<LobbyMessage>("lobby", (l) => l.players.some((p) => p.id === id && !p.connected));
    const back = await colyseus.sdk.reconnect(token);
    const rec = recorder(back);
    const v = await rec.next<ViewMessage>("view");
    expect(back.sessionId).toBe(id);
    expect(v.view.me).toBe(id);
  });
});
