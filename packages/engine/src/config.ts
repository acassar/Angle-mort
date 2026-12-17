import type { GameConfig } from "./types.js";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

/**
 * Nombre de signaux par fréquence selon la taille de la table.
 * Chaque manche, chaque joueur peut prendre un signal du radar : la pioche doit tenir au moins 7 à 8 manches pleines.
 */
export function signalsPerFrequency(players: number): number {
  if (players <= 3) return 12;
  if (players <= 5) return 16;
  if (players <= 6) return 20;
  return 24;
}

export function defaultConfig(players: number): GameConfig {
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) {
    throw new RangeError(`Nombre de joueurs invalide : ${players} (de ${MIN_PLAYERS} à ${MAX_PLAYERS})`);
  }
  return {
    signalsPerFrequency: signalsPerFrequency(players),
    radarStart: players + 1,
    radarMax: players + 1,
    layout: "reguliere",
    echoPerGame: 2,
    jamRounds: 2,
    maxMisses: 2,
    maxRounds: 20,
    podiumSize: players >= 5 ? 3 : 1,
  };
}
