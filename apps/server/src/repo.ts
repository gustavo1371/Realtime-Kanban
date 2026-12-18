import { and, asc, eq, ne } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  evenPositions,
  gapTooSmall,
  positionAt,
  POSITION_STEP,
  type Board,
  type BoardSnapshot,
  type Card,
  type Column,
} from "@realtime-kanban/shared";
import type { Db } from "./db/client";
import { boards, cards, columns } from "./db/schema";

export class NotFoundError extends Error {}
export class ConflictError extends Error {
  constructor(public readonly current: Card) {
    super("Outra pessoa editou este cartão antes de você");
  }
}

const DEFAULT_COLUMNS = ["A fazer", "Fazendo", "Feito"];

/** Acesso ao banco. Toda regra de ordem e versão fica aqui. */
export class Repo {
  constructor(private readonly db: Db) {}

  // ---------- Quadros ----------

  createBoard(name: string): Board {
    const board: Board = { id: `brd_${nanoid(10)}`, name, createdAt: Date.now() };
    this.db.transaction((tx) => {
      tx.insert(boards).values(board).run();
      DEFAULT_COLUMNS.forEach((title, i) => {
        tx.insert(columns)
          .values({ id: `col_${nanoid(10)}`, boardId: board.id, title, position: (i + 1) * POSITION_STEP })
          .run();
      });
    });
    return board;
  }

  getSnapshot(boardId: string): BoardSnapshot | null {
    const board = this.db.select().from(boards).where(eq(boards.id, boardId)).get();
    if (!board) return null;
    return {
      board,
      columns: this.db.select().from(columns).where(eq(columns.boardId, boardId)).orderBy(asc(columns.position)).all(),
      cards: this.db.select().from(cards).where(eq(cards.boardId, boardId)).orderBy(asc(cards.position)).all(),
    };
  }

  // ---------- Colunas ----------

  createColumn(boardId: string, title: string): Column {
    const existing = this.columnPositions(boardId);
    const column: Column = {
      id: `col_${nanoid(10)}`,
      boardId,
      title,
      position: positionAt(existing, existing.length),
    };
    this.db.insert(columns).values(column).run();
    return column;
  }

  renameColumn(boardId: string, id: string, title: string): Column {
    const row = this.db
      .update(columns)
      .set({ title })
      .where(and(eq(columns.id, id), eq(columns.boardId, boardId)))
      .returning()
      .get();
    if (!row) throw new NotFoundError("Coluna não encontrada");
    return row;
  }

  deleteColumn(boardId: string, id: string): void {
    const res = this.db.delete(columns).where(and(eq(columns.id, id), eq(columns.boardId, boardId))).run();
    if (res.changes === 0) throw new NotFoundError("Coluna não encontrada");
  }

  // ---------- Cartões ----------

  createCard(boardId: string, columnId: string, title: string): Card {
    this.requireColumn(boardId, columnId);
    const existing = this.cardPositions(columnId);
    const card: Card = {
      id: `card_${nanoid(10)}`,
      boardId,
      columnId,
      title,
      description: "",
      position: positionAt(existing, existing.length),
      version: 1,
      updatedAt: Date.now(),
    };
    this.db.insert(cards).values(card).run();
    return card;
  }

  /**
   * Edita título/descrição. Usa "controle otimista de concorrência":
   * o cliente manda a versão que ele viu; se outra pessoa salvou antes,
   * a versão no banco já mudou e a edição é recusada com o estado atual.
   */
  updateCard(
    boardId: string,
    input: { id: string; version: number; title?: string; description?: string },
  ): Card {
    const changes: Partial<Card> = { updatedAt: Date.now(), version: input.version + 1 };
    if (input.title !== undefined) changes.title = input.title;
    if (input.description !== undefined) changes.description = input.description;

    const row = this.db
      .update(cards)
      .set(changes)
      .where(and(eq(cards.id, input.id), eq(cards.boardId, boardId), eq(cards.version, input.version)))
      .returning()
      .get();
    if (row) return row;

    const current = this.getCard(boardId, input.id);
    if (!current) throw new NotFoundError("Cartão não encontrado");
    throw new ConflictError(current);
  }

  /**
   * Move um cartão para `toIndex` da coluna de destino.
   * Devolve todos os cartões que mudaram (normalmente só um; vários se a
   * coluna precisou ser renumerada).
   */
  moveCard(boardId: string, input: { id: string; toColumnId: string; toIndex: number }): Card[] {
    return this.db.transaction((tx) => {
      const card = tx.select().from(cards).where(and(eq(cards.id, input.id), eq(cards.boardId, boardId))).get();
      if (!card) throw new NotFoundError("Cartão não encontrado");
      this.requireColumn(boardId, input.toColumnId);

      let siblings = tx
        .select()
        .from(cards)
        .where(and(eq(cards.columnId, input.toColumnId), ne(cards.id, input.id)))
        .orderBy(asc(cards.position))
        .all();
      const changed: Card[] = [];

      if (gapTooSmall(siblings.map((c) => c.position), input.toIndex)) {
        const fresh = evenPositions(siblings.length);
        siblings = siblings.map((c, i) => ({ ...c, position: fresh[i] as number }));
        for (const c of siblings) {
          tx.update(cards).set({ position: c.position }).where(eq(cards.id, c.id)).run();
          changed.push(c);
        }
      }

      const position = positionAt(siblings.map((c) => c.position), input.toIndex);
      const moved = tx
        .update(cards)
        .set({ columnId: input.toColumnId, position, updatedAt: Date.now() })
        .where(eq(cards.id, input.id))
        .returning()
        .get() as Card;
      changed.push(moved);
      return changed;
    });
  }

  deleteCard(boardId: string, id: string): void {
    const res = this.db.delete(cards).where(and(eq(cards.id, id), eq(cards.boardId, boardId))).run();
    if (res.changes === 0) throw new NotFoundError("Cartão não encontrado");
  }

  getCard(boardId: string, id: string): Card | undefined {
    return this.db.select().from(cards).where(and(eq(cards.id, id), eq(cards.boardId, boardId))).get();
  }

  // ---------- Auxiliares ----------

  private requireColumn(boardId: string, columnId: string) {
    const col = this.db
      .select({ id: columns.id })
      .from(columns)
      .where(and(eq(columns.id, columnId), eq(columns.boardId, boardId)))
      .get();
    if (!col) throw new NotFoundError("Coluna não encontrada");
  }

  private columnPositions(boardId: string): number[] {
    return this.db
      .select({ p: columns.position })
      .from(columns)
      .where(eq(columns.boardId, boardId))
      .orderBy(asc(columns.position))
      .all()
      .map((r) => r.p);
  }

  private cardPositions(columnId: string): number[] {
    return this.db
      .select({ p: cards.position })
      .from(cards)
      .where(eq(cards.columnId, columnId))
      .orderBy(asc(cards.position))
      .all()
      .map((r) => r.p);
  }
}
