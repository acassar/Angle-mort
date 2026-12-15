import { useState, type FormEvent } from "react";
import type { Guess, PlayerView } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { Dialog } from "./Dialog";
import { FREQ_COLOR, FreqGlyph, ICONS, Icon } from "./Icons";

export function DecodeDialog({
  view,
  prefill,
  onSubmit,
  onClose,
}: {
  view: PlayerView;
  prefill: (number | null)[];
  onSubmit: (g: Guess) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const max = view.signals.length - 1;
  const [values, setValues] = useState<string[]>(prefill.map((n) => (n === null ? "" : String(n))));
  const nums = values.map((v) => Number(v));
  const valid = nums.every((n) => Number.isInteger(n) && n >= 1 && n <= max);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSubmit(nums as unknown as Guess);
  };

  return (
    <Dialog title={t("decode.title")} onClose={onClose}>
      <form onSubmit={submit} className="decode-form">
        <p className="muted">{t("decode.hint")}</p>
        <div className="decode-inputs">
          {view.myBeacons.map((b, i) => (
            <label key={b.position} className="decode-field">
              <span className="decode-label">
                <FreqGlyph freq={b.freq} /> {t(`freq.${b.freq}`)}
              </span>
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                min={1}
                max={max}
                value={values[i]}
                style={{ borderColor: FREQ_COLOR[b.freq] }}
                onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value.replace(/\D/g, "").slice(0, 2) : x)))}
                aria-describedby="decode-range"
              />
            </label>
          ))}
        </div>
        <p id="decode-range" className="muted small">
          {t("decode.range", { n: max })}
        </p>
        {view.status === "playing" && (
          <div className="warn-box">
            <Icon d={ICONS.warn} size={18} />
            <span>{view.config.maxMisses <= 1 ? t("decode.warnOut") : t("decode.warn", { n: view.config.maxMisses })}</span>
          </div>
        )}
        <button type="submit" className="btn btn-warn" disabled={!valid}>
          {t("decode.submit")}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t("decode.cancel")}
        </button>
      </form>
    </Dialog>
  );
}
