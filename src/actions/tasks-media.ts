"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { v2 as cloudinary } from "cloudinary";
import type { Database } from "@/types/database.types";
import { createClient } from "@/utils/supabase/server";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export interface TaskMediaMutationData {
  id: string;
  image_public_id: string | null;
}

export type TaskMediaActionResult<T = undefined> =
  | (T extends undefined
      ? { success: true }
      : { success: true; data: T })
  | { success: false; error: string };

/**
 * Mencari project_id target untuk tugas baru.
 * Urutan fallback: user_id -> profile_id -> proyek apa saja -> buat profil + proyek default.
 */
async function resolveTargetProjectId(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<string | null> {
  // 1. Cari proyek berdasarkan user_id
  const byUser = await supabase
    .from("projects")
    .select("id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (!byUser.error && byUser.data?.id) {
    return byUser.data.id;
  }

  // 2. Fallback: cari proyek berdasarkan profile_id
  const byProfile = await supabase
    .from("projects")
    .select("id")
    .eq("profile_id", userId)
    .limit(1)
    .maybeSingle();

  if (!byProfile.error && byProfile.data?.id) {
    return byProfile.data.id;
  }

  // 3. Fallback: ambil proyek pertama yang tersedia
  const anyProject = await supabase
    .from("projects")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (!anyProject.error && anyProject.data?.id) {
    return anyProject.data.id;
  }

  // 4. Jika tabel projects kosong, pastikan profil user ada lalu buat proyek default
  await supabase
    .from("profiles")
    .upsert({ id: userId }, { onConflict: "id", ignoreDuplicates: true });

  const { data: createdProject, error: createError } = await supabase
    .from("projects")
    .insert({
      user_id: userId,
      title: "Proyek Utama (General)",
      description:
        "Proyek default yang dibuat otomatis untuk menampung tugas Anda.",
    })
    .select("id")
    .single();

  if (createError || !createdProject?.id) {
    console.error("[resolveTargetProjectId] Gagal membuat proyek default:", createError);
    return null;
  }

  return createdProject.id;
}

export async function createTaskWithMediaAction(payload: {
  title: string;
  description?: string;
  imagePublicId?: string | null;
}): Promise<TaskMediaActionResult<TaskMediaMutationData>> {
  const trimmedTitle = payload.title?.trim() ?? "";
  if (trimmedTitle.length < 3) {
    return {
      success: false,
      error: "Judul tugas minimal 3 karakter.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const projectId = await resolveTargetProjectId(supabase, user.id);

  const insertPayload = {
    title: trimmedTitle,
    description: payload.description?.trim() || null,
    status: "todo" as const,
    user_id: user.id,
    image_public_id: payload.imagePublicId || null,
    ...(projectId ? { project_id: projectId } : {}),
  };

  const { data, error } = await supabase
    .from("tasks")
    .insert(insertPayload)
    .select("id, image_public_id")
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Gagal menyimpan tugas baru.",
    };
  }

  revalidatePath("/tasks");
  revalidatePath("/tasks/kanban");

  return { success: true, data };
}

export async function attachTaskMediaAction(
  taskId: string,
  imagePublicId: string
): Promise<TaskMediaActionResult<TaskMediaMutationData>> {
  if (!taskId.trim() || !imagePublicId.trim()) {
    return {
      success: false,
      error: "ID tugas dan public ID gambar wajib diisi.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role ?? "member";

  const { data: existingTask, error: fetchError } = await supabase
    .from("tasks")
    .select("id, user_id")
    .eq("id", taskId)
    .maybeSingle();

  if (fetchError) {
    return { success: false, error: fetchError.message };
  }

  if (!existingTask) {
    return { success: false, error: "Tugas tidak ditemukan." };
  }

  const isAuthorized =
    role === "admin" ||
    existingTask.user_id === user.id ||
    existingTask.user_id === null;

  if (!isAuthorized) {
    return { success: false, error: "Akses ditolak" };
  }

  const { data, error } = await supabase
    .from("tasks")
    .update({ image_public_id: imagePublicId.trim() })
    .eq("id", taskId)
    .select("id, image_public_id")
    .maybeSingle();

  if (error) {
    return { success: false, error: error.message };
  }

  if (!data) {
    return {
      success: false,
      error:
        "Gagal melampirkan media: 0 baris diperbarui (periksa RLS atau kepemilikan tugas).",
    };
  }

  revalidatePath("/tasks");
  revalidatePath("/tasks/kanban");

  return { success: true, data };
}

export async function deleteTaskWithMediaAction(
  taskId: string
): Promise<TaskMediaActionResult> {
  if (!taskId.trim()) {
    return { success: false, error: "ID tugas tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role ?? "member";

  const { data: task, error: fetchError } = await supabase
    .from("tasks")
    .select("image_public_id, user_id")
    .eq("id", taskId)
    .maybeSingle();

  if (fetchError) {
    return { success: false, error: fetchError.message };
  }

  if (!task) {
    return { success: false, error: "Tugas tidak ditemukan." };
  }

  const canDelete =
    role === "admin" || task.user_id === user.id || task.user_id === null;

  if (!canDelete) {
    return { success: false, error: "Akses ditolak" };
  }

  if (task.image_public_id && process.env.CLOUDINARY_API_SECRET) {
    try {
      await cloudinary.uploader.destroy(task.image_public_id);
    } catch (cloudErr) {
      console.error(
        "[deleteTaskWithMediaAction] Gagal menghapus aset Cloudinary:",
        cloudErr
      );
    }
  }

  const { error: deleteError } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId);

  if (deleteError) {
    return { success: false, error: deleteError.message };
  }

  revalidatePath("/tasks");
  revalidatePath("/tasks/kanban");

  return { success: true };
}

