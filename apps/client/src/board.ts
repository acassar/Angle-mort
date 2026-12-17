/**
 * Plateau ordinateur : répartition des adversaires autour de la table.
 * Je suis assis en bas ; les autres se répartissent dans le sens des aiguilles d'une montre :
 * d'abord le côté gauche (de bas en haut), puis le haut (de gauche à droite), puis le côté droit (de haut en bas).
 */
export interface Seating<T> {
  left: T[];
  top: T[];
  right: T[];
}

/** Nombre de sièges sur chaque côté pour n adversaires (1 à 7). */
export function seatCounts(n: number): { left: number; top: number; right: number } {
  if (n <= 3) return { left: 0, top: Math.max(0, n), right: 0 };
  const side = n >= 7 ? 2 : 1;
  return { left: side, top: n - 2 * side, right: side };
}

export function seatAround<T>(others: readonly T[]): Seating<T> {
  const { left, top } = seatCounts(others.length);
  return {
    // Affichés de haut en bas : le premier assis à ma gauche est le plus bas.
    left: others.slice(0, left).reverse(),
    top: others.slice(left, left + top),
    right: others.slice(left + top),
  };
}
