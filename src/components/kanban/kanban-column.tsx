"use client";

import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  KanbanColumn as KanbanColumnType,
  KanbanStatus,
  KanbanTask,
} from "@/types/kanban";
import { KanbanCard } from "./kanban-card";

const COLUMN_ACCENT: Record<KanbanStatus, string> = {
  todo: "bg-slate-400 dark:bg-slate-500",
  in_progress: "bg-indigo-500 dark:bg-indigo-400",
  done: "bg-emerald-500 dark:bg-emerald-400",
};

export interface KanbanColumnProps {
  column: KanbanColumnType;
  tasks: KanbanTask[];
}

export function KanbanColumn({ column, tasks }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={column.title}
      className={cn(
        "flex min-h-[420px] flex-col rounded-2xl border border-border/80 bg-muted/40 p-3.5 transition-colors duration-150 dark:bg-muted/20",
        isOver &&
          "border-indigo-500/60 bg-indigo-500/5 ring-2 ring-indigo-500/20 dark:border-indigo-400/60 dark:bg-indigo-500/10"
      )}
    >
      <header className="mb-3 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={cn("h-2.5 w-2.5 shrink-0 rounded-full", COLUMN_ACCENT[column.id])}
          />
          <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
            {column.title}
          </h2>
        </div>

        <Badge
          variant="secondary"
          className="shrink-0 tabular-nums font-semibold"
          aria-label={`${tasks.length} tugas`}
        >
          {tasks.length}
        </Badge>
      </header>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.length === 0 ? (
            <div
              className={cn(
                "flex flex-1 min-h-[140px] items-center justify-center rounded-xl border border-dashed border-border/80 p-4 text-center text-xs text-muted-foreground transition-colors",
                isOver &&
                  "border-indigo-500/60 bg-indigo-500/5 text-indigo-600 dark:border-indigo-400/60 dark:text-indigo-300"
              )}
            >
              Tarik kartu ke sini
            </div>
          ) : (
            tasks.map((task) => <KanbanCard key={task.id} task={task} />)
          )}
        </div>
      </SortableContext>
    </section>
  );
}

