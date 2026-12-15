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

export function NotebookPanel({
  view,
  nb,
  help,
  helpAllowed,
  onHelp,
  marks,
  onMark,
}: {
  view: PlayerView;
  nb: number[][];
  help: boolean;
  helpAllowed: boolean;
  onHelp: (v: boolean) => void;
  /** Numéros rayés à la main, utilisés quand l'aide automatique est coupée. */
  marks: ReadonlySet<number>;
  onMark: (n: number) => void;
}) {
  const { t } = useI18n();
  const total = view.signals.length - 1;
  const seen = help ? visibleNumbers(view) : new Set<number>();
  const candidates = new Set(nb.flat());
  return (
    <div className="notebook">
      {helpAllowed ? (
        <label className="card switch-row">
          <span>
            <strong>{t("nb.help")}</strong>
            <span className="muted small block">{t("nb.helpHint")}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={help} onChange={(e) => onHelp(e.target.checked)} />
        </label>
      ) : (
        <p className="card muted small">{t("nb.helpOff")}</p>
      )}
      <div className="row-between">
        <h3 className="h3">{t("nb.signals", { n: total })}</h3>
        <span className="muted small">{help ? t("nb.counts", { seen: seen.size, left: candidates.size }) : t("nb.marked", { n: marks.size })}</span>
      </div>
      {!help && <p className="muted small nb-manual">{t("nb.manual")}</p>}
      <div className="nb-grid">
        {view.signals.slice(1).map((s) => {
          const label = `${s.n} · ${t(`freq.${s.freq}`)} · ${t(`phase.${s.phase}`)}`;
          const inner = (
            <>
              <span className="nb-band" style={{ background: FREQ_COLOR[s.freq] }} />
              <span className="nb-n">{s.n}</span>
              <PhaseIcon phase={s.phase} size={8} />
            </>
          );
          if (help) {
            const state = seen.has(s.n) ? "seen" : candidates.has(s.n) ? "cand" : "";
            return (
              <div key={s.n} className={`nb-cell ${state}`} title={label}>
                {inner}
              </div>
            );
          }
          // Sans aide : chaque case se raye et se dé-raye d'une touche.
          const struck = marks.has(s.n);
          return (
            <button
              key={s.n}
              type="button"
              className={`nb-cell nb-tap${struck ? " seen" : ""}`}
              title={label}
              aria-label={label}
              aria-pressed={struck}
              onClick={() => onMark(s.n)}
            >
              {inner}
            </button>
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
