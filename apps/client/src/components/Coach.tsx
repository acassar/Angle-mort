import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useI18n, type MessageKey } from "../i18n";

const STEPS: { target: string[]; key: MessageKey }[] = [
  { target: [".opponents", ".seats-top"], key: "tuto.opponents" },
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

const GAP = 14;
const MARGIN = 12;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));

/**
 * Place la bulle autour de la zone éclairée sans jamais sortir de l'écran :
 * dessous, sinon au-dessus, sinon à droite, sinon à gauche (zones hautes sur ordinateur),
 * et en dernier recours en bas de l'écran.
 */
export function placeCard(
  rect: { top: number; bottom: number; left: number; right: number } | null,
  card: { width: number; height: number },
  vw: number,
  vh: number,
): { top: number; left: number } {
  const { width: w, height: h } = card;
  const fallback = { top: vh - h - MARGIN * 2, left: (vw - w) / 2 };
  if (!rect) return { top: clamp(fallback.top, MARGIN, vh - h - MARGIN), left: clamp(fallback.left, MARGIN, vw - w - MARGIN) };
  const centerX = clamp((rect.left + rect.right) / 2 - w / 2, MARGIN, vw - w - MARGIN);
  const centerY = clamp((rect.top + rect.bottom) / 2 - h / 2, MARGIN, vh - h - MARGIN);
  const spaceBelow = vh - rect.bottom - GAP - MARGIN;
  const spaceAbove = rect.top - GAP - MARGIN;
  const spaceRight = vw - rect.right - GAP - MARGIN;
  const spaceLeft = rect.left - GAP - MARGIN;
  // On préfère le côté où il y a le plus de place, en haut / bas d'abord (lecture naturelle sur mobile).
  if (spaceBelow >= h && spaceBelow >= spaceAbove) return { top: rect.bottom + GAP, left: centerX };
  if (spaceAbove >= h) return { top: rect.top - GAP - h, left: centerX };
  if (spaceBelow >= h) return { top: rect.bottom + GAP, left: centerX };
  if (spaceRight >= w && spaceRight >= spaceLeft) return { top: centerY, left: rect.right + GAP };
  if (spaceLeft >= w) return { top: centerY, left: rect.left - GAP - w };
  if (spaceRight >= w) return { top: centerY, left: rect.right + GAP };
  return { top: clamp(fallback.top, MARGIN, vh - h - MARGIN), left: clamp(fallback.left, MARGIN, vw - w - MARGIN) };
}

/** Visite guidée de la première partie : un projecteur sur chaque zone et une bulle d'explication. */
export function Coach({ step, onStep, onDone }: { step: number; onStep: (step: number) => void; onDone: () => void }) {
  const { t } = useI18n();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);
  const current = STEPS[Math.min(step, STEPS.length - 1)]!;

  useLayoutEffect(() => {
    const update = () => {
      setRect(findTarget(current.target)?.getBoundingClientRect() ?? null);
      const card = cardRef.current;
      if (card) {
        const { offsetWidth: width, offsetHeight: height } = card;
        setCardSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
      }
    };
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
  // Tant que la bulle n'est pas mesurée, on la garde invisible pour éviter un saut.
  const cardStyle: CSSProperties = cardSize
    ? placeCard(rect, cardSize, window.innerWidth, window.innerHeight)
    : { top: 0, left: 0, visibility: "hidden" };

  return (
    <div className="coach" role="dialog" aria-modal="false" aria-labelledby="coach-text">
      {rect && (
        <div
          className="coach-spot"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
          aria-hidden="true"
        />
      )}
      <div className="coach-card" ref={cardRef} style={cardStyle}>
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
