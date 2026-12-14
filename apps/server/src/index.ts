import { listen } from "@colyseus/tools";
import { createServer } from "./app.config.js";
import { GameRoom } from "./GameRoom.js";

const port = Number(process.env.PORT ?? 2567);
// Durée d'une manche configurable (tests, essais) ; 30 s par défaut.
const roundSeconds = Number(process.env.ROUND_SECONDS);
if (Number.isFinite(roundSeconds) && roundSeconds > 0) {
  GameRoom.timing = { ...GameRoom.timing, roundMs: roundSeconds * 1000, finalMs: roundSeconds * 1000 };
}
await listen(createServer(), port);
