"use client";

import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { AlertCircle, Loader2 } from "lucide-react";
import { reorderTasksAction } from "@/actions/kanban";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type {
  KanbanColumn as KanbanColumnType,
  KanbanStatus,
  KanbanTask,
} from "@/types/kanban";
import { KanbanCardPreview } from "./kanban-card";
import { KanbanColumn } from "./kanban-column";

const VALID_STATUSES: ReadonlySet<string> = new Set<KanbanStatus>([
  "todo",
  "in_progress",
  "done",
]);

function isKanbanStatus(value: string): value is KanbanStatus {
  return VALID_STATUSES.has(value);
}

/**
 * Menghitung ulang `position` secara berurutan (0, 1, 2, ...) untuk setiap kolom.
 */
function reindexTasksByColumn(list: KanbanTask[]): KanbanTask[] {
  const counters: Record<KanbanStatus, number> = {
    todo: 0,
    in_progress: 0,
    done: 0,
  };

  return list.map((task) => {
    const pos = counters[task.status];
    counters[task.status] = pos + 1;
    if (task.position === pos) return task;
    return { ...task, position: pos };
  });
}

function hasTasksChanged(prev: KanbanTask[], next: KanbanTask[]): boolean {
  if (prev.length !== next.length) return true;
  const prevMap = new Map(prev.map((task) => [task.id, task]));
  for (const item of next) {
    const old = prevMap.get(item.id);
    if (!old || old.status !== item.status || old.position !== item.position) {
      return true;
    }
  }
  return false;
}

export interface KanbanBoardProps {
  initialTasks: KanbanTask[];
  columns: KanbanColumnType[];
}

export function KanbanBoard({ initialTasks, columns }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<KanbanTask[]>(initialTasks);
  const tasksRef = useRef<KanbanTask[]>(initialTasks);
  const snapshotRef = useRef<KanbanTask[]>(initialTasks);
  const isDraggingRef = useRef<boolean>(false);

  const [activeTask, setActiveTask] = useState<KanbanTask | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);
  const [isPending, startTransition] = useTransition();

  const [optimisticTasks, setOptimisticTasks] = useOptimistic(
    tasks,
    (_state, update: KanbanTask[]) => update
  );

  const commitLocalTasks = (next: KanbanTask[]) => {
    tasksRef.current = next;
    setTasks(next);
  };

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setMounted(true);
    });
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Guard sync RSC: cegah refresh RSC dari drag ke-1 menimpa state saat drag ke-2 berlangsung
  useEffect(() => {
    if (!isDraggingRef.current) {
      tasksRef.current = initialTasks;
      setTasks(initialTasks);
    }
  }, [initialTasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    isDraggingRef.current = true;
    snapshotRef.current = tasksRef.current;
    setSyncError(null);

    const activeId = String(event.active.id);
    const found = tasksRef.current.find((t) => t.id === activeId) ?? null;
    setActiveTask(found);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const currentTasks = tasksRef.current;
    const activeIndex = currentTasks.findIndex((t) => t.id === activeId);
    if (activeIndex === -1) return;

    const currentActive = currentTasks[activeIndex];
    const overIsColumn = isKanbanStatus(overId);
    const overIndex = overIsColumn
      ? -1
      : currentTasks.findIndex((t) => t.id === overId);

    const newStatus: KanbanStatus | null = overIsColumn
      ? overId
      : overIndex !== -1
        ? currentTasks[overIndex].status
        : null;

    if (!newStatus || currentActive.status === newStatus) return;

    const nextTasks = [...currentTasks];
    const [movedTask] = nextTasks.splice(activeIndex, 1);
    const updatedTask: KanbanTask = { ...movedTask, status: newStatus };

    if (overIndex !== -1) {
      const insertIndex = activeIndex < overIndex ? overIndex - 1 : overIndex;
      nextTasks.splice(insertIndex, 0, updatedTask);
    } else {
      nextTasks.push(updatedTask);
    }

    commitLocalTasks(reindexTasksByColumn(nextTasks));
  };

  const handleDragCancel = () => {
    isDraggingRef.current = false;
    setActiveTask(null);
    commitLocalTasks(snapshotRef.current);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    isDraggingRef.current = false;
    setActiveTask(null);

    if (!over) {
      commitLocalTasks(snapshotRef.current);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const currentTasks = tasksRef.current;
    const activeIndex = currentTasks.findIndex((t) => t.id === activeId);

    if (activeIndex === -1) {
      commitLocalTasks(snapshotRef.current);
      return;
    }

    const activeItem = currentTasks[activeIndex];
    const overIsColumn = isKanbanStatus(overId);
    const overTaskIndex = overIsColumn
      ? -1
      : currentTasks.findIndex((t) => t.id === overId);

    const targetStatus: KanbanStatus = overIsColumn
      ? overId
      : overTaskIndex !== -1
        ? currentTasks[overTaskIndex].status
        : activeItem.status;

    let nextTasks = currentTasks.map((t) =>
      t.id === activeId ? { ...t, status: targetStatus } : t
    );

    if (overTaskIndex !== -1 && activeIndex !== overTaskIndex) {
      nextTasks = arrayMove(nextTasks, activeIndex, overTaskIndex);
    }

    const finalized = reindexTasksByColumn(nextTasks);

    if (!hasTasksChanged(snapshotRef.current, finalized)) {
      commitLocalTasks(finalized);
      return;
    }

    commitLocalTasks(finalized);

    startTransition(async () => {
      setOptimisticTasks(finalized);
      const res = await reorderTasksAction(
        finalized.map((t) => ({
          id: t.id,
          status: t.status,
          position: t.position,
        }))
      );
      if (!res.success) {
        commitLocalTasks(snapshotRef.current);
        setSyncError(res.error || "Gagal menyimpan urutan ke database");
      }
    });
  };

  return (
    <div className="space-y-4">
      {syncError && (
        <Alert variant="destructive" role="alert" aria-live="assertive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Gagal Menyinkronkan Papan Kanban</AlertTitle>
          <AlertDescription>{syncError}</AlertDescription>
        </Alert>
      )}

      {isPending && (
        <div
          aria-live="polite"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
          <span>Menyimpan perubahan urutan…</span>
        </div>
      )}

      <DndContext
        id="kanban-dnd-context"
        sensors={sensors}
        collisionDetection={closestCorners}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {columns.map((column) => {
            const columnTasks = optimisticTasks
              .filter((task) => task.status === column.id)
              .sort((a, b) => a.position - b.position);

            return (
              <KanbanColumn
                key={column.id}
                column={column}
                tasks={columnTasks}
              />
            );
          })}
        </div>

        {mounted &&
          createPortal(
            <DragOverlay>
              {activeTask ? (
                <KanbanCardPreview task={activeTask} isOverlay />
              ) : null}
            </DragOverlay>,
            document.body
          )}
      </DndContext>
    </div>
  );
}
