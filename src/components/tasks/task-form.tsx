"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createTaskAction } from "@/actions/tasks";
import type { ActionState } from "@/lib/schemas";
import { createClient } from "@/utils/supabase/client";
import { MediaUploadWidget } from "@/components/media/media-upload-widget";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ClipboardList,
  Flame,
  Layers,
  Feather,
} from "lucide-react";

/* ─── Priority Option Config ──────────────────────────────────── */

const PRIORITY_OPTIONS = [
  {
    value: "low" as const,
    label: "Rendah",
    icon: Feather,
    colorClass:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 data-[selected=true]:border-emerald-500 data-[selected=true]:bg-emerald-500/20 data-[selected=true]:ring-2 data-[selected=true]:ring-emerald-500/30",
    description: "Tidak mendesak",
  },
  {
    value: "medium" as const,
    label: "Sedang",
    icon: Layers,
    colorClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 data-[selected=true]:border-amber-500 data-[selected=true]:bg-amber-500/20 data-[selected=true]:ring-2 data-[selected=true]:ring-amber-500/30",
    description: "Prioritas standar",
  },
  {
    value: "high" as const,
    label: "Tinggi",
    icon: Flame,
    colorClass:
      "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 data-[selected=true]:border-rose-500 data-[selected=true]:bg-rose-500/20 data-[selected=true]:ring-2 data-[selected=true]:ring-rose-500/30",
    description: "Segera ditangani",
  },
];

/* ─── Field Error Helper ──────────────────────────────────────── */

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages || messages.length === 0) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-center gap-1 text-xs text-destructive">
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{messages[0]}</span>
    </p>
  );
}

/* ─── Submit Button with useTransition status ─────────────────── */

function SubmitButton({ isPending }: { isPending: boolean }) {
  return (
    <Button
      id="create-task-submit"
      type="submit"
      disabled={isPending}
      className="w-full gap-2 font-semibold"
      size="default"
      aria-disabled={isPending}
    >
      {isPending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Menyimpan…</span>
        </>
      ) : (
        <>
          <ClipboardList className="h-4 w-4" aria-hidden="true" />
          <span>Buat Tugas</span>
        </>
      )}
    </Button>
  );
}

/* ─── TaskForm Component ───────────────────────────────────────── */

const initialState: ActionState | null = null;

interface TaskFormProps {
  /** Project ID opsional — jika tidak diisi, auto-resolve via Server Action */
  defaultProjectId?: string;
}

