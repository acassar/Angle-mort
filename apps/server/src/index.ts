import { listen } from "@colyseus/tools";
import { createServer } from "./app.config.js";

const port = Number(process.env.PORT ?? 2567);
await listen(createServer(), port);
