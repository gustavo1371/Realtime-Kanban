import { useState } from "react";

export function NameGate({ onSave }: { onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <main className="grid min-h-full place-items-center p-6">
      <form
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name);
        }}
      >
        <h1 className="text-xl font-semibold">Bem-vindo ao Realtime Kanban</h1>
        <p className="mt-1 text-sm text-slate-500">Como você quer aparecer para as outras pessoas do quadro?</p>
        <label className="mt-4 block text-sm font-medium" htmlFor="name">
          Seu nome
        </label>
        <input
          id="name"
          autoFocus
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          placeholder="Ex.: Gustavo"
        />
        <button className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50" disabled={!name.trim()}>
          Entrar
        </button>
      </form>
    </main>
  );
}
