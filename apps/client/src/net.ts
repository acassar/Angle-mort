import { useCallback, useEffect, useRef, useState } from "react";
import { Client, type Room } from "@colyseus/sdk";
import type { Action, AnnounceResult, Answer, Frequency, Guess } from "@angle-mort/engine";
import { announceCue } from "./audio/cues";
import { sound } from "./audio/sound";
import type { BotLevel, GameSettings, JoinOptions, LobbyMessage, PublicEvent, ViewMessage } from "@angle-mort/protocol";

const TOKEN_KEY = "angle-mort:reconnect";
const LOOK_KEY = "angle-mort:look";

/** Avatar et couleur préférés, gardés d'une partie à l'autre. */
export interface Look {
  avatar?: number;
  color?: string;
}

export function savedLook(): Look {
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "{}") as Look;
    return typeof v === "object" && v !== null ? v : {};
  } catch {
    return {};
  }
}

function saveLook(look: Look): void {
  localStorage.setItem(LOOK_KEY, JSON.stringify({ ...savedLook(), ...look }));
}

export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  // En dev, le serveur tourne à côté sur le port 2567 ; en production, même origine.
  if (import.meta.env.DEV) return `${location.protocol}//${location.hostname}:2567`;
  return location.origin;
}

export type NoticeBody =
  | { kind: "error"; code: string }
  | { kind: "event"; event: PublicEvent }
  | { kind: "result"; result: AnnounceResult };
export type Notice = NoticeBody & { id: number };

/** Vue reçue, datée à la réception sur l'horloge locale pour dérouler le chrono sans dépendre de celle du serveur. */
export type GameMessage = ViewMessage & { readonly receivedAt: number };

export interface Connection {
  status: "idle" | "connecting" | "connected" | "reconnecting";
  me: string | null;
  lobby: LobbyMessage | null;
  game: GameMessage | null;
  lastAnswer: Answer | null;
  notices: Notice[];
  create: (name: string) => Promise<void>;
  join: (code: string, name: string) => Promise<void>;
  leave: () => void;
  send: {
    profile: (p: { name?: string } & Look) => void;
    addBot: (level: BotLevel) => void;
    removeBot: (id: string) => void;
    settings: (s: Partial<GameSettings>) => void;
    start: () => void;
    backToLobby: () => void;
    action: (a: Action) => void;
    /** Couleur votée pour remplir le radar (null retire le vote). */
    vote: (freq: Frequency | null) => void;
    announce: (guess: Guess) => void;
    /** Visite guidée ouverte ou fermée : le serveur suspend le chrono pendant la visite. */
    tour: (active: boolean) => void;
    /** Prêt avant la fin du temps de préparation. */
    ready: () => void;
  };
  dismissAnswer: () => void;
  dismissNotice: (id: number) => void;
}

