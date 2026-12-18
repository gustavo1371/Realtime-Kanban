import type { Board } from "@realtime-kanban/shared";

export async function createBoard(name: string): Promise<Board> {
  const res = await fetch("/api/boards", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Não foi possível criar o quadro");
  return body as Board;
}
