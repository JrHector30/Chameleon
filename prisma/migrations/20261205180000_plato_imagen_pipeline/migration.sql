-- Pipeline de imágenes de platos: clave de storage, modo de procesamiento y fecha.
ALTER TABLE "platos"
  ADD COLUMN IF NOT EXISTS "imagenKey" TEXT,
  ADD COLUMN IF NOT EXISTS "imagenModo" TEXT,
  ADD COLUMN IF NOT EXISTS "imagenActualizada" TIMESTAMP(3);
