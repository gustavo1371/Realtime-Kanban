import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const dbPath = process.env.DATABASE_PATH ?? resolve(here, "../data/realtime-kanban.db");

const { app, close } = buildApp({
  dbPath,
  webDist: resolve(here, "../../web/dist"),
  logger: true,
});

await app.listen({ port, host });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await close();
    process.exit(0);
  });
}
