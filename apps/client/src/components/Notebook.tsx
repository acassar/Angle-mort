import type { PlayerView } from "@angle-mort/engine";
import { visibleNumbers } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { answerText, ordKey } from "../format";
import { FREQ_COLOR, FreqGlyph, PhaseIcon } from "./Icons";

/** « 3 · 5 · 9 » pour peu de candidats, sinon « 12 – 31 ». */
export function rangeLabel(list: readonly number[]): string {
  if (list.length === 0) return "–";
  if (list.length <= 3) return list.join(" · ");
  return `${list[0]} – ${list[list.length - 1]}`;
}

export function NotebookPanel({ view, nb, help, onHelp }: { view: PlayerView; nb: number[][]; help: boolean; onHelp: (v: boolean) => void }) {
  const { t } = useI18n();
  const total = view.signals.length - 1;
  const seen = help ? visibleNumbers(view) : new Set<number>();
  const candidates = new Set(nb.flat());
  return (
    <div className="notebook">
      <label className="card switch-row">
        <span>
          <strong>{t("nb.help")}</strong>
          <span className="muted small block">{t("nb.helpHint")}</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={help} onChange={(e) => onHelp(e.target.checked)} />
      </label>
      <div className="row-between">
        <h3 className="h3">{t("nb.signals", { n: total })}</h3>
        {help && <span className="muted small">{t("nb.counts", { seen: seen.size, left: candidates.size })}</span>}
      </div>
      <div className="nb-grid">
        {view.signals.slice(1).map((s) => {
          const state = seen.has(s.n) ? "seen" : help && candidates.has(s.n) ? "cand" : "";
          return (
            <div key={s.n} className={`nb-cell ${state}`} title={`${t(`freq.${s.freq}`)} · ${t(`phase.${s.phase}`)}`}>
              <span className="nb-band" style={{ background: FREQ_COLOR[s.freq] }} />
              <span className="nb-n">{s.n}</span>
              <PhaseIcon phase={s.phase} size={8} />
            </div>
          );
        })}
      </div>
      <h3 className="h3">{t("nb.beacons")}</h3>
      <ul className="beacon-lines">
        {view.myBeacons.map((b) => (
          <li key={b.position} className="beacon-line">
            <span className="bar" style={{ background: FREQ_COLOR[b.freq] }} />
            <span className="grow">
              <FreqGlyph freq={b.freq} /> {t("nb.position", { freq: t(`freq.${b.freq}`), pos: t(ordKey(b.position)) })}
            </span>
            <strong className="accent">{help ? rangeLabel(nb[b.position] ?? []) : "?"}</strong>
          </li>
        ))}
      </ul>
      {view.myAnswers.length > 0 && (
        <>
          <h3 className="h3">{t("nb.history")}</h3>
          <ol className="history" reversed>
            {[...view.myAnswers].reverse().map((a, i) => (
              <li key={i}>{answerText(t, a)}</li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
