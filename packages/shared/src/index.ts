import { z } from "zod";

export * from "./position";

export const MAX_TITLE = 120;
export const MAX_DESCRIPTION = 2000;
export const MAX_NAME = 40;

// ---------- Modelos ----------

export interface Board {
  id: string;
  name: string;
  createdAt: number;
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  position: number;
}

export interface Card {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  position: number;
  /** Aumenta a cada edição de conteúdo; usado para detectar conflitos. */
  version: number;
  updatedAt: number;
}

export interface BoardSnapshot {
  board: Board;
  columns: Column[];
  cards: Card[];
}

export interface PresenceUser {
  socketId: string;
  name: string;
  color: string;
  /** Cartão que a pessoa está editando agora (ou null). */
  editingCardId: string | null;
}

// ---------- Validação (usada no servidor e no cliente) ----------

const id = z.string().min(1).max(64);
const title = z.string().trim().min(1, "Escreva um título").max(MAX_TITLE);

export const userSchema = z.object({
  name: z.string().trim().min(1).max(MAX_NAME),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const createBoardSchema = z.object({ name: title });
export const joinSchema = z.object({ boardId: id, user: userSchema });

export const columnCreateSchema = z.object({ title });
export const columnRenameSchema = z.object({ id, title });
export const columnDeleteSchema = z.object({ id });

export const cardCreateSchema = z.object({ columnId: id, title });
export const cardUpdateSchema = z
  .object({
    id,
    version: z.number().int().nonnegative(),
    title: title.optional(),
    description: z.string().max(MAX_DESCRIPTION).optional(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined, {
    message: "Nada para atualizar",
  });
export const cardMoveSchema = z.object({
  id,
  toColumnId: id,
  toIndex: z.number().int().min(0).max(10_000),
});
export const cardDeleteSchema = z.object({ id });
export const cardFocusSchema = z.object({ id: id.nullable() });

export type UserInput = z.infer<typeof userSchema>;

// ---------- Contrato dos eventos do Socket.IO ----------

/** Resposta padrão de toda ação enviada ao servidor. */
export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; conflict?: Card };

type AckFn<T> = (res: Ack<T>) => void;

export interface ClientToServerEvents {
  "board:join": (p: z.input<typeof joinSchema>, ack: AckFn<BoardSnapshot>) => void;
  "column:create": (p: z.input<typeof columnCreateSchema>, ack: AckFn<Column>) => void;
  "column:rename": (p: z.input<typeof columnRenameSchema>, ack: AckFn<Column>) => void;
  "column:delete": (p: z.input<typeof columnDeleteSchema>, ack: AckFn<{ id: string }>) => void;
  "card:create": (p: z.input<typeof cardCreateSchema>, ack: AckFn<Card>) => void;
  "card:update": (p: z.input<typeof cardUpdateSchema>, ack: AckFn<Card>) => void;
  "card:move": (p: z.input<typeof cardMoveSchema>, ack: AckFn<Card>) => void;
  "card:delete": (p: z.input<typeof cardDeleteSchema>, ack: AckFn<{ id: string }>) => void;
  "card:focus": (p: z.input<typeof cardFocusSchema>, ack: AckFn<null>) => void;
}

export interface ServerToClientEvents {
  "column:upserted": (column: Column) => void;
  "column:deleted": (p: { id: string }) => void;
  "card:upserted": (card: Card) => void;
  "card:deleted": (p: { id: string }) => void;
  "presence:list": (users: PresenceUser[]) => void;
}
