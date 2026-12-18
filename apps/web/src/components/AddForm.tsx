import { useState } from "react";

interface Props {
  label: string;
  placeholder: string;
  onSubmit: (value: string) => Promise<boolean> | boolean;
  className?: string;
}

/** Botão "+ Adicionar" que vira um campo. Continua aberto para adicionar vários seguidos. */
export function AddForm({ label, placeholder, onSubmit, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={`w-full rounded-lg px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-200/70 hover:text-slate-700 ${className}`}
      >
        + {label}
      </button>
    );
  }

  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        const text = value.trim();
        if (!text) return;
        if (await onSubmit(text)) setValue("");
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={120}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        onBlur={() => !value.trim() && setOpen(false)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
      />
      <p className="mt-1 px-1 text-xs text-slate-400">Enter para salvar, Esc para fechar</p>
    </form>
  );
}
