/**
 * Parcours de bout en bout dans un vrai navigateur : un hôte sur mobile, un invité sur ordinateur, un bot.
 * Lance le serveur et le client buildé, puis enregistre des captures dans e2e/shots.
 * Usage : pnpm --filter @angle-mort/client e2e   (CHROME_PATH pour choisir le navigateur)
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

const SHOTS = new URL("./shots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

const procs = [];
function run(cmd, args, cwd, env = {}) {
  // Groupe de processus dédié : on arrête aussi les petits-enfants lancés par npx.
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", process.env.DEBUG ? "inherit" : "ignore", process.env.DEBUG ? "inherit" : "ignore"], detached: true });
  procs.push(p);
  return p;
}
async function waitHttp(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`pas de réponse : ${url}`);
}

const root = new URL("../../../", import.meta.url).pathname;
run("npx", ["tsx", "src/index.ts"], `${root}apps/server`, { PORT: "2567", ROUND_SECONDS: "8" });
// Build dédié pointant vers le serveur local, puis prévisualisation.
await new Promise((ok, ko) => run("npx", ["vite", "build"], `${root}apps/client`, { VITE_SERVER_URL: "http://localhost:2567" }).on("exit", (c) => (c === 0 ? ok() : ko(new Error("build")))));
run("npx", ["vite", "preview", "--port", "4173", "--strictPort"], `${root}apps/client`);
let failed = false;
try {
  await waitHttp("http://localhost:2567/health");
  await waitHttp("http://localhost:4173/");
  const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox"] });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR" });
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "de-DE" });
  const host = await mobile.newPage();
  const guest = await desktop.newPage();
  for (const p of [host, guest]) p.on("pageerror", (e) => ((failed = true), console.error("Erreur page :", e.message)));

  await host.goto("http://localhost:4173/");
  await host.getByLabel("Ton pseudo").fill("Adrien");
  await host.screenshot({ path: `${SHOTS}1-accueil.png` });
  await host.getByRole("button", { name: "Créer un salon" }).click();
  const code = (await host.locator(".room-code").textContent()).trim();
  console.log("Salon :", code);

  await guest.goto(`http://localhost:4173/?salon=${code}`);
  await guest.getByLabel("Dein Spitzname").fill("Lea");
  await guest.getByRole("button", { name: "Beitreten" }).click();
  await guest.locator(".room-code").waitFor();
  await host.getByRole("button", { name: "+ Bot normal" }).click();
  await host.getByText("3 / 8").waitFor();
  // L'invité choisit son avatar et sa couleur.
  await guest.getByRole("button", { name: "Avatar ändern" }).click();
  await guest.locator(".avatar-choice").nth(9).click();
  await guest.locator(".color-choice:not(:disabled)").last().click();
  await guest.locator(".avatar-choice.is-on").nth(0).waitFor();
  await guest.screenshot({ path: `${SHOTS}2b-avatar.png` });
  await guest.getByRole("button", { name: "Fertig" }).click();
  await host.screenshot({ path: `${SHOTS}2-salon.png` });
  // Réglages à la demande (Lancer démarre directement) : difficulté normale (sans aide automatique) et 1 erreur avant élimination.
  await host.getByRole("button", { name: "Modifier" }).click();
  const sheet = host.locator(".sheet[open]");
  await sheet.getByRole("radiogroup", { name: "Difficulté" }).getByRole("radio", { name: "Normal" }).click();
  if (await sheet.getByText("Échos par joueur").count()) throw new Error("réglage Écho encore présent");
  await sheet.getByRole("radiogroup", { name: "Erreurs avant élimination" }).getByRole("radio", { name: "3", exact: true }).click();
  await guest.getByText(/^Normal · 8 s · Vorbereitung 30 s · 3 Fehler/).waitFor();
  await host.screenshot({ path: `${SHOTS}2c-reglages.png`, fullPage: true });
  await sheet.getByRole("button", { name: "Valider" }).click();
  await host.getByRole("button", { name: "Lancer la partie" }).click();

  // Visite guidée : l'hôte la parcourt, l'invité la passe.
  await host.locator(".coach").waitFor();
  await host.screenshot({ path: `${SHOTS}3a-visite.png` });
  for (let i = 0; i < 5; i++) await host.getByRole("button", { name: "Suivant" }).click();
  await host.getByRole("button", { name: "C'est parti" }).click();
  await guest.getByRole("button", { name: "Überspringen" }).click();
  await host.locator(".coach").waitFor({ state: "detached" });
  await guest.locator(".coach").waitFor({ state: "detached" });

  // Temps de préparation : on raye sa grille, puis chacun se dit prêt et la manche 1 démarre.
  await host.getByRole("button", { name: "Je suis prêt" }).waitFor();
  if (await host.getByRole("button", { name: /Situer/ }).count()) throw new Error("actions proposées pendant la préparation");
  await host.screenshot({ path: `${SHOTS}3b-preparation.png` });
  await host.getByRole("button", { name: "Je suis prêt" }).click();
  await guest.getByRole("button", { name: "Ich bin bereit" }).click();
  await host.getByRole("button", { name: /Situer/ }).waitFor();
  await host.locator(".radar-tiles .tile").first().waitFor();
  // Indices toujours affichés sous ses balises et sous les codes adverses.
  if ((await host.locator(".my-tiles .code-hint").count()) !== 4) throw new Error("indices de balises absents");
  if ((await host.locator(".opp-tile .code-hint").count()) !== 8) throw new Error("indices adverses absents");
  await host.screenshot({ path: `${SHOTS}3-partie-mobile.png` });
  await guest.locator(".radar-tiles .tile").first().waitFor();
  await guest.screenshot({ path: `${SHOTS}4-partie-ordinateur.png` });

  // L'hôte situe un signal (visible de tous sous le signal), l'invité compare un autre signal avec sa 2e balise.
  await host.locator(".radar-tiles .tile").first().click();
  await host.getByRole("button", { name: /Situer/ }).click();
  await guest.locator(".radar-slot").first().locator(".claimer").first().waitFor();
  await host.screenshot({ path: `${SHOTS}4b-reserve.png` });
  if (await host.getByRole("button", { name: /Écho/ }).count()) throw new Error("action Écho encore présente");
  await guest.locator(".my-tiles .hidden-tile").nth(1).click();
  await guest.locator(".radar-tiles button.tile").nth(1).click();
  await guest.getByRole("button", { name: /Vergleichen/ }).click();
  // Situer : pas de fenêtre, le signal se range dans la file pendant la pause de fin de manche.
  await host.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ timeout: 15000 });
  await host.waitForTimeout(800);
  await host.screenshot({ path: `${SHOTS}5-reponse.png` });
  // Comparer : pas de fenêtre, une coche ou une croix sur la balise comparée.
  await guest.locator(".my-tiles .verdict").waitFor({ timeout: 15000 });
  if (await guest.locator(".sheet[open]").count()) throw new Error("fenêtre de réponse ouverte pour Comparer");
  await guest.screenshot({ path: `${SHOTS}5b-reponse-comparer.png` });
  await host.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ state: "detached", timeout: 12000 });
  // Mobile aussi : le signal situé reste entre les balises après la fin de la manche.
  if ((await host.locator(".my-tiles .situated-gap .tile").count()) !== 1) throw new Error("signal situé disparu sur mobile");

  // Sur ordinateur, le signal situé reste entre les balises après la fin de la manche.
  // L'hôte veut le même signal : roulette à la clôture.
  await guest.locator(".radar-tiles button.tile").first().click();
  await guest.getByRole("button", { name: /Orten/ }).click();
  await host.locator(".radar-tiles .tile").first().click();
  await host.getByRole("button", { name: /Situer/ }).click();
  await host.locator(".radar-slot.is-contested").first().waitFor();
  await host.getByText("Roulette…").waitFor({ timeout: 15000 });
  // Pendant la roulette, aucune réponse ne trahit le gagnant.
  if ((await host.locator(".my-tiles .situated-gap .tile.is-selected").count()) !== 0) throw new Error("réponse affichée avant la fin de la roulette");
  await host.waitForTimeout(400);
  await host.screenshot({ path: `${SHOTS}5r-roulette.png` });
  await host.getByText(/prends? le \d+/).waitFor({ timeout: 6000 });
  // Le perdant voit le signal qu'il reçoit à la place.
  const loser = (await host.locator(".lost-notice").count()) > 0 ? host : guest;
  await loser.locator(".lost-notice").waitFor();
  await loser.screenshot({ path: `${SHOTS}5s-roulette-fin.png` });
  await guest.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ timeout: 15000 });
  await guest.waitForTimeout(800);
  await guest.screenshot({ path: `${SHOTS}5c-situe-ordinateur.png` });
  await guest.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ state: "detached", timeout: 12000 });
  if ((await guest.locator(".my-tiles .situated-gap .tile").count()) !== 1) throw new Error("signal situé disparu sur ordinateur");
  await guest.screenshot({ path: `${SHOTS}5d-situe-garde.png` });

  await host.getByRole("button", { name: "Carnet" }).click();
  // Aide interdite : pas d'interrupteur, on raye les numéros à la main.
  const nbSheet = host.locator(".sheet[open]");
  await nbSheet.getByText("Aide automatique interdite à cette table.").waitFor();
  // Grille par dizaines : 10 colonnes, case 0 vide, la deuxième ligne commence à 10.
  const cols = await nbSheet.locator(".nb-grid").evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length);
  if (cols !== 10) throw new Error(`grille sur ${cols} colonnes`);
  if ((await nbSheet.locator(".nb-grid > *").nth(10).textContent()).trim() !== "10") throw new Error("la ligne 2 ne commence pas à 10");
  await nbSheet.locator(".nb-tap").nth(4).click();
  await nbSheet.locator('.nb-tap[aria-pressed="true"]').waitFor();
  await nbSheet.locator(".nb-tap").nth(9).click();
  await nbSheet.getByText("2 rayés").waitFor();
  await host.screenshot({ path: `${SHOTS}6-carnet.png`, fullPage: true });
  await host.getByRole("button", { name: "Retour à la partie" }).click();

  await host.getByRole("button", { name: "Décoder mon code" }).click();
  await host.screenshot({ path: `${SHOTS}7-decoder.png` });
  await host.getByRole("button", { name: "Annuler" }).click();

  // Fin de partie : l'invité annonce le code que l'hôte voit chez lui.
  const guestCode = await host.locator(".opp-card").filter({ hasText: "Lea" }).locator(".tile-n").allTextContents();
  await guest.getByRole("button", { name: "Meinen Code ansagen" }).click();
  const inputs = guest.locator(".decode-field input");
  for (let i = 0; i < 4; i++) await inputs.nth(i).fill(guestCode[i]);
  await guest.getByRole("button", { name: "Ansage bestätigen" }).click();
  await host.locator(".ranking").waitFor();
  await host.screenshot({ path: `${SHOTS}8-fin-mobile.png` });
  await guest.screenshot({ path: `${SHOTS}9-fin-ordinateur.png` });
  await host.getByRole("button", { name: "Revanche" }).click();
  await host.getByRole("button", { name: "Lancer la partie" }).waitFor();

  // Revanche en difficile, sans préparation : aucun indice, mes réponses restent affichées autour de mes balises.
  await host.getByRole("button", { name: "Modifier" }).click();
  await sheet.getByRole("radiogroup", { name: "Difficulté" }).getByRole("radio", { name: "Difficile" }).click();
  await sheet.getByRole("radiogroup", { name: "Temps de préparation" }).getByRole("radio", { name: "Aucun" }).click();
  await guest.getByText(/^Schwer · 8 s · Vorbereitung keine/).waitFor();
  await sheet.getByRole("button", { name: "Valider" }).click();
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await host.getByRole("button", { name: /Situer/ }).waitFor();
  if ((await host.locator(".code-hint").count()) !== 0) throw new Error("indices affichés en difficile");
  await host.locator(".radar-tiles .tile").first().click();
  await host.getByRole("button", { name: /Situer/ }).click();
  await guest.locator(".my-tiles .hidden-tile").nth(2).click();
  await guest.locator(".radar-tiles button.tile").first().click();
  await guest.getByRole("button", { name: /Vergleichen/ }).click();
  await host.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ timeout: 15000 });
  await guest.locator(".my-tiles .verdict").waitFor({ timeout: 15000 });
  await host.locator(".my-tiles .situated-gap .tile.is-selected").waitFor({ state: "detached", timeout: 12000 });
  if ((await host.locator(".my-tiles .situated-gap .tile").count()) !== 1) throw new Error("signal situé disparu sur mobile en difficile");
  await guest.locator(".my-tiles .beacon-marks .mark-cmp").waitFor({ timeout: 6000 });
  // Une comparaison de l'hôte reste sous la balise.
  await host.locator(".my-tiles .hidden-tile").nth(0).click();
  await host.locator(".radar-tiles button.tile").first().click();
  await host.getByRole("button", { name: /Comparer/ }).click();
  await host.locator(".my-tiles .verdict").waitFor({ timeout: 20000 });
  await host.locator(".my-tiles .beacon-marks .mark-cmp").waitFor({ timeout: 20000 });
  await host.screenshot({ path: `${SHOTS}10-difficile-mobile.png` });
  await guest.screenshot({ path: `${SHOTS}11-difficile-ordinateur.png` });
  console.log("Parcours complet : OK");
  await browser.close();
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  for (const p of procs) {
    try {
      process.kill(-p.pid, "SIGTERM");
    } catch {}
  }
}
process.exit(failed ? 1 : 0);
