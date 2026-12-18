import type { UserInput } from "@quadro-vivo/shared";

const USER_KEY = "qv:user";
const RECENT_KEY = "qv:recent";

export const COLORS = ["#4f46e5", "#db2777", "#059669", "#d97706", "#0284c7", "#7c3aed", "#dc2626", "#0d9488"];

export function getUser(): UserInput | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserInput) : null;
  } catch {
    return null;
  }
}

export function saveUser(name: string): UserInput {
  const color = getUser()?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)]!;
  const user = { name: name.trim().slice(0, 40), color };
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export interface RecentBoard {
  id: string;
  name: string;
  at: number;
}

export function getRecentBoards(): RecentBoard[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as RecentBoard[];
  } catch {
    return [];
  }
}

export function rememberBoard(id: string, name: string) {
  const list = [{ id, name, at: Date.now() }, ...getRecentBoards().filter((b) => b.id !== id)].slice(0, 8);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}
