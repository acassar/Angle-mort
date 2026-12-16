import type { ReactNode } from "react";
import type { Answer, BeaconHint, Frequency, Signal } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { answerText } from "../format";
import { FREQ_COLOR, FreqGlyph, PhaseIcon } from "./Icons";
import { CodeHint } from "./Hint";

interface TileProps {
  signal: Signal;
  size?: "s" | "m" | "l";
  selected?: boolean;
  fresh?: boolean;
  /** Repère du signal dans la page (animation de placement après Situer). */
  dataSignal?: number;
  onClick?: (() => void) | undefined;
}

export function Tile({ signal, size = "m", selected, fresh, dataSignal, onClick }: TileProps) {
  const { t } = useI18n();
  const label = `${signal.n}, ${t(`freq.${signal.freq}`)}, ${t(`phase.${signal.phase}`)}`;
  const cls = `tile tile-${size}${selected ? " is-selected" : ""}${fresh ? " is-fresh" : ""}`;
  const body = (
    <>
      <span className="tile-band" style={{ background: FREQ_COLOR[signal.freq] }} />
      {size !== "s" && <FreqGlyph freq={signal.freq} />}
      <span className="tile-n">{signal.n}</span>
      <PhaseIcon phase={signal.phase} size={size === "s" ? 9 : 14} />
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={cls} data-signal={dataSignal} onClick={onClick} aria-pressed={selected} aria-label={label}>
        {body}
      </button>
    );
  }
  return (
    <div className={cls} data-signal={dataSignal} role="img" aria-label={label}>
      {body}
    </div>
  );
}

interface HiddenProps {
  freq: Frequency;
  position: number;
  n?: number | null;
  hint?: BeaconHint | undefined;
  /** Affiché sous la balise à la place des indices (mode difficile : mes réponses Écho et Comparer). */
  marks?: ReactNode;
  selected?: boolean;
  onClick?: (() => void) | undefined;
}

export function HiddenTile({ freq, position, n, hint, marks, selected, onClick }: HiddenProps) {
  const { t } = useI18n();
  const label = `${t(`ord.${position + 1}` as "ord.1")} · ${t(`freq.${freq}`)}${n ? ` · ${n}` : ""}`;
  const content = (
    <>
      <span className="tile-band" style={{ background: FREQ_COLOR[freq] }} />
      <FreqGlyph freq={freq} size={12} />
      <span className="tile-n">{n ?? "?"}</span>
    </>
  );
  const cls = `hidden-tile${selected ? " is-selected" : ""}${n ? " is-revealed" : ""}`;
  return (
    <div className="hidden-wrap">
      {onClick ? (
        <button type="button" className={cls} style={{ borderColor: FREQ_COLOR[freq] }} onClick={onClick} aria-pressed={selected} aria-label={label}>
          {content}
        </button>
      ) : (
        <div className={cls} style={{ borderColor: FREQ_COLOR[freq] }} role="img" aria-label={label}>
          {content}
        </div>
      )}
      {hint !== undefined && <CodeHint hint={hint} />}
      {marks}
    </div>
  );
}

/**
 * Mes réponses Écho et Comparer sur une balise, gardées sous elle toute la partie :
 * « P » ou « I » pour la parité, et chaque signal comparé avec « = » (même phase) ou « ≠ ».
 */
export function BeaconMarks({ answers, position, signals }: { answers: readonly Answer[]; position: number; signals: readonly Signal[] }) {
  const { t } = useI18n();
  const seen = new Set<string>();
  const items: ReactNode[] = [];
  for (const a of answers) {
    if (a.kind === "situer" || a.beacon !== position) continue;
    const key = a.kind === "echo" ? "echo" : `c${a.signal}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = answerText(t, a);
    if (a.kind === "echo") {
      items.push(
        <span key={key} className="mark mark-echo" title={label} aria-label={label}>
          {t(a.even ? "hint.evenShort" : "hint.oddShort")}
        </span>,
      );
    } else {
      const sig = signals[a.signal]!;
      items.push(
        <span key={key} className={`mark mark-cmp${a.samePhase ? " is-same" : ""}`} title={label} aria-label={label}>
          <span className="mark-band" style={{ background: FREQ_COLOR[sig.freq] }} />
          <span className="mark-op">{a.samePhase ? "=" : "≠"}</span>
          <span className="mark-n">{sig.n}</span>
          <PhaseIcon phase={sig.phase} size={8} />
        </span>,
      );
    }
  }
  return (
    <span className="beacon-marks">
      {items}
    </span>
  );
}
