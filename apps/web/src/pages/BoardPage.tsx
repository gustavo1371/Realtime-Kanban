import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { positionAt, type PresenceUser, type UserInput } from "@realtime-kanban/shared";
import { AddForm } from "../components/AddForm";
import { Avatar } from "../components/Avatar";
import { CardItem } from "../components/CardItem";
import { CardModal } from "../components/CardModal";
import { ColumnView } from "../components/ColumnView";
import { dropTarget, moveAcross, type Items } from "../lib/dnd";
import { useBoardConnection } from "../lib/socket";
import { rememberBoard } from "../lib/user";
import { cardsInColumn, sortColumns, useBoard } from "../store/board";

interface Props {
  boardId: string;
  user: UserInput;
  navigate: (to: string) => void;
}

export function BoardPage({ boardId, user, navigate }: Props) {
  const { call, resync } = useBoardConnection(boardId, user);
  const board = useBoard((s) => s.board);
  const columnsById = useBoard((s) => s.columns);
  const cards = useBoard((s) => s.cards);
  const presence = useBoard((s) => s.presence);
  const selfId = useBoard((s) => s.selfId);
  const status = useBoard((s) => s.status);
  const error = useBoard((s) => s.error);
  const toast = useBoard((s) => s.toast);

  const columns = useMemo(() => sortColumns(columnsById), [columnsById]);
  const baseItems = useMemo<Items>(
    () => Object.fromEntries(columns.map((c) => [c.id, cardsInColumn(cards, c.id).map((x) => x.id)])),
    [columns, cards],
  );

  const [openCardId, setOpenCardId] = useState<string | null>(null);

  useEffect(() => {
    if (board) {
      rememberBoard(board.id, board.name);
      document.title = `${board.name} · Realtime Kanban`;
    }
  }, [board]);

  // Avisa os outros qual cartão estou editando.
  useEffect(() => {
    if (status === "online") void call("card:focus", { id: openCardId });
  }, [openCardId, status, call]);

  // Se o cartão aberto for apagado por outra pessoa, fecha o editor.
  useEffect(() => {
    if (openCardId && status === "online" && !cards[openCardId]) {
      setOpenCardId(null);
      toast("Esse cartão foi apagado por outra pessoa");
    }
  }, [openCardId, cards, status, toast]);

  const others = presence.filter((p) => p.socketId !== selfId);
  const editorsByCard = useMemo(() => {
    const map: Record<string, PresenceUser[]> = {};
    for (const p of others) if (p.editingCardId) (map[p.editingCardId] ??= []).push(p);
    return map;
  }, [others]);

  // ---------- Ações ----------

  const fail = useCallback(
    (message: string) => {
      toast(message);
      void resync();
    },
    [toast, resync],
  );

  async function addColumn(title: string) {
    const res = await call("column:create", { title });
    if (!res.ok) toast(res.error);
    return res.ok;
  }

  async function addCard(columnId: string, title: string) {
    const res = await call("card:create", { columnId, title });
    if (!res.ok) toast(res.error);
    return res.ok;
  }

  async function renameColumn(id: string, title: string) {
    const res = await call("column:rename", { id, title });
    if (!res.ok) fail(res.error);
  }

  async function deleteColumn(id: string) {
    useBoard.getState().removeColumn(id);
    const res = await call("column:delete", { id });
    if (!res.ok) fail(res.error);
  }

  /** Move na hora na tela (otimista) e confirma com o servidor. */
  async function moveCard(id: string, toColumnId: string, toIndex: number) {
    const st = useBoard.getState();
    const card = st.cards[id];
    if (!card) return;
    const siblings = cardsInColumn(st.cards, toColumnId)
      .filter((c) => c.id !== id)
      .map((c) => c.position);
    st.upsertCard({ ...card, columnId: toColumnId, position: positionAt(siblings, toIndex) });
    const res = await call("card:move", { id, toColumnId, toIndex });
    if (!res.ok) fail(res.error);
  }

  async function saveCard(input: { id: string; version: number; title: string; description: string }) {
    const res = await call("card:update", input);
    if (res.ok) return "ok" as const;
    if (res.conflict) {
      useBoard.getState().upsertCard(res.conflict);
      return "conflict" as const;
    }
    toast(res.error);
    return "error" as const;
  }

  async function deleteCard(id: string) {
    setOpenCardId(null);
    useBoard.getState().removeCard(id);
    const res = await call("card:delete", { id });
    if (!res.ok) fail(res.error);
  }

  // ---------- Arrastar e soltar ----------

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [dragItems, setDragItemsState] = useState<Items | null>(null);
  const dragRef = useRef<Items | null>(null);
  const setDragItems = (next: Items | null) => {
    dragRef.current = next;
    setDragItemsState(next);
  };
  const [activeId, setActiveId] = useState<string | null>(null);
  const items = dragItems ?? baseItems;

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
    setDragItems(structuredClone(baseItems));
  }

  // Enquanto arrasta para outra coluna, já mostra o cartão lá (só na tela).
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || !dragRef.current) return;
    const next = moveAcross(dragRef.current, String(active.id), String(over.id));
    if (next) setDragItems(next);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const src = dragRef.current ?? baseItems;
    setActiveId(null);
    setDragItems(null);
    if (!over) return;
    const target = dropTarget(src, baseItems, String(active.id), String(over.id));
    if (target) void moveCard(String(active.id), target.columnId, target.index);
  }

  // ---------- Tela ----------

  if (status === "error") {
    return (
      <main className="grid min-h-full place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold">{error ?? "Algo deu errado"}</p>
          <button className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-white" onClick={() => navigate("/")}>
            Voltar para o início
          </button>
        </div>
      </main>
    );
  }

  const openCard = openCardId ? cards[openCardId] : undefined;
  const activeCard = activeId ? cards[activeId] : undefined;

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="text-sm text-slate-500 hover:text-slate-800"
        >
          ← Quadros
        </a>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{board?.name ?? "Carregando..."}</h1>

        <StatusBadge status={status} />

        <div className="flex -space-x-2" aria-label="Pessoas no quadro">
          {presence.map((p) => (
            <Avatar key={p.socketId} name={p.name} color={p.color} title={p.socketId === selfId ? `${p.name} (você)` : p.name} />
          ))}
        </div>

        <button
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          onClick={async () => {
            await navigator.clipboard?.writeText(window.location.href).catch(() => {});
            toast("Link copiado. Mande para quem vai editar com você.");
          }}
        >
          Compartilhar
        </button>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setDragItems(null);
        }}
      >
        <main className="flex flex-1 items-start gap-4 overflow-x-auto p-4">
          {columns.map((column) => (
            <ColumnView
              key={column.id}
              column={column}
              cardIds={items[column.id] ?? []}
              cards={cards}
              editorsByCard={editorsByCard}
              onOpenCard={setOpenCardId}
              onAddCard={addCard}
              onRename={renameColumn}
              onDelete={deleteColumn}
            />
          ))}
          {board && (
            <div className="w-72 shrink-0">
              <AddForm label="Nova coluna" placeholder="Nome da coluna" onSubmit={addColumn} className="rounded-xl bg-slate-100/60" />
            </div>
          )}
        </main>
        <DragOverlay>{activeCard ? <CardItem card={activeCard} overlay /> : null}</DragOverlay>
      </DndContext>

      {openCard && (
        <CardModal
          key={openCard.id}
          card={openCard}
          columnTitle={columnsById[openCard.columnId]?.title ?? ""}
          editors={editorsByCard[openCard.id] ?? []}
          onClose={() => setOpenCardId(null)}
          onSave={saveCard}
          onDelete={deleteCard}
        />
      )}

      <Toasts />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    online: ["Ao vivo", "bg-emerald-500"],
    connecting: ["Conectando...", "bg-amber-400"],
    offline: ["Reconectando...", "bg-red-500"],
  };
  const [label, dot] = map[status] ?? ["", "bg-slate-300"];
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500" role="status" data-testid="status">
      <span className={`size-2 rounded-full ${dot} ${status === "online" ? "animate-pulse" : ""}`} />
      {label}
    </span>
  );
}

function Toasts() {
  const toasts = useBoard((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {t.text}
        </div>
      ))}
    </div>
  );
}
