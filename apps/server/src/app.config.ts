import { defineRoom, defineServer } from "@colyseus/core";
import { GameRoom } from "./GameRoom.js";

export function createServer() {
  return defineServer({
    rooms: {
      partie: defineRoom(GameRoom),
    },
    express: (app) => {
      app.get("/health", (_req: unknown, res: { json(body: unknown): void }) => {
        res.json({ ok: true });
      });
    },
  });
}
