import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  clean: true,
  // O pacote compartilhado é TypeScript puro: entra no bundle.
  noExternal: ["@realtime-kanban/shared"],
});
