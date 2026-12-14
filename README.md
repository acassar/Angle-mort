# Angle Mort

Jeu de déduction en temps réel pour 2 à 8 joueurs. Chacun voit le code secret des autres, jamais le sien, et doit le décoder avant eux.

Stack : PWA en TypeScript (Vite + React), serveur temps réel Colyseus (Node.js).

- Règles : [docs/regles.md](docs/regles.md)
- Rapport d'équilibrage : [docs/equilibrage.md](docs/equilibrage.md)

## Structure

| Dossier | Contenu |
| --- | --- |
| `packages/engine` | Moteur de règles en TypeScript pur, déduction (carnet) et bots. Partagé par le serveur et le client. |
| `packages/protocol` | Types des messages échangés entre client et serveur. |
| `apps/client` | PWA Vite + React, en français, anglais et allemand. Vue mobile et vue ordinateur. |
| `apps/server` | Serveur temps réel Colyseus : salons par code, bots, manches chronométrées, reconnexion. |

## Commandes

```sh
pnpm install
pnpm test        # tests de tous les paquets
pnpm typecheck   # vérification TypeScript
pnpm simulate    # rapport d'équilibrage (200 parties par configuration)
pnpm dev        # serveur (http://localhost:2567) + client (http://localhost:5173)
pnpm e2e        # parcours complet dans Chrome (hôte mobile, invité ordinateur, bot), captures dans apps/client/e2e/shots
```
