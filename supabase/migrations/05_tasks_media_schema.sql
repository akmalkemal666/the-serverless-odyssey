-- =============================================================================
-- Migration: 05_tasks_media_schema.sql
-- Tujuan   : Menambahkan kolom penyimpanan metadata media Cloudinary
--            (image_public_id dan image_metadata) serta partial index pada
--            tabel public.tasks.
-- =============================================================================

-- 1. Kolom public_id aset Cloudinary pada public.tasks
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS image_public_id TEXT;

COMMENT ON COLUMN public.tasks.image_public_id IS
  'Public ID aset gambar yang disimpan di Cloudinary.';

-- 2. Kolom metadata gambar (dimensi, format, bytes, secure_url, dll.)
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS image_metadata JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.tasks.image_metadata IS
  'Metadata JSONB gambar Cloudinary (width, height, format, secure_url, dll.).';

-- 3. Partial index untuk lookup tugas yang memiliki lampiran media
CREATE INDEX IF NOT EXISTS idx_tasks_image_public_id
  ON public.tasks(image_public_id)
  WHERE image_public_id IS NOT NULL;

