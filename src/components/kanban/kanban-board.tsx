"use client";

import { useState, useEffect, useRef, useOptimistic, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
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
import { AlertCircle, Loader2, Plus, Radio, WifiOff } from "lucide-react";
import { reorderTasksAction } from "@/actions/kanban";
import { createTaskWithMediaAction } from "@/actions/tasks-media";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  useRealtimeTasks,
  type RealtimeStatus,
} from "@/hooks/use-realtime-tasks";
import {
  useRealtimePresence,
  type PresenceUser,
} from "@/hooks/use-realtime-presence";
import { createClient } from "@/utils/supabase/client";
import { cn } from "@/lib/utils";
import type {
  KanbanColumn as KanbanColumnType,
  KanbanStatus,
  KanbanTask,
} from "@/types/kanban";
import { KanbanCardPreview } from "./kanban-card";
import { KanbanColumn } from "./kanban-column";
import { KanbanPresenceBar } from "./kanban-presence-bar";
import {
  KanbanTypingIndicator,
  type KanbanActivity,
} from "./kanban-typing-indicator";

const VALID_STATUSES: ReadonlySet<string> = new Set<KanbanStatus>([
  "todo",
  "in_progress",
  "done",
]);

function isKanbanStatus(value: string): value is KanbanStatus {
  return VALID_STATUSES.has(value);
}

function normalizeIncomingStatus(
  status: string | null | undefined
): KanbanStatus {
  if (status === "in_progress") return "in_progress";
  if (status === "done" || status === "completed") return "done";
  return "todo"; // mencakup 'todo', 'pending', dan fallback
}

function normalizeIncomingTask(task: KanbanTask): KanbanTask {
  return {
    ...task,
    status: normalizeIncomingStatus(task.status),
    position: typeof task.position === "number" ? task.position : 0,
  };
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
  currentUser?: PresenceUser;
}

