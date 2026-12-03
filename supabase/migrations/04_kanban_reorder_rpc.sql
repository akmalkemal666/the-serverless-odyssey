-- =============================================================================
-- Migration: 04_kanban_reorder_rpc.sql
-- Tujuan   : Menyiapkan kolom posisi Kanban, normalisasi kolom status pada
--            public.tasks, index komposit Kanban, serta fungsi RPC atomik
--            reorder_kanban_tasks(JSONB) untuk drag-and-drop reorder.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Pastikan kolom yang dibutuhkan pada public.tasks tersedia
-- -----------------------------------------------------------------------------
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- -----------------------------------------------------------------------------
-- 2. Pastikan kolom role pada public.profiles tersedia (RBAC)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';

-- -----------------------------------------------------------------------------
-- 3. Lepas semua CHECK constraint kolom status yang sudah ada lebih dulu,
--    normalisasi nilai lama ('pending' -> 'todo', 'completed' -> 'done'),
--    set DEFAULT 'todo', dan pasang CHECK constraint status baru.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_constraint RECORD;
BEGIN
  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'tasks'
      AND c.contype = 'c'
      AND (
        EXISTS (
          SELECT 1
          FROM pg_attribute a
          WHERE a.attrelid = t.oid
            AND a.attnum = ANY(c.conkey)
            AND a.attname = 'status'
        )
        OR pg_get_constraintdef(c.oid) ILIKE '%status%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS %I', v_constraint.conname);
  END LOOP;
END $$;

-- Jika kolom status masih berupa ENUM (mis. task_status), konversi ke TEXT
-- agar normalisasi, DEFAULT, dan CHECK constraint bekerja seragam.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'tasks'
      AND column_name = 'status'
      AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE public.tasks ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE public.tasks ALTER COLUMN status TYPE TEXT USING status::text;
  END IF;
END $$;

-- Normalisasi nilai status lama
UPDATE public.tasks
SET status = CASE
  WHEN status = 'pending' THEN 'todo'
  WHEN status = 'completed' THEN 'done'
  ELSE status
END
WHERE status IN ('pending', 'completed');

-- Set default dan pasang CHECK constraint baru
ALTER TABLE public.tasks
  ALTER COLUMN status SET DEFAULT 'todo';

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_status_check
  CHECK (status IN ('todo', 'in_progress', 'done'));

-- -----------------------------------------------------------------------------
-- 4. Index komposit untuk query papan Kanban berdasarkan user, status, position
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_tasks_user_status_pos
  ON public.tasks(user_id, status, position ASC);

-- -----------------------------------------------------------------------------
-- 5. RPC Function: reorder_kanban_tasks(payload JSONB)
--    WAJIB DROP terlebih dahulu untuk mencegah ERROR 42P13 saat mengubah
--    signature / return type dari fungsi yang sudah ada.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.reorder_kanban_tasks(JSONB);

CREATE OR REPLACE FUNCTION public.reorder_kanban_tasks(payload JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_updated_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: user must be authenticated'
      USING ERRCODE = '42501';
  END IF;

  IF payload IS NULL OR jsonb_typeof(payload) <> 'array' OR jsonb_array_length(payload) = 0 THEN
    RETURN 0;
  END IF;

  WITH items AS (
    SELECT
      (elem ->> 'id')::UUID AS id,
      elem ->> 'status' AS status,
      (elem ->> 'position')::INTEGER AS position
    FROM jsonb_array_elements(payload) AS elem
    WHERE elem ? 'id'
  )
  UPDATE public.tasks AS t
  SET
    status = COALESCE(NULLIF(i.status, ''), t.status),
    position = COALESCE(i.position, t.position),
    updated_at = NOW()
  FROM items AS i
  WHERE t.id = i.id
    AND (
      t.user_id = v_user_id
      OR t.user_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.projects AS p
        WHERE p.id = t.project_id
          AND COALESCE(to_jsonb(p) ->> 'user_id', to_jsonb(p) ->> 'profile_id') = v_user_id::TEXT
      )
      OR EXISTS (
        SELECT 1
        FROM public.profiles AS prof
        WHERE prof.id = v_user_id
          AND prof.role = 'admin'
      )
    );

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  RETURN v_updated_count;
END;
$$;

COMMENT ON FUNCTION public.reorder_kanban_tasks(JSONB) IS
  'Memperbarui status dan position banyak tugas sekaligus secara atomik untuk papan Kanban milik pengguna terautentikasi (atau admin).';

REVOKE ALL ON FUNCTION public.reorder_kanban_tasks(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reorder_kanban_tasks(JSONB) TO authenticated;

