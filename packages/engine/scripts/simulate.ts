/**
 * Simulateur d'équilibrage : fait jouer des bots de 2 à 8 joueurs et mesure la durée des parties.
 * Usage : pnpm simulate [parties par configuration] [fichier de sortie markdown]
 */
import { writeFileSync } from "node:fs";
import { Bot, announce, createGame, defaultConfig, endRound, playerView, submitAction, voteColor, type GameConfig } from "../src/index.js";

interface Result {
  firstDecode: number | null;
  rounds: number;
  wentFinal: boolean;
  misses: number;
}

function play(players: number, seed: number, config: GameConfig): Result {
  const ids = Array.from({ length: players }, (_, i) => `b${i}`);
  const s = createGame(ids, seed, config);
  const bots = new Map(ids.map((id, i) => [id, new Bot("normal", seed * 31 + i)]));
  let firstDecode: number | null = null;
  // Le statut change dans announce() : on le relit via une fonction pour éviter un rétrécissement de type erroné.
  const isOver = () => s.status === "ended";
  let wentFinal = false;
  while (s.status !== "ended") {
    if (s.status === "final") wentFinal = true;
    for (const id of ids) {
      if (isOver()) break;
      const d = bots.get(id)!.decide(playerView(s, id));
      if (d.guess) {
        const wasFinal = s.status === "final";
        const r = announce(s, id, d.guess);
        if (r.decoded && firstDecode === null && !wasFinal) firstDecode = s.round;
      } else if (d.action) {
        submitAction(s, id, d.action);
        if (d.vote) voteColor(s, id, d.vote);
      }
    }
    if (s.status === "playing") endRound(s);
  }
  return { firstDecode, rounds: s.round, wentFinal, misses: s.players.reduce((n, p) => n + p.misses, 0) };
}

const pct = (xs: number[], q: number) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? NaN;
};

function row(label: string, players: number, games: number, cfg: (n: number) => GameConfig): string {
  const results = Array.from({ length: games }, (_, i) => play(players, 1000 + i, cfg(players)));
  const decodes = results.map((r) => r.firstDecode).filter((x): x is number => x !== null);
  const finals = results.filter((r) => r.wentFinal).length;
  const rounds = results.map((r) => r.rounds);
  return `| ${label} | ${players} | ${cfg(players).signalsPerFrequency * 4} | ${pct(decodes, 0.5)} | ${pct(decodes, 0.1)} – ${pct(decodes, 0.9)} | ${pct(rounds, 0.5)} | ${Math.round((100 * finals) / games)} % |`;
}

const games = Number(process.argv[2] ?? 200);
const out = process.argv[3];
const header = "| Table | Joueurs | Signaux | 1er décodage (médiane) | 1er décodage (10e – 90e centile) | Manches jouées (médiane) | Parties allant aux annonces finales |\n| --- | --- | --- | --- | --- | --- | --- |";
const lines: string[] = [];
for (let n = 2; n <= 8; n++) lines.push(row("régulière", n, games, defaultConfig));
for (let n = 2; n <= 8; n++) lines.push(row("aléatoire", n, games, (p) => ({ ...defaultConfig(p), layout: "aleatoire" })));

const report = `# Rapport d'équilibrage

Généré par \`pnpm simulate ${games}\` : ${games} parties par ligne, bots « normal » qui déduisent parfaitement et annoncent dès qu'un seul code reste possible.
Chaque manche, les bots réservent un signal du radar (un signal déjà réservé compte comme moins intéressant), les conflits se règlent à la roulette, et chacun vote pour la couleur de sa balise la plus incertaine.
« régulière » : motif fixe de couleurs (vague de 8) et de lunes (cycle de 3) ; « aléatoire » : tirés au hasard à chaque partie.
Des humains mettront plus de manches ; ce qui compte ici, c'est que la durée reste stable quelle que soit la taille de la table.

${header}
${lines.join("\n")}
`;
console.log(report);
if (out) writeFileSync(out, report);
