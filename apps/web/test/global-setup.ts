// Sobe o servidor de verdade (banco em memória) para os testes do front.
import { buildApp, type App } from "../../server/src/app";

let server: App;

export async function setup() {
  server = buildApp({ dbPath: ":memory:" });
  await server.app.listen({ port: 3999, host: "127.0.0.1" });
}

export async function teardown() {
  await server.close();
}
