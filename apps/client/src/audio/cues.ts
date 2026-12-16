import type { PlayerView } from "@angle-mort/engine";
import type { PublicEvent } from "@angle-mort/protocol";

/** Tous les sons du jeu. Chacun est synthétisé à la volée (voir sound.ts), aucun fichier audio. */
export type Cue =
  | "select"
  | "strike"
  | "send"
  | "otherActed"
  | "answer"
  | "start"
  | "round"
  | "reveal"
  | "tick"
  | "tickLast"
  | "final"
  | "decoded"
  | "miss"
  | "out"
  | "otherDecoded"
  | "otherMiss"
  | "win"
  | "end";

/** Ce qu'il faut de la vue reçue pour en déduire les sons. */
export interface CueFrame {
  readonly view: Pick<PlayerView, "me" | "status" | "round" | "players" | "winners">;
  readonly revealing: boolean;
  /** Temps de préparation avant la manche 1 : aucun son de manche tant qu'il dure. */
  readonly preparing?: boolean;
}

/**
 * Sons déclenchés par le passage d'une vue à la suivante. Fonction pure : la même paire de vues
 * donne toujours les mêmes sons, ce qui la rend testable et évite les doublons au rendu.
 */
export function viewCues(prev: CueFrame | null, next: CueFrame): Cue[] {
  const cues: Cue[] = [];
  const v = next.view;
  const p = prev?.view;
  if (v.status === "ended") {
    if (p && p.status !== "ended") cues.push(v.winners.includes(v.me) ? "win" : "end");
    return cues;
  }
  // Préparation : silence ; sa fin donne le signal de départ.
  if (next.preparing) return cues;
  if (prev?.preparing) return v.status === "playing" ? ["start"] : cues;
  // Première vue : début de partie si personne n'a encore joué la 1re manche, sinon reprise silencieuse.
  if (!p) return v.status === "playing" && v.round === 1 && !next.revealing && !v.players.some((x) => x.hasActed) ? ["start"] : [];
  if (v.status === "playing" && p.status !== "playing") cues.push("start");
  else if (v.status === "final" && p.status !== "final") cues.push("final");
  else if (v.status === "playing" && v.round > p.round) cues.push("round");
  const revealStarts = next.revealing && !prev.revealing;
  if (revealStarts) cues.push("reveal");

  // Même manche : qui vient de jouer ? (Pas au début de la révélation : le dernier coup se confond
  // avec elle et la réponse arrive au même instant, on ne superpose pas trois sons.)
  if (!revealStarts && v.round === p.round && v.status === p.status) {
    const before = new Map(p.players.map((x) => [x.id, x.hasActed]));
    const fresh = v.players.filter((x) => x.hasActed && before.get(x.id) === false);
    if (fresh.some((x) => x.id === v.me)) cues.push("send");
    else if (fresh.length > 0) cues.push("otherActed");
  }
  return cues;
}

/** Son d'une annonce publique : la mienne (réussie, ratée, éliminatoire) ou celle d'un adversaire. */
export function announceCue(event: PublicEvent, me: string | null): Cue {
  if (event.playerId === me) return event.decoded ? "decoded" : event.eliminated ? "out" : "miss";
  return event.decoded ? "otherDecoded" : "otherMiss";
}

/** Compte à rebours audible sur les 5 dernières secondes, une fois par seconde. */
export const COUNTDOWN_FROM = 5;

export function countdownCue(prevSecs: number | null, secs: number, active: boolean): Cue | null {
  // Seulement quand le compte descend : une vue reçue avec plus de retard peut faire remonter l'estimation d'une seconde.
  if (!active || (prevSecs !== null && secs >= prevSecs) || secs < 1 || secs > COUNTDOWN_FROM) return null;
  return secs === 1 ? "tickLast" : "tick";
}

/** Seuil (en secondes) sous lequel la musique se tend : pulsation sourde et sonar plus rapide. */
export const TENSION_FROM = 10;
