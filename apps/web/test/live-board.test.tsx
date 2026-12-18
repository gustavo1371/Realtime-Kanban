/**
 * Teste de ponta a ponta do front: a tela React (como se fosse a aba da Ana)
 * conversa com o servidor de verdade, e uma segunda conexão Socket.IO
 * faz o papel do Bruno em outra aba. Cada ação de um aparece no outro.
 */
import { afterAll, expect, it } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { io as connect, type Socket } from "socket.io-client";
import type {
  Ack,
  BoardSnapshot,
  Card,
  ClientToServerEvents,
  PresenceUser,
  ServerToClientEvents,
} from "@realtime-kanban/shared";
import { App } from "../src/App";

const URL = "http://127.0.0.1:3999";
type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let bruno: Client | undefined;

afterAll(() => {
  bruno?.disconnect();
});

function ok<T>(res: Ack<T>): T {
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

it("duas pessoas no mesmo quadro veem as mudanças uma da outra na hora", async () => {
  const user = userEvent.setup();

  // Quadro criado pela API
  const res = await fetch(`${URL}/api/boards`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Sprint de teste" }),
  });
  const board = (await res.json()) as { id: string };

  // Aba da Ana: a tela React de verdade
  localStorage.setItem("rk:user", JSON.stringify({ name: "Ana", color: "#4f46e5" }));
  window.history.pushState(null, "", `/b/${board.id}`);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Sprint de teste" })).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId("status").textContent).toContain("Ao vivo"));

  // Aba do Bruno: outra conexão
  bruno = connect(URL, { forceNew: true, transports: ["websocket"] });
  const snap = ok(
    (await bruno.emitWithAck("board:join", {
      boardId: board.id,
      user: { name: "Bruno", color: "#db2777" },
    })) as Ack<BoardSnapshot>,
  );
  const [todo, , done] = snap.columns;

  // 1. Ana vê o Bruno entrar
  expect(await screen.findByTitle("Bruno")).toBeTruthy();

  // 2. Bruno cria um cartão; aparece na tela da Ana
  const brunoCard = ok(await bruno.emitWithAck("card:create", { columnId: todo!.id, title: "Cartão do Bruno" }));
  expect(await screen.findByText("Cartão do Bruno")).toBeTruthy();

  // 3. Ana cria um cartão pela tela; Bruno recebe
  const received = new Promise<Card>((resolve) => {
    bruno!.on("card:upserted", (c) => c.title === "Cartão da Ana" && resolve(c));
  });
  const todoColumn = screen.getByRole("region", { name: "Coluna A fazer" });
  await user.click(within(todoColumn).getByText("+ Adicionar cartão"));
  await user.type(within(todoColumn).getByLabelText("Título do cartão"), "Cartão da Ana{Enter}");
  expect((await received).columnId).toBe(todo!.id);

  // 4. Ana abre o cartão do Bruno; Bruno vê que ela está editando
  const anaEditing = new Promise<PresenceUser>((resolve) => {
    bruno!.on("presence:list", (list) => {
      const ana = list.find((u) => u.name === "Ana" && u.editingCardId === brunoCard.id);
      if (ana) resolve(ana);
    });
  });
  await user.click(screen.getByText("Cartão do Bruno"));
  const dialog = await screen.findByRole("dialog");
  await anaEditing;

  // 5. Enquanto ela edita, Bruno salva primeiro: a tela dela avisa do conflito
  ok(await bruno.emitWithAck("card:update", { id: brunoCard.id, version: 1, title: "Título novo do Bruno" }));
  expect(await within(dialog).findByText(/Outra pessoa salvou/)).toBeTruthy();
  await user.click(within(dialog).getByText("Ver a versão nova"));
  expect((within(dialog).getByLabelText("Título") as HTMLInputElement).value).toBe("Título novo do Bruno");

  // 6. Ana escreve uma descrição e salva sobre a versão nova; Bruno recebe
  const saved = new Promise<Card>((resolve) => {
    bruno!.on("card:upserted", (c) => c.id === brunoCard.id && c.description === "feito pela Ana" && resolve(c));
  });
  await user.type(within(dialog).getByLabelText("Descrição"), "feito pela Ana");
  await user.click(within(dialog).getByText("Salvar"));
  expect((await saved).version).toBe(3);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  // 7. Bruno move o cartão para "Feito"; aparece lá na tela da Ana
  ok(await bruno.emitWithAck("card:move", { id: brunoCard.id, toColumnId: done!.id, toIndex: 0 }));
  const doneColumn = screen.getByRole("region", { name: "Coluna Feito" });
  expect(await within(doneColumn).findByText("Título novo do Bruno")).toBeTruthy();

  // 8. Bruno renomeia uma coluna; muda na tela da Ana
  ok(await bruno.emitWithAck("column:rename", { id: done!.id, title: "Concluído" }));
  expect(await screen.findByRole("region", { name: "Coluna Concluído" })).toBeTruthy();

  // 9. Bruno sai; o avatar dele some
  await act(async () => {
    bruno!.disconnect();
  });
  await waitFor(() => expect(screen.queryByTitle("Bruno")).toBeNull());
});
