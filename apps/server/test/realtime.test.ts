import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import type {
  Ack,
  BoardSnapshot,
  Card,
  ClientToServerEvents,
  Column,
  PresenceUser,
  ServerToClientEvents,
} from "@realtime-kanban/shared";
import { buildApp, type App } from "../src/app";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: App;
let url: string;
const clients: Client[] = [];

beforeEach(async () => {
  server = buildApp({ dbPath: ":memory:" });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.app.server.address();
  if (!addr || typeof addr === "string") throw new Error("sem porta");
  url = `http://127.0.0.1:${addr.port}`;
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await server.close();
});

async function createBoard(name = "Quadro de teste") {
  const res = await fetch(`${url}/api/boards`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string };
}

/** Abre uma conexão e entra no quadro, como uma aba do navegador faria. */
async function join(boardId: string, name: string): Promise<{ c: Client; snap: BoardSnapshot }> {
  const c: Client = connect(url, { transports: ["websocket"], forceNew: true });
  clients.push(c);
  const res = (await c.emitWithAck("board:join", { boardId, user: { name, color: "#3366ff" } })) as Ack<BoardSnapshot>;
  if (!res.ok) throw new Error(res.error);
  return { c, snap: res.data };
}

function next<E extends keyof ServerToClientEvents>(c: Client, event: E) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`sem evento ${event}`)), 2000);
    c.once(event, ((data: never) => {
      clearTimeout(t);
      resolve(data);
    }) as never);
  });
}

function ok<T>(res: Ack<T>): T {
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

describe("tempo real entre duas conexões", () => {
  it("um quadro novo vem com três colunas", async () => {
    const board = await createBoard();
    const { snap } = await join(board.id, "Ana");
    expect(snap.columns.map((c) => c.title)).toEqual(["A fazer", "Fazendo", "Feito"]);
  });

  it("B vê na hora o cartão que A criou, editou e moveu", async () => {
    const board = await createBoard();
    const a = await join(board.id, "Ana");
    const b = await join(board.id, "Bruno");
    const [todo, doing] = a.snap.columns as [Column, Column, Column];

    // Criar
    const created = next(b.c, "card:upserted");
    const card = ok(await a.c.emitWithAck("card:create", { columnId: todo.id, title: "Estudar WebSockets" }));
    expect((await created).id).toBe(card.id);

    // Editar
    const edited = next(b.c, "card:upserted");
    ok(await a.c.emitWithAck("card:update", { id: card.id, version: card.version, description: "Socket.IO + rooms" }));
    expect((await edited).description).toBe("Socket.IO + rooms");

    // Mover
    const moved = next(b.c, "card:upserted");
    ok(await a.c.emitWithAck("card:move", { id: card.id, toColumnId: doing.id, toIndex: 0 }));
    expect((await moved).columnId).toBe(doing.id);

    // Uma aba que abre agora recebe o estado já salvo
    const c = await join(board.id, "Caio");
    const saved = c.snap.cards.find((x) => x.id === card.id) as Card;
    expect(saved.columnId).toBe(doing.id);
    expect(saved.description).toBe("Socket.IO + rooms");
  });

  it("mantém a ordem certa ao mover entre cartões", async () => {
    const board = await createBoard();
    const a = await join(board.id, "Ana");
    const col = a.snap.columns[0] as Column;
    const titles = ["1", "2", "3"];
    const cards: Card[] = [];
    for (const title of titles) cards.push(ok(await a.c.emitWithAck("card:create", { columnId: col.id, title })));

    // Move o "3" para o meio
    ok(await a.c.emitWithAck("card:move", { id: cards[2]!.id, toColumnId: col.id, toIndex: 1 }));
    const snap = (await (await fetch(`${url}/api/boards/${board.id}`)).json()) as BoardSnapshot;
    const order = snap.cards.filter((c) => c.columnId === col.id).sort((x, y) => x.position - y.position);
    expect(order.map((c) => c.title)).toEqual(["1", "3", "2"]);
  });

  it("recusa edição feita sobre uma versão antiga (conflito)", async () => {
    const board = await createBoard();
    const a = await join(board.id, "Ana");
    const b = await join(board.id, "Bruno");
    const col = a.snap.columns[0] as Column;
    const card = ok(await a.c.emitWithAck("card:create", { columnId: col.id, title: "Original" }));

    // Os dois abriram o cartão na versão 1. A salva primeiro.
    ok(await a.c.emitWithAck("card:update", { id: card.id, version: 1, title: "Versão da Ana" }));
    const res = await b.c.emitWithAck("card:update", { id: card.id, version: 1, title: "Versão do Bruno" });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.conflict?.title).toBe("Versão da Ana");
    expect(res.conflict?.version).toBe(2);
  });

  it("mostra quem está online e quem está editando", async () => {
    const board = await createBoard();
    const a = await join(board.id, "Ana");
    const card = ok(await a.c.emitWithAck("card:create", { columnId: a.snap.columns[0]!.id, title: "X" }));

    const seen = new Promise<PresenceUser[]>((resolve) => {
      a.c.on("presence:list", (users) => {
        if (users.some((u) => u.name === "Bruno" && u.editingCardId === card.id)) resolve(users);
      });
    });
    const b = await join(board.id, "Bruno");
    ok(await b.c.emitWithAck("card:focus", { id: card.id }));
    const users = await seen;
    expect(users.map((u) => u.name).sort()).toEqual(["Ana", "Bruno"]);
  });

  it("valida a entrada e não deixa mexer em outro quadro", async () => {
    const b1 = await createBoard("Um");
    const b2 = await createBoard("Dois");
    const a = await join(b1.id, "Ana");
    const other = await join(b2.id, "Bia");

    const empty = await a.c.emitWithAck("card:create", { columnId: a.snap.columns[0]!.id, title: "   " });
    expect(empty.ok).toBe(false);

    // Ana tenta criar cartão numa coluna do outro quadro
    const cross = await a.c.emitWithAck("card:create", { columnId: other.snap.columns[0]!.id, title: "intrusa" });
    expect(cross.ok).toBe(false);
  });

  it("apagar coluna avisa os outros", async () => {
    const board = await createBoard();
    const a = await join(board.id, "Ana");
    const b = await join(board.id, "Bruno");
    const col = a.snap.columns[2] as Column;
    const gone = next(b.c, "column:deleted");
    ok(await a.c.emitWithAck("column:delete", { id: col.id }));
    expect((await gone).id).toBe(col.id);
  });
});
