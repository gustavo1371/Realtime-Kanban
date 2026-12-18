import type { Server, Socket } from "socket.io";
import type { ZodType } from "zod";
import {
  cardCreateSchema,
  cardDeleteSchema,
  cardFocusSchema,
  cardMoveSchema,
  cardUpdateSchema,
  columnCreateSchema,
  columnDeleteSchema,
  columnRenameSchema,
  joinSchema,
  type Ack,
  type ClientToServerEvents,
  type PresenceUser,
  type ServerToClientEvents,
} from "@realtime-kanban/shared";
import { ConflictError, NotFoundError, type Repo } from "./repo";

interface SocketData {
  boardId: string | null;
  name: string;
  color: string;
  editingCardId: string | null;
}

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const room = (boardId: string) => `board:${boardId}`;

/**
 * Liga os eventos do Socket.IO. Cada quadro é uma "sala": quem entra
 * recebe uma foto do quadro e, depois, só os eventos de mudança.
 * O servidor é a fonte da verdade: valida, grava e só então avisa a sala.
 */
export function registerRealtime(io: IoServer, repo: Repo) {
  async function broadcastPresence(boardId: string) {
    const sockets = await io.in(room(boardId)).fetchSockets();
    const users: PresenceUser[] = sockets.map((s) => ({
      socketId: s.id,
      name: s.data.name,
      color: s.data.color,
      editingCardId: s.data.editingCardId,
    }));
    io.to(room(boardId)).emit("presence:list", users);
  }

  io.on("connection", (socket: IoSocket) => {
    socket.data.boardId = null;
    socket.data.editingCardId = null;

    /**
     * Envolve um evento: valida a entrada com zod, exige que o socket já
     * esteja em um quadro, trata erros e sempre responde pelo `ack`.
     */
    function on<P, T>(
      event: keyof ClientToServerEvents,
      schema: ZodType<P>,
      handler: (boardId: string, payload: P) => T,
    ) {
      socket.on(event, ((raw: unknown, ack?: (res: Ack<T>) => void) => {
        const reply = typeof ack === "function" ? ack : () => {};
        const boardId = socket.data.boardId;
        if (!boardId) return reply({ ok: false, error: "Entre em um quadro primeiro" });
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          return reply({ ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" });
        }
        try {
          reply({ ok: true, data: handler(boardId, parsed.data) });
        } catch (err) {
          if (err instanceof ConflictError) return reply({ ok: false, error: err.message, conflict: err.current });
          if (err instanceof NotFoundError) return reply({ ok: false, error: err.message });
          console.error(`[${event}]`, err);
          reply({ ok: false, error: "Erro inesperado no servidor" });
        }
      }) as never);
    }

    socket.on("board:join", async (raw, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const parsed = joinSchema.safeParse(raw);
      if (!parsed.success) return reply({ ok: false, error: "Dados inválidos" });

      const snapshot = repo.getSnapshot(parsed.data.boardId);
      if (!snapshot) return reply({ ok: false, error: "Quadro não encontrado" });

      const previous = socket.data.boardId;
      if (previous && previous !== snapshot.board.id) {
        await socket.leave(room(previous));
        void broadcastPresence(previous);
      }
      socket.data.boardId = snapshot.board.id;
      socket.data.name = parsed.data.user.name;
      socket.data.color = parsed.data.user.color;
      socket.data.editingCardId = null;
      await socket.join(room(snapshot.board.id));
      reply({ ok: true, data: snapshot });
      void broadcastPresence(snapshot.board.id);
    });

    on("column:create", columnCreateSchema, (boardId, p) => {
      const column = repo.createColumn(boardId, p.title);
      io.to(room(boardId)).emit("column:upserted", column);
      return column;
    });

    on("column:rename", columnRenameSchema, (boardId, p) => {
      const column = repo.renameColumn(boardId, p.id, p.title);
      io.to(room(boardId)).emit("column:upserted", column);
      return column;
    });

    on("column:delete", columnDeleteSchema, (boardId, p) => {
      repo.deleteColumn(boardId, p.id);
      io.to(room(boardId)).emit("column:deleted", { id: p.id });
      return { id: p.id };
    });

    on("card:create", cardCreateSchema, (boardId, p) => {
      const card = repo.createCard(boardId, p.columnId, p.title);
      io.to(room(boardId)).emit("card:upserted", card);
      return card;
    });

    on("card:update", cardUpdateSchema, (boardId, p) => {
      const card = repo.updateCard(boardId, p);
      io.to(room(boardId)).emit("card:upserted", card);
      return card;
    });

    on("card:move", cardMoveSchema, (boardId, p) => {
      const changed = repo.moveCard(boardId, p);
      for (const card of changed) io.to(room(boardId)).emit("card:upserted", card);
      return changed[changed.length - 1]!;
    });

    on("card:delete", cardDeleteSchema, (boardId, p) => {
      repo.deleteCard(boardId, p.id);
      io.to(room(boardId)).emit("card:deleted", { id: p.id });
      return { id: p.id };
    });

    on("card:focus", cardFocusSchema, (boardId, p) => {
      socket.data.editingCardId = p.id;
      void broadcastPresence(boardId);
      return null;
    });

    socket.on("disconnect", () => {
      if (socket.data.boardId) void broadcastPresence(socket.data.boardId);
    });
  });
}
