import { create } from "zustand";
import type { Board, BoardSnapshot, Card, Column, PresenceUser } from "@realtime-kanban/shared";

export type Status = "connecting" | "online" | "offline" | "error";

interface Toast {
  id: number;
  text: string;
}

interface BoardState {
  board: Board | null;
  columns: Record<string, Column>;
  cards: Record<string, Card>;
  presence: PresenceUser[];
  selfId: string | null;
  status: Status;
  error: string | null;
  toasts: Toast[];

  load: (snapshot: BoardSnapshot, selfId: string | null) => void;
  upsertColumn: (column: Column) => void;
  removeColumn: (id: string) => void;
  upsertCard: (card: Card) => void;
  removeCard: (id: string) => void;
  setPresence: (users: PresenceUser[]) => void;
  setStatus: (status: Status, error?: string) => void;
  toast: (text: string) => void;
  reset: () => void;
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));
let toastSeq = 0;

/**
 * Estado do quadro no navegador. Guardamos colunas e cartões por id
 * (normalizado) para que cada evento do servidor seja só um "substituir".
 */
export const useBoard = create<BoardState>((set, get) => ({
  board: null,
  columns: {},
  cards: {},
  presence: [],
  selfId: null,
  status: "connecting",
  error: null,
  toasts: [],

  load: (s, selfId) => set({ board: s.board, columns: byId(s.columns), cards: byId(s.cards), selfId }),
  upsertColumn: (column) => set((st) => ({ columns: { ...st.columns, [column.id]: column } })),
  removeColumn: (id) =>
    set((st) => {
      const { [id]: _removed, ...columns } = st.columns;
      const cards = Object.fromEntries(Object.entries(st.cards).filter(([, c]) => c.columnId !== id));
      return { columns, cards };
    }),
  upsertCard: (card) => set((st) => ({ cards: { ...st.cards, [card.id]: card } })),
  removeCard: (id) =>
    set((st) => {
      const { [id]: _removed, ...cards } = st.cards;
      return { cards };
    }),
  setPresence: (presence) => set({ presence }),
  setStatus: (status, error) => set({ status, error: error ?? null }),
  toast: (text) => {
    const id = ++toastSeq;
    set((st) => ({ toasts: [...st.toasts, { id, text }] }));
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 4000);
  },
  reset: () => set({ board: null, columns: {}, cards: {}, presence: [], selfId: null, status: "connecting", error: null }),
}));

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

export function sortColumns(columns: Record<string, Column>) {
  return Object.values(columns).sort(byPosition);
}

export function cardsInColumn(cards: Record<string, Card>, columnId: string) {
  return Object.values(cards)
    .filter((c) => c.columnId === columnId)
    .sort(byPosition);
}
