import { listen } from "colyseus";
import { createServer } from "./app.config.js";

const port = Number(process.env.PORT ?? 2567);
await listen(createServer(), port);
