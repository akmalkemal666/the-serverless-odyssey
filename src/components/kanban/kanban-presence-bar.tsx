"use client";

import Image from "next/image";
import type { PresenceUser } from "@/hooks/use-realtime-presence";

export interface KanbanPresenceBarProps {
  users: PresenceUser[];
}

const MAX_VISIBLE_AVATARS = 5;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function KanbanPresenceBar({ users }: KanbanPresenceBarProps) {
  const visibleUsers = users.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = Math.max(0, users.length - MAX_VISIBLE_AVATARS);
  const overflowNames = users
    .slice(MAX_VISIBLE_AVATARS)
    .map((u) => u.name)
    .join(", ");

  return (
    <div
      aria-label={`${users.length} pengguna sedang online`}
      className="inline-flex items-center gap-3 rounded-full border border-border bg-card px-3 py-1.5 shadow-2xs"
    >
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        <span className="text-xs font-medium text-foreground tabular-nums">
          {users.length} Online
        </span>
      </div>

      {visibleUsers.length > 0 && (
        <div className="flex items-center -space-x-2">
          {visibleUsers.map((user) => (
            <div
              key={user.id}
              title={user.name}
              className="group relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-indigo-500/15 text-[10px] font-semibold text-indigo-700 ring-1 ring-border transition-transform hover:z-10 hover:scale-110 dark:bg-indigo-500/25 dark:text-indigo-200"
            >
              {user.avatar ? (
                <Image
                  src={user.avatar}
                  alt={user.name}
                  width={28}
                  height={28}
                  unoptimized
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <span>{getInitials(user.name)}</span>
              )}

              <span
                role="tooltip"
                className="pointer-events-none absolute -bottom-8 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-0.5 text-[11px] font-medium text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100"
              >
                {user.name}
              </span>
            </div>
          ))}

          {overflowCount > 0 && (
            <div
              title={overflowNames}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-semibold text-muted-foreground ring-1 ring-border"
            >
              +{overflowCount}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

