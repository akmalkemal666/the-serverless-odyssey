"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { ReorderPayloadSchema } from "@/lib/schemas/kanban";

export type ReorderTasksResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Server Action untuk menyimpan perubahan urutan & status kartu Kanban secara atomik
 * melalui RPC `reorder_kanban_tasks`.
 */
export async function reorderTasksAction(
  rawPayload: unknown
): Promise<ReorderTasksResult> {
  const parseResult = ReorderPayloadSchema.safeParse(rawPayload);
  if (!parseResult.success) {
    return { success: false, error: "Payload tidak valid" };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Sesi login tidak ditemukan. Silakan login terlebih dahulu.",
      };
    }

    const { data: updatedCount, error } = await supabase.rpc(
      "reorder_kanban_tasks",
      { payload: parseResult.data }
    );

    if (error) {
      console.error("[reorderTasksAction] RPC error:", error);
      return { success: false, error: error.message };
    }

    if (typeof updatedCount === "number" && updatedCount === 0) {
      return {
        success: false,
        error:
          "Database tidak memperbarui baris tugas (0 rows updated). Jalankan ulang migrasi 04_kanban_reorder_rpc.sql atau cek kepemilikan user_id.",
      };
    }

    revalidatePath("/tasks/kanban");
    revalidatePath("/tasks");

    return { success: true };
  } catch (err) {
    console.error("[reorderTasksAction] Unexpected error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan tak terduga saat menyimpan urutan Kanban.";
    return { success: false, error: message };
  }
}

