/** Réglages du son, propres à l'appareil (pas à la table). */
export interface SoundPrefs {
  /** Coupe tout, musique et effets. */
  readonly muted: boolean;
  /** Volume de la musique d'ambiance, de 0 à 1. */
  readonly music: number;
  /** Volume des effets sonores, de 0 à 1. */
  readonly sfx: number;
}

export const SOUND_KEY = "angle-mort:sound";
export const DEFAULT_PREFS: SoundPrefs = { muted: false, music: 0.5, sfx: 0.8 };

const clamp01 = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/** Relit les réglages enregistrés en écartant toute valeur abîmée. */
export function parsePrefs(raw: string | null): SoundPrefs {
  try {
    const v = JSON.parse(raw ?? "{}") as Partial<Record<keyof SoundPrefs, unknown>> | null;
    if (typeof v !== "object" || v === null) return DEFAULT_PREFS;
    return {
      muted: typeof v.muted === "boolean" ? v.muted : DEFAULT_PREFS.muted,
      music: clamp01(v.music, DEFAULT_PREFS.music),
      sfx: clamp01(v.sfx, DEFAULT_PREFS.sfx),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Le curseur est linéaire, l'oreille ne l'est pas : une courbe au carré rend la moitié du curseur « à moitié fort ». */
export function sliderGain(v: number): number {
  return v * v;
}
