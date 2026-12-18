import { useCallback, useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type { Ack, ClientToServerEvents, ServerToClientEvents, UserInput } from "@realtime-kanban/shared";
import { useBoard } from "../store/board";

type BoardSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ClientToServerEvents> = Parameters<ClientToServerEvents[E]>[0];
type Result<E extends keyof ClientToServerEvents> = Parameters<Parameters<ClientToServerEvents[E]>[1]>[0];

/**
 * Abre a conexão em tempo real com um quadro.
 * - Ao conectar (e a cada reconexão) entra na sala e recebe a foto do quadro.
 * - Os eventos do servidor vão direto para o store.
 * - `call` envia uma ação e espera a resposta (ack) do servidor.
 */
export function useBoardConnection(boardId: string, user: UserInput) {
  const socketRef = useRef<BoardSocket | null>(null);

  const join = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket) return;
    const st = useBoard.getState();
    try {
      const res = await socket.timeout(5000).emitWithAck("board:join", { boardId, user });
      if (res.ok) {
        st.load(res.data, socket.id ?? null);
        st.setStatus("online");
      } else {
        st.setStatus("error", res.error);
      }
    } catch {
      st.setStatus("offline");
    }
  }, [boardId, user]);

  useEffect(() => {
    const st = useBoard.getState();
    st.reset();
    const socket: BoardSocket = io();
    socketRef.current = socket;

    socket.on("connect", () => void join());
    socket.on("disconnect", () => st.setStatus("offline"));
    socket.on("column:upserted", st.upsertColumn);
    socket.on("column:deleted", ({ id }) => st.removeColumn(id));
    socket.on("card:upserted", st.upsertCard);
    socket.on("card:deleted", ({ id }) => st.removeCard(id));
    socket.on("presence:list", st.setPresence);

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [join]);

  const call = useCallback(async <E extends keyof ClientToServerEvents>(event: E, payload: Payload<E>): Promise<Result<E>> => {
    const socket = socketRef.current;
    if (!socket?.connected) return { ok: false, error: "Sem conexão com o servidor" } as Result<E>;
    try {
      // O tipo genérico do Socket.IO não acompanha um evento variável; o contrato está em Payload/Result.
      const withTimeout = socket.timeout(5000);
      const emit = withTimeout.emitWithAck.bind(withTimeout) as unknown as (e: E, p: Payload<E>) => Promise<Result<E>>;
      return await emit(event, payload);
    } catch {
      return { ok: false, error: "O servidor não respondeu" } as Ack<never> as Result<E>;
    }
  }, []);

  return { call, resync: join };
}
