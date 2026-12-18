import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column, PresenceUser } from "@realtime-kanban/shared";
import { AddForm } from "./AddForm";
import { CardItem } from "./CardItem";

interface Props {
  column: Column;
  cardIds: string[];
  cards: Record<string, Card>;
  editorsByCard: Record<string, PresenceUser[]>;
  onOpenCard: (id: string) => void;
  onAddCard: (columnId: string, title: string) => Promise<boolean>;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function ColumnView({ column, cardIds, cards, editorsByCard, onOpenCard, onAddCard, onRename, onDelete }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(column.title);

  function finishRename() {
    setEditing(false);
    const next = title.trim();
    if (next && next !== column.title) onRename(column.id, next);
    else setTitle(column.title);
  }

  return (
    <section
      data-testid="column"
      aria-label={`Coluna ${column.title}`}
      className={`flex max-h-full w-72 shrink-0 flex-col rounded-xl bg-slate-100 ring-1 ring-slate-200 ${isOver ? "ring-indigo-300" : ""}`}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        {editing ? (
          <input
            autoFocus
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={finishRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") finishRename();
              if (e.key === "Escape") {
                setTitle(column.title);
                setEditing(false);
              }
            }}
            className="min-w-0 flex-1 rounded border border-indigo-400 px-1 text-sm font-semibold outline-none"
          />
        ) : (
          <h2
            className="min-w-0 flex-1 cursor-text truncate text-sm font-semibold text-slate-700"
            title="Clique duas vezes para renomear"
            onDoubleClick={() => {
              setTitle(column.title);
              setEditing(true);
            }}
          >
            {column.title}
          </h2>
        )}
        <span className="rounded-full bg-slate-200 px-2 text-xs text-slate-600">{cardIds.length}</span>
        <button
          className="rounded px-1 text-slate-400 hover:bg-slate-200 hover:text-red-600"
          title="Apagar coluna"
          aria-label={`Apagar coluna ${column.title}`}
          onClick={() => {
            if (window.confirm(`Apagar a coluna "${column.title}" e os ${cardIds.length} cartões dela?`)) onDelete(column.id);
          }}
        >
          ✕
        </button>
      </header>

      <SortableContext id={column.id} items={cardIds} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex min-h-12 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
          {cardIds.map((id) => {
            const card = cards[id];
            return card ? <CardItem key={id} card={card} editors={editorsByCard[id]} onOpen={onOpenCard} /> : null;
          })}
        </div>
      </SortableContext>

      <AddForm className="px-2 pb-2" label="Adicionar cartão" placeholder="Título do cartão" onSubmit={(t) => onAddCard(column.id, t)} />
    </section>
  );
}
