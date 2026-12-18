import { describe, expect, it } from "vitest";
import { evenPositions, gapTooSmall, positionAt } from "@realtime-kanban/shared";

describe("positionAt", () => {
  it("lista vazia começa em 1000", () => expect(positionAt([], 0)).toBe(1000));
  it("no começo fica antes do primeiro", () => expect(positionAt([1000, 2000], 0)).toBe(0));
  it("no fim fica depois do último", () => expect(positionAt([1000, 2000], 2)).toBe(3000));
  it("no meio usa a média", () => expect(positionAt([1000, 2000], 1)).toBe(1500));
  it("índice fora do limite é ajustado", () => expect(positionAt([1000], 99)).toBe(2000));
});

describe("renumeração", () => {
  it("detecta quando não há espaço", () => {
    expect(gapTooSmall([1, 1 + 1e-9], 1)).toBe(true);
    expect(gapTooSmall([1000, 2000], 1)).toBe(false);
  });
  it("gera posições limpas", () => expect(evenPositions(3)).toEqual([1000, 2000, 3000]));
});
