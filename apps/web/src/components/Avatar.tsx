import { initials } from "../lib/user";

export function Avatar({ name, color, size = "md", title }: { name: string; color: string; size?: "sm" | "md"; title?: string }) {
  const cls = size === "sm" ? "size-5 text-[9px]" : "size-8 text-xs";
  return (
    <span
      title={title ?? name}
      className={`${cls} inline-grid place-items-center rounded-full font-semibold text-white ring-2 ring-white`}
      style={{ background: color }}
    >
      {initials(name)}
    </span>
  );
}
