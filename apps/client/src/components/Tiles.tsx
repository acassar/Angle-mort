import type { BeaconHint, Frequency, Signal } from "@angle-mort/engine";
import { useI18n } from "../i18n";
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
  selected?: boolean;
  onClick?: (() => void) | undefined;
}

export function HiddenTile({ freq, position, n, hint, selected, onClick }: HiddenProps) {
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
    </div>
  );
}
