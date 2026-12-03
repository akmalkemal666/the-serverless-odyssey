"use client";

import { useEffect, useRef } from "react";
import type { KanbanTask } from "@/types/kanban";
import { createClient } from "@/utils/supabase/client";

export type RealtimeStatus =
  | "CONNECTING"
  | "SUBSCRIBED"
  | "CLOSED"
  | "CHANNEL_ERROR";

export interface UseRealtimeTasksOptions {
  onInsert: (task: KanbanTask) => void;
  onUpdate: (task: KanbanTask) => void;
  onDelete: (taskId: string) => void;
  onStatusChange?: (status: RealtimeStatus) => void;
}

export function useRealtimeTasks({
  onInsert,
  onUpdate,
  onDelete,
  onStatusChange,
}: UseRealtimeTasksOptions) {
  const onInsertRef = useRef(onInsert);
  const onUpdateRef = useRef(onUpdate);
  const onDeleteRef = useRef(onDelete);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    onInsertRef.current = onInsert;
    onUpdateRef.current = onUpdate;
    onDeleteRef.current = onDelete;
    onStatusRef.current = onStatusChange;
  }, [onInsert, onUpdate, onDelete, onStatusChange]);

  useEffect(() => {
    const supabase = createClient();
    onStatusRef.current?.("CONNECTING");

    const channel = supabase
      .channel("tasks-cdc-sync")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "tasks" },
        (payload) => {
          onInsertRef.current(payload.new as KanbanTask);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tasks" },
        (payload) => {
          onUpdateRef.current(payload.new as KanbanTask);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "tasks" },
        (payload) => {
          const oldRow = payload.old as { id?: string } | null;
          if (oldRow?.id) {
            onDeleteRef.current(oldRow.id);
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          onStatusRef.current?.("SUBSCRIBED");
        } else if (status === "CLOSED") {
          onStatusRef.current?.("CLOSED");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          onStatusRef.current?.("CHANNEL_ERROR");
        } else {
          onStatusRef.current?.("CONNECTING");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
}

