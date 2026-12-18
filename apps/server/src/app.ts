import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { Server } from "socket.io";
import { createBoardSchema } from "@realtime-kanban/shared";
import { createDb } from "./db/client";
import { registerRealtime, type IoServer } from "./realtime";
import { Repo } from "./repo";

export interface AppOptions {
  dbPath: string;
  /** Pasta do front já compilado (apps/web/dist). Se existir, é servida. */
  webDist?: string;
  logger?: boolean;
}

export interface App {
  app: FastifyInstance;
  io: IoServer;
  repo: Repo;
  close: () => Promise<void>;
}

export function buildApp(opts: AppOptions): App {
  const { db, sqlite } = createDb(opts.dbPath);
  const repo = new Repo(db);
  const app = Fastify({ logger: opts.logger ?? false });

  app.get("/api/health", async () => ({ ok: true }));

  app.post("/api/boards", async (req, reply) => {
    const parsed = createBoardSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" });
    }
    return reply.code(201).send(repo.createBoard(parsed.data.name));
  });

  app.get<{ Params: { id: string } }>("/api/boards/:id", async (req, reply) => {
    const snapshot = repo.getSnapshot(req.params.id);
    if (!snapshot) return reply.code(404).send({ error: "Quadro não encontrado" });
    return snapshot;
  });

  if (opts.webDist && existsSync(opts.webDist)) {
    app.register(fastifyStatic, { root: opts.webDist });
    // Rotas do front (ex.: /b/brd_123) devolvem o index.html.
    app.setNotFoundHandler((req, reply) => {
      if (req.method === "GET" && !req.url.startsWith("/api")) return reply.sendFile("index.html");
      return reply.code(404).send({ error: "Não encontrado" });
    });
  }

  const io: IoServer = new Server(app.server, {
    // Em dev o Vite faz proxy, então a origem é a mesma.
    cors: { origin: process.env.CORS_ORIGIN ?? false },
  });
  registerRealtime(io, repo);

  return {
    app,
    io,
    repo,
    close: async () => {
      io.disconnectSockets(true);
      await app.close();
      sqlite.close();
    },
  };
}
