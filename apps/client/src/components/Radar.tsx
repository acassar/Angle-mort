import { useEffect, useRef, useState } from "react";
import { type Claim, type PlayerId, type PlayerView, type RoundResolution } from "@angle-mort/engine";
import type { LobbyPlayer } from "@angle-mort/protocol";
import { useI18n } from "../i18n";
import { Tile } from "./Tiles";
import { Avatar } from "./Avatar";

type Names = ReadonlyMap<PlayerId, LobbyPlayer>;

/** Durée minimale d'affichage du signal reçu après une roulette perdue. */
const LOST_NOTICE_MS = 4_000;

/**
 * Radar commun : x + 1 signaux. Chacun réserve celui qu'il veut, à la vue de tous (avatars sous le signal).
 * Pendant la révélation, une roulette départage les joueurs qui voulaient le même signal ; le perdant voit
 * ensuite le signal qu'il reçoit pendant quelques secondes. Les nouveaux signaux brillent à leur arrivée.
 */
export function RadarBox({
  view,
  names,
  selected,
  onPick,
  resolution,
  onRouletteDone,
}: {
  view: PlayerView;
  names: Names;
  selected: number | null;
  onPick: ((n: number) => void) | undefined;
  resolution: RoundResolution | null;
  /** Fin de la roulette de cette résolution : le jeu peut montrer les réponses gardées de côté. */
  onRouletteDone?: (resolution: RoundResolution) => void;
}) {
  const { t } = useI18n();
  const fresh = new Set(view.lastRound?.added ?? []);
  const claimers = (n: number) => view.players.filter((p) => p.claim === n).map((p) => p.id);
  const roulette = useRoulette(resolution);
  const spinning = [...roulette.values()].some((r) => !r.done);
  const lost = useLostNotice(resolution, view.me, spinning);
  useEffect(() => {
    if (resolution && roulette.size > 0 && !spinning) onRouletteDone?.(resolution);
  }, [resolution, roulette.size, spinning, onRouletteDone]);

  return (
    <section className="radar-box" aria-label={t("game.radar")}>
      <div className="row-between">
        <span className="label-radar">
          {t("game.radar")} · {t("lobby.signals", { n: view.signals.length - 1 })}
        </span>
        <span className="muted small">{t("game.pileLeft", { n: view.pileSize })}</span>
      </div>
      <div className="radar-tiles">
        {view.radar.map((n) => {
          const who = claimers(n);
          const spin = roulette.get(n);
          return (
            <div key={n} className={`radar-slot${who.length > 1 ? " is-contested" : ""}`}>
              <Tile signal={view.signals[n]!} size="l" fresh={fresh.has(n)} dataSignal={n} selected={selected === n} onClick={onPick ? () => onPick(n) : undefined} />
              <div className="claimers" aria-label={who.length > 0 ? t("game.claimedBy", { names: who.map((id) => names.get(id)?.name ?? "?").join(", ") }) : undefined}>
                {who.map((id) => {
                  const info = names.get(id);
                  const lit = spin ? spin.lit === id : false;
                  const lost = spin?.done && spin.winner !== id;
                  return (
                    <span key={id} className={`claimer${id === view.me ? " is-me" : ""}${lit ? " is-lit" : ""}${lost ? " is-lost" : ""}`}>
                      <Avatar avatar={info?.avatar ?? 0} color={info?.color ?? "#888"} size={18} />
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {lost && (
        <div className="lost-notice" role="status">
          <Tile signal={view.signals[lost.got!]!} size="m" selected />
          <span>{t("game.lostNotice", { wanted: lost.wanted, name: names.get(lost.winner)?.name ?? "?", n: lost.got! })}</span>
        </div>
      )}
      {resolution && <ResolutionLine resolution={resolution} names={names} me={view.me} done={!spinning} />}
      {view.archives.length > 0 && (
        <div className="archives">
          <span className="muted small">{t("game.archives")}</span>
          {view.archives.slice(-8).map((n) => (
            <span key={n} className="chip">
              {n}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Roulette perdue : le signal reçu à la place reste affiché au moins LOST_NOTICE_MS après la fin de la roulette,
 * même si la manche suivante a déjà commencé.
 */
function useLostNotice(resolution: RoundResolution | null, me: PlayerId, spinning: boolean): (Claim & { winner: PlayerId }) | null {
  const [notice, setNotice] = useState<(Claim & { winner: PlayerId }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!resolution || spinning) return;
    const mine = resolution.claims.find((c) => c.id === me && c.got !== null && c.got !== c.wanted);
    if (!mine) return;
    const winner = resolution.claims.find((c) => c.wanted === mine.wanted && c.got === mine.wanted)?.id ?? mine.rivals.find((id) => id !== me)!;
    setNotice({ ...mine, winner });
    // Minuterie hors du cycle de l'effet : la vue suivante (fin de révélation) ne doit pas l'annuler.
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), LOST_NOTICE_MS);
  }, [resolution, me, spinning]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return notice;
}

interface Spin {
  lit: PlayerId;
  winner: PlayerId;
  done: boolean;
}

/** Roulette : le surlignage passe d'un avatar à l'autre, ralentit, puis s'arrête sur le gagnant. */
function useRoulette(resolution: RoundResolution | null): Map<number, Spin> {
  const [tick, setTick] = useState(0);
  const contested = (resolution?.claims ?? []).filter((c) => c.rivals.length > 1);
  const steps = 14;
  useEffect(() => {
    setTick(0);
    if (!resolution || !resolution.claims.some((c) => c.rivals.length > 1)) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setTick(steps);
      return;
    }
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      i++;
      setTick(i);
      if (i < steps) timer = setTimeout(next, 70 + i * i * 2.2);
    };
    timer = setTimeout(next, 120);
    return () => clearTimeout(timer);
  }, [resolution]);
  const out = new Map<number, Spin>();
  for (const c of contested) {
    if (out.has(c.wanted)) continue;
    const winner = contested.find((x) => x.wanted === c.wanted && x.got === c.wanted)?.id ?? c.rivals[0]!;
    const done = tick >= steps;
    // On s'arrête pile sur le gagnant au dernier pas.
    const offset = c.rivals.indexOf(winner) - (steps % c.rivals.length) + c.rivals.length;
    const lit = done ? winner : c.rivals[(tick + offset) % c.rivals.length]!;
    out.set(c.wanted, { lit, winner, done });
  }
  return out;
}

function ResolutionLine({ resolution, names, me, done }: { resolution: RoundResolution; names: Names; me: PlayerId; done: boolean }) {
  const { t } = useI18n();
  const name = (id: PlayerId) => names.get(id)?.name ?? "?";
  const lines: string[] = [];
  if (done) {
    for (const c of resolution.claims) {
      if (c.rivals.length < 2) continue;
      const mine = c.id === me;
      if (c.got === c.wanted) lines.push(mine ? t("game.rouletteWonMe", { n: c.wanted }) : t("game.rouletteWon", { name: name(c.id), n: c.wanted }));
      // Mon signal reçu a son propre encadré (useLostNotice).
      else if (c.got !== null && !mine) lines.push(t("game.rouletteLost", { name: name(c.id), n: c.got }));
    }
  } else if (resolution.claims.some((c) => c.rivals.length > 1)) lines.push(t("game.roulette"));
  if (lines.length === 0) return null;
  return (
    <div className="resolution" role="status">
      {lines.map((l) => (
        <span key={l} className="small">
          {l}
        </span>
      ))}
    </div>
  );
}
