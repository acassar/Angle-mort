import { useEffect, useState } from "react";
import { FREQUENCIES, type Frequency, type PlayerId, type PlayerView, type RoundResolution } from "@angle-mort/engine";
import type { LobbyPlayer } from "@angle-mort/protocol";
import { useI18n } from "../i18n";
import { Tile } from "./Tiles";
import { Avatar } from "./Avatar";
import { FREQ_COLOR } from "./Icons";

type Names = ReadonlyMap<PlayerId, LobbyPlayer>;

/**
 * Radar commun : x + 1 signaux. Chacun réserve celui qu'il veut, à la vue de tous (avatars sous le signal) ;
 * en dessous, le vote pour la couleur des signaux qui le compléteront. Pendant la révélation, une roulette
 * départage les joueurs qui voulaient le même signal.
 */
export function RadarBox({
  view,
  names,
  selected,
  onPick,
  canVote,
  onVote,
  resolution,
}: {
  view: PlayerView;
  names: Names;
  selected: number | null;
  onPick: ((n: number) => void) | undefined;
  canVote: boolean;
  onVote: (f: Frequency | null) => void;
  resolution: RoundResolution | null;
}) {
  const { t } = useI18n();
  const fresh = new Set(view.lastRound?.added ?? []);
  const claimers = (n: number) => view.players.filter((p) => p.claim === n).map((p) => p.id);
  const myVote = view.players.find((p) => p.id === view.me)?.vote ?? null;
  const roulette = useRoulette(resolution);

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
      {resolution ? (
        <ResolutionLine resolution={resolution} names={names} me={view.me} done={[...roulette.values()].every((r) => r.done)} />
      ) : (
        view.status === "playing" && (
          <div className="vote-row" role="group" aria-label={t("game.voteTitle")}>
            <span className="muted small vote-label">{t("game.voteTitle")}</span>
            {FREQUENCIES.map((f) => {
              const voters = view.players.filter((p) => p.vote === f);
              const open = view.votable.includes(f);
              return (
                <button
                  key={f}
                  type="button"
                  className={`vote-btn${myVote === f ? " is-on" : ""}`}
                  style={{ "--freq": FREQ_COLOR[f] } as React.CSSProperties}
                  disabled={!canVote || !open}
                  aria-pressed={myVote === f}
                  aria-label={`${t(`freq.${f}`)} · ${voters.length}`}
                  onClick={() => onVote(myVote === f ? null : f)}
                >
                  <span className="vote-dot" />
                  <span className="vote-count">{open ? voters.length : "–"}</span>
                </button>
              );
            })}
          </div>
        )
      )}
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
      else if (c.got !== null) lines.push(mine ? t("game.rouletteLostMe", { n: c.got }) : t("game.rouletteLost", { name: name(c.id), n: c.got }));
    }
  } else if (resolution.claims.some((c) => c.rivals.length > 1)) lines.push(t("game.roulette"));
  return (
    <div className="resolution" role="status">
      {lines.map((l) => (
        <span key={l} className="small">
          {l}
        </span>
      ))}
      <span className="small muted">
        {resolution.color ? (
          <>
            {t("game.voteResult")} <span className="vote-dot inline" style={{ "--freq": FREQ_COLOR[resolution.color] } as React.CSSProperties} /> {t(`freq.${resolution.color}`)}
          </>
        ) : (
          t("game.voteNone")
        )}
      </span>
    </div>
  );
}
