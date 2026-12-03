"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { KanbanSquare, ListTodo } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  {
    href: "/tasks",
    label: "Tugas",
    icon: ListTodo,
    isActive: (pathname: string) =>
      pathname === "/tasks" ||
      (pathname.startsWith("/tasks/") && !pathname.startsWith("/tasks/kanban")),
  },
  {
    href: "/tasks/kanban",
    label: "Kanban Board",
    icon: KanbanSquare,
    isActive: (pathname: string) => pathname.startsWith("/tasks/kanban"),
  },
] as const;

export function DashboardNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi utama"
      className="flex flex-1 items-center gap-1"
    >
      {NAV_ITEMS.map((item) => {
        const active = item.isActive(pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              active
                ? "bg-accent text-accent-foreground font-semibold shadow-2xs"
                : "text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

