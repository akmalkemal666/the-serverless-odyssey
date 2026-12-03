"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ImagePlus,
  Loader2,
  ToggleLeft,
  Trash2,
} from "lucide-react";
import { toggleTaskStatusAction } from "@/actions/tasks";
import {
  attachTaskMediaAction,
  deleteTaskWithMediaAction,
} from "@/actions/tasks-media";
import { MediaUploadWidget } from "@/components/media/media-upload-widget";
import { PriorityBadge, StatusBadge } from "@/components/tasks/task-form";
import { TaskCardMedia } from "@/components/tasks/task-card-media";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export interface TaskListItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  user_id: string | null;
  image_public_id?: string | null;
  created_at: string;
}

interface TaskListClientProps {
  tasks: TaskListItem[];
  currentUserId: string;
  isAdmin: boolean;
}

function TaskCardItem({
  task,
  currentUserId,
  isAdmin,
  onActionError,
}: {
  task: TaskListItem;
  currentUserId: string;
  isAdmin: boolean;
  onActionError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [showMediaUploader, setShowMediaUploader] = useState(false);
  const [isPending, startTransition] = useTransition();

  const isOwner = task.user_id === currentUserId;
  const canManageMedia = isAdmin || isOwner || task.user_id === null;
  const canDelete = isAdmin || isOwner || task.user_id === null;

  const handleToggleStatus = () => {
    onActionError(null);
    startTransition(async () => {
      const res = await toggleTaskStatusAction(task.id, task.status);
      if (res.status === "error") {
        onActionError(res.message);
        return;
      }
      router.refresh();
    });
  };

  const handleDelete = () => {
    onActionError(null);
    startTransition(async () => {
      const res = await deleteTaskWithMediaAction(task.id);
      if (!res.success) {
        onActionError(res.error);
        return;
      }
      router.refresh();
    });
  };

  const handleAttachMedia = (publicId: string) => {
    onActionError(null);
    startTransition(async () => {
      const res = await attachTaskMediaAction(task.id, publicId);
      if (!res.success) {
        onActionError(res.error);
        return;
      }
      setShowMediaUploader(false);
      router.refresh();
    });
  };

  return (
    <article className="space-y-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-border/80">
      <TaskCardMedia publicId={task.image_public_id} title={task.title} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={
                task.status === "done"
                  ? "text-sm font-semibold line-through text-muted-foreground"
                  : "text-sm font-semibold text-foreground"
              }
            >
              {task.title}
            </h3>
            {!isOwner && isAdmin && (
              <span className="text-[10px] text-muted-foreground">
                (bukan milik Anda)
              </span>
            )}
          </div>

          {task.description && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {task.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canManageMedia && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => setShowMediaUploader((prev) => !prev)}
              className="h-8 gap-1.5 text-xs"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lampirkan / Ganti Foto</span>
            </Button>
          )}

          {isOwner && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isPending}
              onClick={handleToggleStatus}
              className="h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-primary"
              aria-label={
                task.status === "done"
                  ? "Tandai belum selesai"
                  : "Tandai selesai"
              }
              title={
                task.status === "done"
                  ? "Kembalikan ke todo"
                  : "Tandai sebagai done"
              }
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ToggleLeft className="h-3.5 w-3.5" />
              )}
            </Button>
          )}

          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isPending}
              onClick={handleDelete}
              className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              aria-label="Hapus tugas beserta media"
              title={isAdmin ? "Hapus (Admin)" : "Hapus tugas Anda"}
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          )}
        </div>
      </div>

      {showMediaUploader && canManageMedia && (
        <div className="border-t border-border pt-3">
          <MediaUploadWidget
            currentPublicId={task.image_public_id}
            onUploadSuccess={(publicId) => {
              handleAttachMedia(publicId);
            }}
          />
        </div>
      )}
    </article>
  );
}

export function TaskListClient({
  tasks,
  currentUserId,
  isAdmin,
}: TaskListClientProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  return (
    <div className="space-y-3 p-4">
      {actionError && (
        <Alert variant="destructive" role="alert" aria-live="assertive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">{actionError}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3">
        {tasks.map((task) => (
          <TaskCardItem
            key={task.id}
            task={task}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onActionError={setActionError}
          />
        ))}
      </div>
    </div>
  );
}

