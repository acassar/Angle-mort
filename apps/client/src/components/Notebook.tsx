import type { BeaconHint, PlayerView } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { answerText, ordKey } from "../format";
import { FREQ_COLOR, FreqGlyph, PhaseIcon } from "./Icons";
import { CodeHint } from "./Hint";

/**
 * Carnet : la grille des signaux, que l'on raye à la main ou que l'aide automatique raye pour soi,
 * puis les indices de chaque balise, toujours tirés de la grille.
 */
export function NotebookPanel({
  view,
  help,
  helpAllowed,
  onHelp,
  auto,
  marks,
  onMark,
  hints,
}: {
  view: PlayerView;
  help: boolean;
  helpAllowed: boolean;
  onHelp: (v: boolean) => void;
  /** Numéros rayés par l'aide automatique (vide sans aide). */
  auto: ReadonlySet<number>;
  /** Numéros rayés à la main. */
  marks: ReadonlySet<number>;
  onMark: (n: number) => void;
  /** Indices sous mes balises ; null en difficile. */
  hints: readonly BeaconHint[] | null;
}) {
  const { t } = useI18n();
  const total = view.signals.length - 1;
  let struckCount = 0;
  for (let n = 1; n <= total; n++) if (auto.has(n) || marks.has(n)) struckCount++;
  return (
    <div className="notebook">
      {hints === null ? (
        <p className="card muted small">{t("nb.hard")}</p>
      ) : helpAllowed ? (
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
        <span className="muted small">{t("nb.marked", { n: struckCount })}</span>
      </div>
      <p className="muted small nb-manual">{t(hints === null ? "nb.manualHard" : "nb.manual")}</p>
      {/* Grille par dizaines : chaque ligne commence à un multiple de 10 (de 5 sur petit écran), la case 0 reste vide. */}
      <div className="nb-grid">
        <span className="nb-cell nb-blank" aria-hidden="true" />
        {view.signals.slice(1).map((s) => {
          const label = `${s.n} · ${t(`freq.${s.freq}`)} · ${t(`phase.${s.phase}`)}`;
          const byAuto = auto.has(s.n);
          const struck = byAuto || marks.has(s.n);
          // Un numéro rayé par l'aide ne se dé-raye pas : il est vu ou exclu par une réponse.
          return (
            <button
              key={s.n}
              type="button"
              className={`nb-cell nb-tap${struck ? " seen" : ""}${byAuto ? " is-auto" : ""}`}
              title={label}
              aria-label={label}
              aria-pressed={struck}
              disabled={byAuto}
              onClick={() => onMark(s.n)}
            >
              <span className="nb-band" style={{ background: FREQ_COLOR[s.freq] }} />
              <span className="nb-n">{s.n}</span>
              <PhaseIcon phase={s.phase} size={8} />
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
            {hints?.[b.position] && <CodeHint hint={hints[b.position]!} />}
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
