"use client";

export interface KanbanActivity {
  user: string;
  message: string;
}

export interface KanbanTypingIndicatorProps {
  activity: KanbanActivity | null;
}

export function KanbanTypingIndicator({
  activity,
}: KanbanTypingIndicatorProps) {
  if (!activity) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-700 shadow-2xs transition-all dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200"
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500 dark:bg-indigo-400" />
      </span>
      <span>
        <strong className="font-semibold">{activity.user}</strong>{" "}
        {activity.message}
      </span>
    </div>
  );
}

