import { useEffect, useState } from "react";
import { MAX_DESCRIPTION, type Card, type PresenceUser } from "@realtime-kanban/shared";
import { Avatar } from "./Avatar";

interface Props {
  card: Card;
  columnTitle: string;
  editors: PresenceUser[];
  onClose: () => void;
  onSave: (input: { id: string; version: number; title: string; description: string }) => Promise<"ok" | "conflict" | "error">;
  onDelete: (id: string) => void;
}

/**
 * Edição de um cartão. Guarda a versão em que a edição começou.
 * Se outra pessoa salvar antes, o servidor recusa e mostramos as opções.
 */
export function CardModal({ card, columnTitle, editors, onClose, onSave, onDelete }: Props) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [baseVersion, setBaseVersion] = useState(card.version);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const changedElsewhere = card.version !== baseVersion;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(version = baseVersion) {
    if (!title.trim()) return;
    setSaving(true);
    const result = await onSave({ id: card.id, version, title: title.trim(), description });
    setSaving(false);
    if (result === "ok") onClose();
    if (result === "conflict") setConflict(true);
  }

  function loadLatest() {
    setTitle(card.title);
    setDescription(card.description);
    setBaseVersion(card.version);
    setConflict(false);
  }

  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-slate-900/40 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Editar cartão"
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            em <strong className="font-medium text-slate-700">{columnTitle}</strong>
          </span>
          {editors.length > 0 && (
            <span className="flex items-center gap-1">
              {editors.map((u) => (
                <Avatar key={u.socketId} name={u.name} color={u.color} size="sm" />
              ))}
              também {editors.length === 1 ? "está" : "estão"} aqui
            </span>
          )}
        </div>

        {(changedElsewhere || conflict) && (
          <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <p>Outra pessoa salvou este cartão enquanto você editava.</p>
            <div className="mt-2 flex gap-2">
              <button onClick={loadLatest} className="rounded-md bg-white px-2 py-1 ring-1 ring-amber-300 hover:bg-amber-100">
                Ver a versão nova
              </button>
              <button onClick={() => save(card.version)} className="rounded-md bg-amber-600 px-2 py-1 text-white hover:bg-amber-700">
                Manter a minha
              </button>
            </div>
          </div>
        )}

        <input
          aria-label="Título"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-3 w-full rounded-lg px-2 py-1 text-lg font-semibold outline-none ring-1 ring-transparent focus:ring-indigo-300"
        />
        <textarea
          aria-label="Descrição"
          value={description}
          maxLength={MAX_DESCRIPTION}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Adicione uma descrição..."
          rows={6}
          className="mt-2 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
        />

        <div className="mt-4 flex items-center justify-between">
          <button
            onClick={() => {
              if (window.confirm("Apagar este cartão?")) onDelete(card.id);
            }}
            className="text-sm text-red-600 hover:underline"
          >
            Apagar cartão
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
              Cancelar
            </button>
            <button
              onClick={() => save()}
              disabled={saving || !title.trim() || changedElsewhere || conflict}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
