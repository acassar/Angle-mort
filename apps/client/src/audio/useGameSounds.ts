import { useEffect, useRef } from "react";
import type { GameMessage } from "../net";
import { TENSION_FROM, countdownCue, viewCues, type CueFrame } from "./cues";
import { sound } from "./sound";

/** Temps restant de la manche d'après la vue reçue, sur l'horloge locale (comme le chrono affiché). */
function remainingSecs(msg: GameMessage): number | null {
  if (msg.pausedMs !== null && msg.pausedMs !== undefined) return null;
  if (msg.remainingMs === null) return null;
  return Math.ceil(Math.max(0, msg.remainingMs - (Date.now() - msg.receivedAt)) / 1000);
}

/**
 * Sons de la partie : transitions de la vue (nouvelle manche, révélation, fin...), compte à rebours
 * des dernières secondes pour qui doit encore jouer, et musique qui se tend en fin de manche.
 */
export function useGameSounds(msg: GameMessage): void {
  const prev = useRef<CueFrame | null>(null);
  useEffect(() => {
    const next: CueFrame = { view: msg.view, revealing: msg.revealing, preparing: msg.preparing != null };
    for (const cue of viewCues(prev.current, next)) sound.play(cue);
    prev.current = next;
  }, [msg]);

  const msgRef = useRef(msg);
  msgRef.current = msg;
  const status = msg.view.status;
  useEffect(() => {
    if (status === "ended") return;
    let last: number | null = null;
    const check = () => {
      const m = msgRef.current;
      const v = m.view;
      const me = v.players.find((p) => p.id === v.me);
      const secs = remainingSecs(m);
      // Pas de compte à rebours ni de tension pendant la préparation : personne ne doit encore jouer.
      const live = !m.revealing && m.preparing == null && secs !== null && (v.status === "playing" || v.status === "final");
      const mustAct = v.status === "final" ? v.canAnnounce : v.canAct && !me?.hasActed;
      const cue = live ? countdownCue(last, secs, mustAct) : null;
      if (cue) sound.play(cue);
      last = live ? secs : null;
      sound.setTension(v.status === "final" || (live && secs <= TENSION_FROM));
    };
    check();
    const id = setInterval(check, 200);
    return () => {
      clearInterval(id);
      sound.setTension(false);
    };
  }, [status]);
}

/** Petits sons de toucher sur les tuiles et le carnet, branchés une fois pour toute la page. */
export function installTapSounds(): void {
  if (typeof document === "undefined") return;
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest("button") : null;
      if (!el || el.disabled) return;
      if (el.matches(".nb-tap")) sound.play("strike");
      else if (el.matches(".radar-tiles .tile, .my-tiles button")) sound.play("select");
    },
    { capture: true },
  );
}
