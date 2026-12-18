import { arrayMove } from "@dnd-kit/sortable";

/** Ids dos cartões de cada coluna, na ordem da tela. */
export type Items = Record<string, string[]>;

/** Acha a coluna de um id (que pode ser o id da própria coluna ou de um cartão). */
export function findColumn(id: string, items: Items): string | undefined {
  return id in items ? id : Object.keys(items).find((k) => items[k]!.includes(id));
}

/**
 * Durante o arrasto: se o cartão passou por cima de outra coluna,
 * tira da coluna de origem e põe na nova. Devolve null se nada muda.
 */
export function moveAcross(items: Items, activeId: string, overId: string): Items | null {
  const from = findColumn(activeId, items);
  const to = findColumn(overId, items);
  if (!from || !to || from === to) return null;
  const target = [...items[to]!];
  const overIndex = target.indexOf(overId);
  target.splice(overIndex >= 0 ? overIndex : target.length, 0, activeId);
  return { ...items, [from]: items[from]!.filter((x) => x !== activeId), [to]: target };
}

/**
 * Ao soltar: calcula a coluna e o índice finais do cartão.
 * Devolve null se o cartão voltou exatamente para onde estava.
 */
export function dropTarget(
  items: Items,
  original: Items,
  activeId: string,
  overId: string,
): { columnId: string; index: number } | null {
  const columnId = findColumn(activeId, items);
  if (!columnId || columnId !== findColumn(overId, items)) return null;
  let list = items[columnId]!;
  const overIndex = list.indexOf(overId);
  const newIndex = overIndex >= 0 ? overIndex : list.length - 1;
  list = arrayMove(list, list.indexOf(activeId), newIndex);
  const index = list.indexOf(activeId);

  const originalColumn = findColumn(activeId, original);
  if (originalColumn === columnId && original[columnId]!.indexOf(activeId) === index) return null;
  return { columnId, index };
}
