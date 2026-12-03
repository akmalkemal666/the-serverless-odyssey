export type KanbanStatus = "todo" | "in_progress" | "done";

export interface KanbanTask {
  id: string;
  title: string;
  description?: string | null;
  status: KanbanStatus;
  position: number;
  user_id?: string | null;
  created_at?: string;
}

export interface KanbanColumn {
  id: KanbanStatus;
  title: string;
}

export const KANBAN_COLUMNS: KanbanColumn[] = [
  { id: "todo", title: "Belum Dikerjakan" },
  { id: "in_progress", title: "Sedang Dikerjakan" },
  { id: "done", title: "Selesai" },
];