export function TaskForm({ defaultProjectId }: TaskFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);
  const userNameRef = useRef<string>("Rekan Tim");
  const lastTypingSentRef = useRef<number>(0);
  const [imagePublicId, setImagePublicId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (cancelled || !user) return;
      const metaName =
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : undefined;
      userNameRef.current = metaName || user.email || "Rekan Tim";
    });

    const channel = supabase.channel("kanban-activity", {
      config: { broadcast: { self: false } },
    });
    broadcastChannelRef.current = channel;
    channel.subscribe();

    return () => {
      cancelled = true;
      broadcastChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, []);

  const broadcastTypingActivity = () => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 800) {
      return;
    }
    lastTypingSentRef.current = now;

    void broadcastChannelRef.current?.send({
      type: "broadcast",
      event: "activity",
      payload: {
        user: userNameRef.current,
        message: "sedang mengetik tugas baru di /tasks...",
      },
    });
  };

  const [state, formAction, isPending] = useActionState(
    async (prevState: ActionState | null, formData: FormData) => {
      const result = await createTaskAction(prevState, formData);
      if (result.status === "success") {
        setImagePublicId(null);
        setPreviewUrl(null);
        formRef.current?.reset();
        router.refresh();
      }
      return result;
    },
    initialState
  );

  // useTransition untuk additional optimistic feedback
  const [, startTransition] = useTransition();

  const fieldErrors =
    state?.status === "error" ? state.fieldErrors : undefined;

  const handleSubmit = (formData: FormData) => {
    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <Card className="relative overflow-hidden border-border bg-card shadow-sm">
      {/* Decorative gradient blob */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl"
      />

      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold text-foreground">
              Buat Tugas Baru
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Isi detail tugas dan tetapkan prioritasnya.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* ── Success Alert ── */}
        {state?.status === "success" && (
          <Alert
            variant="default"
            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 className="h-4 w-4 !text-emerald-600 dark:!text-emerald-400" />
            <AlertTitle className="font-semibold">Berhasil Disimpan!</AlertTitle>
            <AlertDescription className="text-xs">{state.message}</AlertDescription>
          </Alert>
        )}

        {/* ── Error Banner ── */}
        {state?.status === "error" && !state.fieldErrors && (
          <Alert variant="destructive" role="alert" aria-live="assertive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Terjadi Kesalahan</AlertTitle>
            <AlertDescription className="text-xs">{state.message}</AlertDescription>
          </Alert>
        )}

        <form
          ref={formRef}
          id="create-task-form"
          action={handleSubmit}
          className="space-y-5"
          noValidate
        >
          {/* Hidden: project_id (opsional, auto-resolve di server) */}
          {defaultProjectId && (
            <input type="hidden" name="project_id" value={defaultProjectId} />
          )}
          {/* Hidden: image_public_id (dari Cloudinary MediaUploadWidget) */}
          <input
            type="hidden"
            name="image_public_id"
            value={imagePublicId ?? ""}
          />

          {/* ── Title Field ── */}
          <div className="space-y-1.5">
            <Label
              htmlFor="task-title"
              className="text-sm font-medium text-foreground"
            >
              Judul Tugas{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="task-title"
              name="title"
              type="text"
              placeholder="cth. Konfigurasi Supabase Auth dengan Google OAuth"
              autoComplete="off"
              aria-required="true"
              aria-describedby={fieldErrors?.title ? "task-title-error" : undefined}
              onChange={broadcastTypingActivity}
              onFocus={broadcastTypingActivity}
              className={cn(
                "transition-shadow focus-visible:ring-primary",
                fieldErrors?.title && "border-destructive focus-visible:ring-destructive"
              )}
            />
            <div id="task-title-error">
              <FieldError messages={fieldErrors?.title} />
            </div>
          </div>

          {/* ── Priority Field ── */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">
              Prioritas{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </Label>
            <div
              role="group"
              aria-label="Pilih prioritas tugas"
              aria-describedby={fieldErrors?.priority ? "task-priority-error" : undefined}
              className="grid grid-cols-3 gap-2"
            >
              {PRIORITY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <label
                    key={opt.value}
                    htmlFor={`priority-${opt.value}`}
                    data-priority-label
                    data-selected={opt.value === "medium" ? "true" : "false"}
                    className={cn(
                      "group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-3 text-center transition-all duration-150",
                      "hover:scale-[1.02]",
                      opt.colorClass
                    )}
                  >
                    <input
                      type="radio"
                      id={`priority-${opt.value}`}
                      name="priority"
                      value={opt.value}
                      className="sr-only"
                      defaultChecked={opt.value === "medium"}
                      onChange={(e) => {
                        const labels = document.querySelectorAll<HTMLLabelElement>(
                          "[data-priority-label]"
                        );
                        labels.forEach((l) => l.setAttribute("data-selected", "false"));
                        if (e.currentTarget.checked) {
                          e.currentTarget
                            .closest("label")
                            ?.setAttribute("data-selected", "true");
                        }
                      }}
                      ref={(el) => {
                        if (el?.checked) {
                          el.closest("label")?.setAttribute("data-selected", "true");
                        }
                      }}
                    />
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span className="text-xs font-semibold leading-none">{opt.label}</span>
                    <span className="hidden text-[10px] opacity-70 sm:block">
                      {opt.description}
                    </span>
                  </label>
                );
              })}
            </div>
            <div id="task-priority-error">
              <FieldError messages={fieldErrors?.priority} />
            </div>
          </div>

          {/* ── Description Field ── */}
          <div className="space-y-1.5">
            <Label
              htmlFor="task-description"
              className="text-sm font-medium text-foreground"
            >
              Deskripsi{" "}
              <span className="text-xs font-normal text-muted-foreground">
                (opsional)
              </span>
            </Label>
            <Textarea
              id="task-description"
              name="description"
              rows={2}
              placeholder="Tambahkan catatan atau detail singkat tugas..."
              aria-describedby={
                fieldErrors?.description ? "task-description-error" : undefined
              }
            />
            <div id="task-description-error">
              <FieldError messages={fieldErrors?.description} />
            </div>
          </div>

          {/* ── Media Attachment Field ── */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium text-foreground">
              Lampiran Gambar{" "}
              <span className="text-xs font-normal text-muted-foreground">
                (opsional)
              </span>
            </Label>
            <MediaUploadWidget
              currentPublicId={imagePublicId}
              currentPreviewUrl={previewUrl}
              onUploadSuccess={(publicId, secureUrl) => {
                setImagePublicId(publicId);
                setPreviewUrl(secureUrl);
              }}
              onRemove={() => {
                setImagePublicId(null);
                setPreviewUrl(null);
              }}
            />
          </div>

          {/* ── Status Field (hidden default 'todo') ── */}
          <input type="hidden" name="status" value="todo" />

          {/* ── Submit Button ── */}
          <SubmitButton isPending={isPending} />
        </form>
      </CardContent>
    </Card>
  );
}

/* ─── Backward-compat alias ──────────────────────────────────── */
/** @deprecated Gunakan TaskForm */
export { TaskForm as CreateTaskForm };

/* ─── Badge helpers (diekspor agar bisa dipakai di page.tsx) ── */

export const PRIORITY_BADGE_CLASS: Record<string, string> = {
  low: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  medium: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  high: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
};

export const PRIORITY_LABEL: Record<string, string> = {
  low: "Rendah",
  medium: "Sedang",
  high: "Tinggi",
};

export const STATUS_BADGE_CLASS: Record<string, string> = {
  todo: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
  done: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
};

export const STATUS_LABEL: Record<string, string> = {
  todo: "Akan Dikerjakan",
  in_progress: "Sedang Berjalan",
  done: "Selesai",
};

/**
 * PriorityBadge — standalone badge component untuk dipakai di tabel tasks
 */
export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("text-xs font-medium", PRIORITY_BADGE_CLASS[priority] ?? "")}
    >
      {PRIORITY_LABEL[priority] ?? priority}
    </Badge>
  );
}

/**
 * StatusBadge — standalone badge component untuk dipakai di tabel tasks
 */
export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("text-xs font-medium", STATUS_BADGE_CLASS[status] ?? "")}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}
