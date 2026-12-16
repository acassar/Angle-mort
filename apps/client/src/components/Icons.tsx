import type { Frequency, Phase } from "@angle-mort/engine";

export const FREQ_COLOR: Record<Frequency, string> = {
  rouge: "#F87171",
  ambre: "#FBBF24",
  vert: "#4ADE80",
  bleu: "#60A5FA",
};

/** Chaque fréquence a aussi une forme, pour rester lisible sans distinguer les couleurs. */
export function FreqGlyph({ freq, size = 10 }: { freq: Frequency; size?: number }) {
  const c = FREQ_COLOR[freq];
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" className="glyph">
      {freq === "rouge" && <polygon points="5,1 9,9 1,9" fill={c} />}
      {freq === "ambre" && <rect x="1.5" y="1.5" width="7" height="7" fill={c} />}
      {freq === "vert" && <circle cx="5" cy="5" r="4" fill={c} />}
      {freq === "bleu" && <polygon points="5,0.5 9.5,5 5,9.5 0.5,5" fill={c} />}
    </svg>
  );
}

export function PhaseIcon({ phase, size = 14, label }: { phase: Phase; size?: number; label?: string }) {
  const c = "currentColor";
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="7" cy="7" r="5.5" fill={phase === 2 ? c : "none"} stroke={c} strokeWidth="1.5" />
      {phase === 1 && <path d="M7 1.5 A5.5 5.5 0 0 1 7 12.5 Z" fill={c} />}
    </svg>
  );
}

export function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export const ICONS = {
  back: "M15 18l-6-6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  book: "M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM8 9h8M8 13h6",
  share: "M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13",
  situer: "M12 3v18M5 8l-3 4 3 4M19 8l3 4-3 4",
  comparer: "M3 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M11 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0",
  echo: "M3 12a9 9 0 0 1 18 0M7 12a5 5 0 0 1 10 0M12 12h.01",
  warn: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  exit: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  sound: "M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14",
  soundOff: "M11 5L6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6",
};

export function RadarLogo({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 180 180" aria-hidden="true" className="radar-logo">
      <circle cx="90" cy="90" r="86" fill="none" stroke="#26304A" strokeWidth="2" />
      <circle cx="90" cy="90" r="58" fill="none" stroke="#26304A" strokeWidth="2" />
      <circle cx="90" cy="90" r="30" fill="none" stroke="#26304A" strokeWidth="2" />
      <g className="sweep">
        <path d="M90 90 L90 4 A86 86 0 0 1 164 47 Z" fill="#5EEAD4" opacity="0.18" />
        <line x1="90" y1="90" x2="164" y2="47" stroke="#5EEAD4" strokeWidth="2" />
      </g>
      <circle cx="128" cy="40" r="5" fill="#F87171" />
      <circle cx="52" cy="118" r="5" fill="#60A5FA" />
      <circle cx="120" cy="128" r="5" fill="#4ADE80" />
      <circle cx="58" cy="54" r="5" fill="none" stroke="#9AA4BC" strokeWidth="2" strokeDasharray="2 2" />
    </svg>
  );
}
