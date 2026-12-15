import type { BeaconHint } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { PhaseIcon } from "./Icons";

/** « 17 » s'il ne reste qu'un numéro, sinon « 12–31 » ; « – » si plus rien ne colle. */
export function hintRange(list: readonly number[]): string {
  if (list.length === 0) return "–";
  if (list.length === 1) return String(list[0]);
  return `${list[0]}–${list[list.length - 1]}`;
}

/** Indices sous une balise : intervalle, phases encore possibles, parité si elle est connue. */
export function CodeHint({ hint, size = "m" }: { hint: BeaconHint; size?: "s" | "m" }) {
  const { t } = useI18n();
  const parity = hint.parity === null ? null : t(`hint.${hint.parity}`);
  const label = [
    t("hint.range", { range: hintRange(hint.candidates) }),
    hint.phases.map((p) => t(`phase.${p}`)).join(", "),
    parity,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <span className={`code-hint code-hint-${size}`} aria-label={label} title={label}>
      <span className="code-hint-range">{hintRange(hint.candidates)}</span>
      <span className="code-hint-row">
        {hint.phases.length < 3 && hint.phases.map((p) => <PhaseIcon key={p} phase={p} size={size === "s" ? 7 : 10} />)}
        {parity !== null && <span className="code-hint-parity">{t(`hint.${hint.parity!}Short`)}</span>}
      </span>
    </span>
  );
}
