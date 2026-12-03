"use client";

import type { ButtonHTMLAttributes, CSSProperties } from "react";
import type { DraggableAttributes } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import type { KanbanTask } from "@/types/kanban";

export type KanbanDragHandleProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "role"
> &
  Partial<DraggableAttributes>;

export interface KanbanCardPreviewProps {
  task: KanbanTask;
  isDragging?: boolean;
  isOverlay?: boolean;
  dragHandleProps?: KanbanDragHandleProps;
}

export function KanbanCardPreview({
  task,
  isDragging = false,
  isOverlay = false,
  dragHandleProps,
}: KanbanCardPreviewProps) {
  return (
    <article
      className={cn(
        "group relative flex items-start gap-2.5 rounded-xl border bg-card p-3.5 text-card-foreground transition-all duration-150",
        "border-border/80 shadow-xs hover:border-border hover:shadow-sm",
        isDragging &&
          "border-dashed border-indigo-500 opacity-30 shadow-none dark:border-indigo-400",
        isOverlay &&
          "cursor-grabbing border-indigo-500/60 shadow-2xl ring-2 ring-indigo-500/25 dark:border-indigo-400/60"
      )}
    >
      <button
        type="button"
        aria-label={`Seret tugas ${task.title}`}
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground/70 transition-colors",
          "hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isOverlay ? "cursor-grabbing text-indigo-500" : "cursor-grab active:cursor-grabbing"
        )}
        {...dragHandleProps}
      >
        <GripVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-sm font-medium leading-snug text-foreground break-words">
          {task.title}
        </h3>
        {task.description && (
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground break-words">
            {task.description}
          </p>
        )}
      </div>
    </article>
  );
}

export function KanbanCard({ task }: { task: KanbanTask }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { task },
  });

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <KanbanCardPreview
        task={task}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

