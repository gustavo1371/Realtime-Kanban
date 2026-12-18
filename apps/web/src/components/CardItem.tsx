import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Card, PresenceUser } from "@realtime-kanban/shared";
import { Avatar } from "./Avatar";

interface Props {
  card: Card;
  editors?: PresenceUser[];
  onOpen?: (id: string) => void;
  overlay?: boolean;
}

export function CardItem({ card, editors = [], onOpen, overlay }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id, disabled: overlay });
  const editing = editors[0];

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        ...(editing ? { boxShadow: `0 0 0 2px ${editing.color}` } : {}),
      }}
      {...attributes}
      {...listeners}
      onClick={() => onOpen?.(card.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && !e.defaultPrevented) onOpen?.(card.id);
      }}
      data-testid="card"
      aria-label={`Cartão ${card.title}`}
      className={`group cursor-grab touch-none select-none rounded-lg bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        isDragging ? "opacity-40" : ""
      } ${overlay ? "rotate-2 cursor-grabbing shadow-lg" : ""}`}
    >
      <p className="break-words font-medium text-slate-800">{card.title}</p>
      {card.description && <p className="mt-1 line-clamp-2 break-words text-xs text-slate-500">{card.description}</p>}
      {editing && (
        <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
          <Avatar name={editing.name} color={editing.color} size="sm" />
          {editing.name} está editando
        </p>
      )}
    </article>
  );
}
