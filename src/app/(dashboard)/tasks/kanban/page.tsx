import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LayoutGrid, PlusCircle } from "lucide-react";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { Badge } from "@/components/ui/badge";
import {
  KANBAN_COLUMNS,
  type KanbanStatus,
  type KanbanTask,
} from "@/types/kanban";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Papan Kanban Tugas",
  description:
    "Kelola status dan prioritas tugas secara visual dengan drag-and-drop.",
};

function normalizeStatus(status: string | null | undefined): KanbanStatus {
  if (status === "in_progress") return "in_progress";
  if (status === "done" || status === "completed") return "done";
  return "todo";
}

export default async function KanbanPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/tasks/kanban");
  }

  const [{ data: profile }, { data: rawTasks, error }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("tasks")
      .select("id, title, description, status, position, user_id, created_at")
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const currentUser = {
    id: user.id,
    name: profile?.full_name || user.email || "Explorer",
    avatar: profile?.avatar_url ?? null,
  };

  const tasks: KanbanTask[] = (rawTasks ?? []).map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: normalizeStatus(task.status),
    position: typeof task.position === "number" ? task.position : 0,
    user_id: task.user_id,
    created_at: task.created_at,
  }));

  const todoCount = tasks.filter((t) => t.status === "todo").length;
  const inProgressCount = tasks.filter((t) => t.status === "in_progress").length;
  const doneCount = tasks.filter((t) => t.status === "done").length;

  return (
    <div className="space-y-6">
      <header className="space-y-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <LayoutGrid className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Papan Kanban Tugas
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Seret dan jatuhkan kartu tugas antar kolom untuk memperbarui status dan urutan secara real-time.
            </p>
          </div>

          <Link
            href="/tasks"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke List View</span>
          </Link>
        </div>

        {/* 3 Badge Ringkasan Metrik Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge
            variant="outline"
            className="gap-1.5 border-slate-500/30 bg-slate-500/10 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            <span className="h-2 w-2 rounded-full bg-slate-500" aria-hidden="true" />
            Belum Dikerjakan: {todoCount}
          </Badge>
          <Badge
            variant="outline"
            className="gap-1.5 border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
          >
            <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
            Sedang Dikerjakan: {inProgressCount}
          </Badge>
          <Badge
            variant="outline"
            className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Selesai: {doneCount}
          </Badge>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Gagal memuat data tugas: {error.message}
        </div>
      )}

      <div
        role="note"
        className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-2.5 text-xs font-medium text-indigo-800 dark:border-indigo-400/25 dark:bg-indigo-500/10 dark:text-indigo-200"
      >
        💡 Tips Uji Kolaborasi: Buka halaman ini di 2 jendela berdampingan (Normal &amp; Incognito) untuk melihat sinkronisasi &lt; 50ms secara langsung.
      </div>

      {tasks.length === 0 && !error && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-10 text-center">
          <p className="text-sm font-semibold text-foreground">
            Belum ada tugas di Papan Kanban Anda
          </p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            Tambahkan tugas pertama Anda melalui halaman Daftar Tugas agar kartu mulai muncul dan siap diatur di papan Kanban.
          </p>
          <Link
            href="/tasks"
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Tugas Pertama</span>
          </Link>
        </div>
      )}

      <KanbanBoard
        initialTasks={tasks}
        columns={KANBAN_COLUMNS}
        currentUser={currentUser}
      />
    </div>
  );
}
