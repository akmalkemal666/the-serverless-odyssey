"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

export interface PresenceUser {
  id: string;
  name: string;
  avatar?: string | null;
  onlineAt?: string;
}

export function useRealtimePresence(
  roomName: string,
  currentUser: PresenceUser | null
): PresenceUser[] {
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);

  const userId = currentUser?.id ?? null;
  const userName = currentUser?.name ?? "";
  const userAvatar = currentUser?.avatar ?? null;

  useEffect(() => {
    if (!userId) return;

    const supabase = createClient();
    const channel = supabase.channel(roomName, {
      config: {
        presence: {
          key: userId,
        },
      },
    });

    const syncPresenceState = () => {
      const state = channel.presenceState<PresenceUser>();
      const uniqueById = new Map<string, PresenceUser>();

      for (const [presenceKey, presences] of Object.entries(state)) {
        for (const entry of presences) {
          const id = entry.id || presenceKey;
          if (!uniqueById.has(id)) {
            uniqueById.set(id, {
              id,
              name: entry.name || "Explorer",
              avatar: entry.avatar ?? null,
              onlineAt: entry.onlineAt,
            });
          }
        }
      }

      setOnlineUsers(Array.from(uniqueById.values()));
    };

    channel
      .on("presence", { event: "sync" }, syncPresenceState)
      .on("presence", { event: "join" }, syncPresenceState)
      .on("presence", { event: "leave" }, syncPresenceState)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            id: userId,
            name: userName,
            avatar: userAvatar,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomName, userId, userName, userAvatar]);

  return userId ? onlineUsers : [];
}

