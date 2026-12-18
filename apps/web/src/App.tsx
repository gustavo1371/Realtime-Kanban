import { useCallback, useEffect, useState } from "react";
import type { UserInput } from "@realtime-kanban/shared";
import { NameGate } from "./components/NameGate";
import { BoardPage } from "./pages/BoardPage";
import { Home } from "./pages/Home";
import { getUser, saveUser } from "./lib/user";

/** Roteamento mínimo: "/" é a lista de quadros e "/b/:id" é um quadro. */
export function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [user, setUser] = useState<UserInput | null>(getUser);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    window.history.pushState(null, "", to);
    setPath(to);
  }, []);

  if (!user) return <NameGate onSave={(name) => setUser(saveUser(name))} />;

  const match = path.match(/^\/b\/([\w-]+)/);
  if (match) return <BoardPage key={match[1]} boardId={match[1]!} user={user} navigate={navigate} />;
  return <Home user={user} navigate={navigate} onRename={(name) => setUser(saveUser(name))} />;
}
