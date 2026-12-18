/**
 * Ordenação por "posição fracionária".
 *
 * Cada cartão (e coluna) guarda um número `position`. Para colocar um item
 * entre dois vizinhos, usamos a média das posições deles. Assim, mover um
 * cartão altera só UMA linha no banco, em vez de renumerar a coluna inteira.
 */

export const POSITION_STEP = 1000;
/** Abaixo dessa distância entre vizinhos, a coluna é renumerada. */
export const MIN_GAP = 1e-6;

/**
 * Calcula a posição para inserir um item no índice `index` de uma lista
 * de posições já ordenada (sem o item que está sendo movido).
 */
export function positionAt(sorted: readonly number[], index: number): number {
  const i = Math.max(0, Math.min(index, sorted.length));
  const before = i > 0 ? sorted[i - 1] : undefined;
  const after = i < sorted.length ? sorted[i] : undefined;

  if (before === undefined && after === undefined) return POSITION_STEP;
  if (before === undefined) return (after as number) - POSITION_STEP;
  if (after === undefined) return before + POSITION_STEP;
  return (before + after) / 2;
}

/** Diz se não há mais espaço entre os vizinhos do índice informado. */
export function gapTooSmall(sorted: readonly number[], index: number): boolean {
  const i = Math.max(0, Math.min(index, sorted.length));
  const before = sorted[i - 1];
  const after = sorted[i];
  if (before === undefined || after === undefined) return false;
  return after - before < MIN_GAP;
}

/** Posições limpas (1000, 2000, 3000...) para renumerar uma lista. */
export function evenPositions(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * POSITION_STEP);
}
