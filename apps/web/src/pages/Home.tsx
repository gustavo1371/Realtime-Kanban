import { useState } from "react";
import type { UserInput } from "@realtime-kanban/shared";
import { createBoard } from "../lib/api";
import { getRecentBoards, rememberBoard } from "../lib/user";

interface Props {
  user: UserInput;
  navigate: (to: string) => void;
  onRename: (name: string) => void;
}

export function Home({ user, navigate, onRename }: Props) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = getRecentBoards();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const board = await createBoard(name);
      rememberBoard(board.id, board.name);
      navigate(`/b/${board.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Quadro <span className="text-indigo-600">Vivo</span>
          </h1>
          <p className="mt-2 text-slate-600">Quadro de tarefas em que várias pessoas editam juntas e veem as mudanças na hora.</p>
        </div>
        <button
          className="shrink-0 rounded-full px-3 py-1 text-sm ring-1 ring-slate-200 hover:bg-white"
          title="Trocar nome"
          onClick={() => {
            const next = window.prompt("Seu nome", user.name);
            if (next?.trim()) onRename(next);
          }}
        >
          <span className="mr-1 inline-block size-2.5 rounded-full" style={{ background: user.color }} />
          {user.name}
        </button>
      </header>

      <form onSubmit={submit} className="mt-8 flex gap-2">
        <input
          aria-label="Nome do quadro"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do novo quadro (ex.: Sprint 1)"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
        />
        <button disabled={busy || !name.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
          Criar quadro
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Abertos recentemente</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhum ainda. Crie um quadro e mande o link para alguém.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 rounded-xl bg-white ring-1 ring-slate-200">
            {recent.map((b) => (
              <li key={b.id}>
                <a
                  href={`/b/${b.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/b/${b.id}`);
                  }}
                  className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
                >
                  <span className="font-medium">{b.name}</span>
                  <span className="text-xs text-slate-400">{new Date(b.at).toLocaleDateString("pt-BR")}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-10 text-sm text-slate-500">
        Dica: abra o mesmo quadro em outra aba (ou em outro aparelho) e veja os cartões mudarem nas duas ao mesmo tempo.
      </p>
    </main>
  );
}
