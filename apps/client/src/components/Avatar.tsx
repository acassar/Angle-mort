import { AVATAR_COUNT } from "@angle-mort/protocol";

/** Galerie d'avatars : des emblèmes de veilleurs radio, dessinés au trait sur une grille de 24. */
const GLYPHS: readonly string[] = [
  // Antenne
  "M12 21V10M8 21h8M12 10l-4-6M12 10l4-6M6.5 8.5a7 7 0 0 1 0-5M17.5 8.5a7 7 0 0 0 0-5",
  // Parabole
  "M5 15a8 8 0 0 0 9-9zM9.5 10.5 15 5M15 5l2-2M7 18l-2 3h8l-2-3",
  // Lune
  "M16 4a8.5 8.5 0 1 0 4 11A7 7 0 0 1 16 4z",
  // Comète
  "M15 9a4 4 0 1 1 0 .01M12 12 4 20M11 9 5 15M15 13l-6 6",
  // Planète
  "M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10M3 14c2 3 16-1 18-6",
  // Phare
  "M10 21l1-12h2l1 12zM9 9h6M12 9V6M12 6l-7-3M12 6l7-3M8 21h8",
  // Œil
  "M2 12c4-7 16-7 20 0c-4 7-16 7-20 0zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  // Boussole
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M15.5 8.5l-2 5-5 2 2-5z",
  // Onde
  "M2 12h3l2-5 3 10 3-12 3 10 2-3h4",
  // Étoile
  "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z",
  // Fusée
  "M12 3c3 2 4 6 3 11H9C8 9 9 5 12 3zM9 14l-3 3 3 1M15 14l3 3-3 1M11 18h2v3h-2zM12 8v.01",
  // Hibou
  "M5 5l3 3h8l3-3v9a7 7 0 0 1-14 0zM9.5 11a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3M14.5 11a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3M11 16l1 1 1-1",
];

if (GLYPHS.length !== AVATAR_COUNT) throw new Error("La galerie d'avatars ne correspond pas à AVATAR_COUNT");

export function Avatar({ avatar, color, size = 32, label }: { avatar: number; color: string; size?: number; label?: string }) {
  const d = GLYPHS[avatar] ?? GLYPHS[0]!;
  return (
    <span className="avatar" style={{ background: color, ["--av" as string]: `${size}px` }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}

export const AVATARS = GLYPHS.map((_, i) => i);
