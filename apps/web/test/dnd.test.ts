import { describe, expect, it } from "vitest";
import { dropTarget, moveAcross, type Items } from "../src/lib/dnd";

const base: Items = { todo: ["a", "b", "c"], doing: ["d"], done: [] };

describe("arrastar e soltar", () => {
  it("passa o cartão para outra coluna, na posição do cartão de baixo", () => {
    expect(moveAcross(base, "a", "d")).toEqual({ todo: ["b", "c"], doing: ["a", "d"], done: [] });
  });

  it("solta numa coluna vazia (por cima da própria coluna)", () => {
    expect(moveAcross(base, "a", "done")).toEqual({ todo: ["b", "c"], doing: ["d"], done: ["a"] });
  });

  it("não muda nada dentro da mesma coluna durante o arrasto", () => {
    expect(moveAcross(base, "a", "b")).toBeNull();
  });

  it("reordena dentro da mesma coluna", () => {
    expect(dropTarget(base, base, "a", "c")).toEqual({ columnId: "todo", index: 2 });
  });

  it("confirma a mudança de coluna feita no arrasto", () => {
    // Depois do onDragOver, o próprio cartão arrastado fica "por baixo" do ponteiro.
    const during = moveAcross(base, "c", "d")!;
    expect(dropTarget(during, base, "c", "c")).toEqual({ columnId: "doing", index: 0 });
  });

  it("se continuar descendo na nova coluna, passa do cartão de baixo", () => {
    const during = moveAcross(base, "c", "d")!;
    expect(dropTarget(during, base, "c", "d")).toEqual({ columnId: "doing", index: 1 });
  });

  it("ignora quando o cartão volta para o mesmo lugar", () => {
    expect(dropTarget(base, base, "b", "b")).toBeNull();
  });
});
