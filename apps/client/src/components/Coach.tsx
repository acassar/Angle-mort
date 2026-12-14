import { useEffect, useLayoutEffect, useState } from "react";
import { useI18n, type MessageKey } from "../i18n";

const STEPS: { target: string[]; key: MessageKey }[] = [
  { target: [".opponents"], key: "tuto.opponents" },
  { target: [".my-code"], key: "tuto.code" },
  { target: [".radar-box"], key: "tuto.radar" },
  { target: [".action-row"], key: "tuto.actions" },
  { target: [".side-notebook", ".nb-toggle"], key: "tuto.notebook" },
  { target: [".decode-btn"], key: "tuto.decode" },
];

export const TUTO_KEY = "angle-mort:tuto-done";

/** Premier élément visible parmi les sélecteurs (le carnet n'est pas au même endroit sur mobile et ordinateur). */
function findTarget(selectors: string[]): HTMLElement | null {
  for (const s of selectors) {
    const el = document.querySelector<HTMLElement>(s);
    if (el && el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/** Visite guidée de la première partie : un projecteur sur chaque zone et une bulle d'explication. */
export function Coach({ step, onStep, onDone }: { step: number; onStep: (step: number) => void; onDone: () => void }) {
  const { t } = useI18n();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const current = STEPS[Math.min(step, STEPS.length - 1)]!;

  useLayoutEffect(() => {
    const update = () => setRect(findTarget(current.target)?.getBoundingClientRect() ?? null);
    update();
    findTarget(current.target)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const id = setInterval(update, 500);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      clearInterval(id);
    };
  }, [current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const finish = () => {
    localStorage.setItem(TUTO_KEY, "1");
    onDone();
  };
  const last = step === STEPS.length - 1;
  const pad = 6;
  // La bulle se place sous la zone si elle est dans la moitié haute de l'écran, sinon au-dessus.
  const below = !rect || rect.top + rect.height / 2 < window.innerHeight / 2;

  return (
    <div className="coach" role="dialog" aria-modal="false" aria-labelledby="coach-text">
      {rect && (
        <div
          className="coach-spot"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
          aria-hidden="true"
        />
      )}
      <div
        className="coach-card"
        style={rect ? (below ? { top: Math.min(rect.bottom + 14, window.innerHeight - 200) } : { bottom: Math.max(window.innerHeight - rect.top + 14, 16) }) : { bottom: 24 }}
      >
        <div className="kicker">{t("tuto.step", { n: step + 1, total: STEPS.length })}</div>
        <p id="coach-text">{t(current.key)}</p>
        <div className="coach-buttons">
          <button type="button" className="btn-text" onClick={finish}>
            {t("tuto.skip")}
          </button>
          <button type="button" className="btn btn-primary coach-next" onClick={() => (last ? finish() : onStep(step + 1))}>
            {last ? t("tuto.go") : t("tuto.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
