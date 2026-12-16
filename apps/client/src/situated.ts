import type { Answer } from "@angle-mort/engine";

/**
 * Signaux situés par mes réponses Situer, rangés par intervalle :
 * l'entrée `below` tient les signaux tombés entre la balise below-1 et la balise below, en ordre croissant.
 */
export function situatedByGap(answers: readonly Answer[], beacons: number): number[][] {
  const gaps: number[][] = Array.from({ length: beacons + 1 }, () => []);
  for (const a of answers) {
    if (a.kind !== "situer") continue;
    const gap = gaps[a.below];
    if (gap && !gap.includes(a.signal)) gap.push(a.signal);
  }
  for (const gap of gaps) gap.sort((x, y) => x - y);
  return gaps;
}