export function KanbanBoard({
  initialTasks,
  columns,
  currentUser,
}: KanbanBoardProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<KanbanTask[]>(initialTasks);
  const tasksRef = useRef<KanbanTask[]>(initialTasks);
  const snapshotRef = useRef<KanbanTask[]>(initialTasks);
  const isDraggingRef = useRef<boolean>(false);

  const [activeTask, setActiveTask] = useState<KanbanTask | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("CONNECTING");
  const [fallbackUser, setFallbackUser] = useState<PresenceUser | null>(null);
  const [remoteActivity, setRemoteActivity] = useState<KanbanActivity | null>(
    null
  );
  const [quickTitle, setQuickTitle] = useState<string>("");
  const [isQuickAdding, setIsQuickAdding] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [isPending, startTransition] = useTransition();

  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);
  const lastBroadcastAtRef = useRef<number>(0);

  useEffect(() => {
    if (currentUser) return;
    let cancelled = false;
    const supabase = createClient();

    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (cancelled || !user) return;
      const metaName =
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : undefined;
      const metaAvatar =
        typeof user.user_metadata?.avatar_url === "string"
          ? user.user_metadata.avatar_url
          : null;

      setFallbackUser({
        id: user.id,
        name: metaName || user.email || "Explorer",
        avatar: metaAvatar,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const resolvedUser = currentUser ?? fallbackUser;
  const onlineUsers = useRealtimePresence("kanban-room", resolvedUser);

  // Ephemeral Broadcast channel 'kanban-activity' (self: false)
  useEffect(() => {
    const supabase = createClient();
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const broadcastChannel = supabase.channel("kanban-activity", {
      config: { broadcast: { self: false } },
    });

    broadcastChannelRef.current = broadcastChannel;

    broadcastChannel
      .on("broadcast", { event: "activity" }, ({ payload }) => {
        if (
          payload &&
          typeof payload === "object" &&
          "user" in payload &&
          "message" in payload
        ) {
          setRemoteActivity({
            user: String(payload.user),
            message: String(payload.message),
          });
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            setRemoteActivity(null);
          }, 3000);
        }
      })
      .subscribe();

    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      broadcastChannelRef.current = null;
      supabase.removeChannel(broadcastChannel);
    };
  }, []);

  const sendActivityBroadcast = (message: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastBroadcastAtRef.current < 800) {
      return;
    }
    if (!force) {
      lastBroadcastAtRef.current = now;
    }

    void broadcastChannelRef.current?.send({
      type: "broadcast",
      event: "activity",
      payload: {
        user: resolvedUser?.name || "Rekan Tim",
        message,
      },
    });
  };

  const handleQuickAddSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (trimmed.length < 3) {
      setSyncError("Judul tugas minimal 3 karakter.");
      return;
    }

    setSyncError(null);
    setIsQuickAdding(true);

    try {
      const res = await createTaskWithMediaAction({ title: trimmed });
      if (!res.success) {
        setSyncError(res.error);
        return;
      }
      setQuickTitle("");
      router.refresh();
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Gagal menambahkan tugas cepat."
      );
    } finally {
      setIsQuickAdding(false);
    }
  };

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

  // Catch-up re-fetch saat perangkat kembali online
  useEffect(() => {
    const handleOnline = () => {
      router.refresh();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [router]);

  // Sinkronisasi CDC Realtime lintas tab / klien
  useRealtimeTasks({
    onInsert: (incoming) => {
      if (isDraggingRef.current) return;
      const normalized = normalizeIncomingTask(incoming);
      const current = tasksRef.current;
      const exists = current.some((t) => t.id === normalized.id);
      const next = exists
        ? current.map((t) =>
            t.id === normalized.id ? { ...t, ...normalized } : t
          )
        : [...current, normalized];
      commitLocalTasks(next);
    },
    onUpdate: (incoming) => {
      if (isDraggingRef.current) return;
      const normalized = normalizeIncomingTask(incoming);
      commitLocalTasks(
        tasksRef.current.map((t) =>
          t.id === normalized.id ? { ...t, ...normalized } : t
        )
      );
    },
    onDelete: (deletedId) => {
      if (isDraggingRef.current) return;
      commitLocalTasks(tasksRef.current.filter((t) => t.id !== deletedId));
    },
    onStatusChange: (status) => {
      setRealtimeStatus(status);
    },
  });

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

    sendActivityBroadcast("sedang memindahkan kartu...", true);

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

  const isSubscribed = realtimeStatus === "SUBSCRIBED";
  const isReconnecting =
    realtimeStatus === "CLOSED" || realtimeStatus === "CHANNEL_ERROR";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge
            variant="outline"
            role="status"
            aria-live="polite"
            className={cn(
              "gap-1.5 px-3 py-1 text-xs font-semibold transition-colors",
              isSubscribed
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : isReconnecting
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300"
            )}
          >
            {isReconnecting ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Radio
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  isSubscribed && "animate-pulse text-emerald-500"
                )}
                aria-hidden="true"
              />
            )}
            <span>
              {isSubscribed
                ? "Realtime Sync: Connected ⚡"
                : isReconnecting
                  ? "Reconnecting..."
                  : "Connecting..."}
            </span>
          </Badge>

          <KanbanPresenceBar users={onlineUsers} />
        </div>

        {isPending && (
          <div
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
            <span>Menyimpan perubahan urutan…</span>
          </div>
        )}
      </div>

      {syncError && (
        <Alert variant="destructive" role="alert" aria-live="assertive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Gagal Menyinkronkan Papan Kanban</AlertTitle>
          <AlertDescription>{syncError}</AlertDescription>
        </Alert>
      )}

      {/* Bar Tambah Tugas Cepat (Ephemeral Broadcast saat mengetik) */}
      <form
        onSubmit={handleQuickAddSubmit}
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-2xs sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => {
            setQuickTitle(e.target.value);
            sendActivityBroadcast("sedang mengetik tugas baru...");
          }}
          onFocus={() => {
            sendActivityBroadcast("sedang mengetik tugas baru...");
          }}
          disabled={isQuickAdding}
          placeholder="+ Tambah tugas cepat ke Belum Dikerjakan..."
          aria-label="Tambah tugas cepat ke Belum Dikerjakan"
          className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isQuickAdding}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          {isQuickAdding ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Menambahkan...</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah</span>
            </>
          )}
        </button>
      </form>

      <KanbanTypingIndicator activity={remoteActivity} />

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