export function useConnection(): Connection {
  const client = useRef<Client | null>(null);
  const room = useRef<Room | null>(null);
  const noticeId = useRef(0);
  const resuming = useRef(false);
  /** Choix d'avatar ou de couleur envoyé, enregistré seulement une fois accepté par le serveur. */
  const pendingLook = useRef<Look | null>(null);
  const [status, setStatus] = useState<Connection["status"]>("idle");
  const [me, setMe] = useState<string | null>(null);
  const [lobby, setLobby] = useState<LobbyMessage | null>(null);
  const [game, setGame] = useState<GameMessage | null>(null);
  const [lastAnswer, setLastAnswer] = useState<Answer | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);

  const dismissNotice = useCallback((id: number) => setNotices((list) => list.filter((n) => n.id !== id)), []);

  const getClient = () => (client.current ??= new Client(serverUrl()));

  const push = useCallback((n: NoticeBody) => {
    const id = ++noticeId.current;
    setNotices((list) => [...list.slice(-3), { ...n, id }]);
  }, []);

  const attach = useCallback(
    (r: Room) => {
      room.current = r;
      setMe(r.sessionId);
      setStatus("connected");
      sessionStorage.setItem(TOKEN_KEY, r.reconnectionToken);
      r.onMessage("lobby", (m: LobbyMessage) => {
        setLobby(m);
        const asked = pendingLook.current;
        const mine = m.players.find((p) => p.id === r.sessionId);
        if (asked && mine) {
          pendingLook.current = null;
          saveLook({
            ...(asked.avatar === mine.avatar && { avatar: mine.avatar }),
            ...(asked.color === mine.color && { color: mine.color }),
          });
        }
        if (m.status === "lobby") {
          setGame(null);
          setLastAnswer(null);
        }
      });
      r.onMessage("view", (m: ViewMessage) => setGame({ ...m, receivedAt: Date.now() }));
      r.onMessage("answer", (a: Answer) => {
        setLastAnswer(a);
        navigator.vibrate?.(30);
        sound.play("answer");
      });
      r.onMessage("announceResult", (result: AnnounceResult) => {
        if (!result.decoded) push({ kind: "result", result });
      });
      r.onMessage("event", (event: PublicEvent) => {
        if (event.decoded) navigator.vibrate?.([40, 60, 40]);
        sound.play(announceCue(event, r.sessionId));
        push({ kind: "event", event });
      });
      r.onMessage("error", (e: { code: string }) => push({ kind: "error", code: e.code }));
      r.onLeave(() => {
        if (room.current === r) {
          room.current = null;
          setStatus("idle");
          setLobby(null);
          setGame(null);
        }
      });
      // Mises à jour du jeton après une reconnexion automatique.
      r.onReconnect?.(() => {
        sessionStorage.setItem(TOKEN_KEY, r.reconnectionToken);
        setStatus("connected");
      });
      r.onDrop?.(() => setStatus("reconnecting"));
    },
    [push],
  );

  // Reprise après un rechargement de page.
  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN_KEY);
    // Garde contre le double appel des effets (StrictMode) : une seule tentative de reprise.
    if (!token || room.current || resuming.current) return;
    resuming.current = true;
    setStatus("connecting");
    getClient()
      .reconnect(token)
      .then(attach)
      .catch(() => {
        sessionStorage.removeItem(TOKEN_KEY);
        setStatus("idle");
      })
      .finally(() => {
        resuming.current = false;
      });
  }, [attach]);

  const fail = (e: unknown) => {
    setStatus("idle");
    const msg = e instanceof Error ? e.message : String(e);
    const code = /full/.test(msg)
      ? "room_full"
      : /in_progress|locked/.test(msg)
        ? "game_in_progress"
        : /not found|invalid|no rooms/i.test(msg)
          ? "not_found"
          : "connection";
    push({ kind: "error", code });
  };

  const create = useCallback(
    async (name: string) => {
      setStatus("connecting");
      try {
        attach(await getClient().create("partie", { name, ...savedLook() } satisfies JoinOptions));
      } catch (e) {
        fail(e);
      }
    },
    [attach],
  );

  const join = useCallback(
    async (code: string, name: string) => {
      setStatus("connecting");
      try {
        attach(await getClient().joinById(code, { name, ...savedLook() } satisfies JoinOptions));
      } catch (e) {
        fail(e);
      }
    },
    [attach],
  );

  const leave = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    const r = room.current;
    room.current = null;
    void r?.leave(true);
    setStatus("idle");
    setLobby(null);
    setGame(null);
    setLastAnswer(null);
  }, []);

  const msg = (type: string, payload: unknown = {}) => room.current?.send(type, payload);

  return {
    status,
    me,
    lobby,
    game,
    lastAnswer,
    notices,
    create,
    join,
    leave,
    send: {
      profile: (p) => {
        pendingLook.current = { ...(p.avatar !== undefined && { avatar: p.avatar }), ...(p.color !== undefined && { color: p.color }) };
        msg("profile", p);
      },
      addBot: (level) => msg("addBot", { level }),
      removeBot: (id) => msg("removeBot", { id }),
      settings: (s) => msg("settings", s),
      start: () => msg("start"),
      backToLobby: () => msg("backToLobby"),
      action: (a) => msg("action", a),
      vote: (freq) => msg("vote", { freq }),
      announce: (guess) => msg("announce", { guess }),
      tour: (active) => msg("tour", { active }),
      ready: () => msg("ready"),
    },
    dismissAnswer: () => setLastAnswer(null),
    dismissNotice,
  };
}
