-- =============================================================================
-- Migration: 06_realtime_publications.sql
-- Tujuan   : Mengaktifkan Supabase Realtime Change Data Capture (CDC) pada
--            tabel public.tasks secara idempoten, mengatur REPLICA IDENTITY FULL,
--            serta menyelaraskan kebijakan RLS sementara untuk authenticated user
--            agar fitur /tasks, /tasks/kanban, dan media upload berjalan lancar
--            sebelum pengetatan keamanan penuh di Modul 12.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Publikasi CDC Supabase Realtime (Idempoten)
--    Supabase Realtime membaca Write-Ahead Log (WAL) PostgreSQL melalui
--    publication 'supabase_realtime'. Pengecekan pg_publication_tables mencegah
--    ERROR 42710 (duplicate_object) apabila migrasi dijalankan berulang kali.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. REPLICA IDENTITY FULL
--    Secara default PostgreSQL hanya mencatat primary key pada payload.old
--    ketika event UPDATE/DELETE terjadi di WAL. REPLICA IDENTITY FULL memastikan
--    seluruh kolom baris lama tersedia di payload.old untuk filter & sinkronisasi
--    client-side CDC (mis. mendeteksi status/user_id sebelumnya saat DELETE/UPDATE).
-- -----------------------------------------------------------------------------
ALTER TABLE public.tasks REPLICA IDENTITY FULL;

-- -----------------------------------------------------------------------------
-- 3. RLS & Kebijakan Sementara Authenticated User (Pra-Modul 12)
--    Catatan CDC: Supabase Realtime memfilter broadcast event INSERT/UPDATE/DELETE
--    berdasarkan kebijakan SELECT RLS milik subscriber yang terautentikasi.
-- -----------------------------------------------------------------------------
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tasks_select_policy" ON public.tasks;
DROP POLICY IF EXISTS "tasks_insert_policy" ON public.tasks;
DROP POLICY IF EXISTS "tasks_update_policy" ON public.tasks;
DROP POLICY IF EXISTS "tasks_delete_policy" ON public.tasks;

-- SELECT: pemilik user_id, baris legacy (user_id IS NULL), atau admin
CREATE POLICY "tasks_select_policy"
  ON public.tasks
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- INSERT: user terautentikasi (pemilik user_id, legacy NULL, atau admin)
CREATE POLICY "tasks_insert_policy"
  ON public.tasks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- UPDATE: pemilik user_id, baris legacy (user_id IS NULL), atau admin
-- Mendukung Kanban drag-and-drop dan lampiran media (attachTaskMediaAction)
CREATE POLICY "tasks_update_policy"
  ON public.tasks
  FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- DELETE: pemilik user_id, baris legacy (user_id IS NULL), atau admin
CREATE POLICY "tasks_delete_policy"
  ON public.tasks
  FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Query Verifikasi CDC Publication (jalankan manual di SQL Editor bila perlu)
-- -----------------------------------------------------------------------------
-- SELECT
--   pubname,
--   schemaname,
--   tablename
-- FROM pg_publication_tables
-- WHERE pubname = 'supabase_realtime'
--   AND schemaname = 'public'
--   AND tablename = 'tasks';
--
-- Verifikasi REPLICA IDENTITY ('f' = FULL):
-- SELECT relname, relreplident
-- FROM pg_class
-- WHERE relnamespace = 'public'::regnamespace
--   AND relname = 'tasks';

