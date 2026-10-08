-- Executar UMA VEZ no Supabase (SQL Editor) — corrige HTTP 42P10 no PWA comboio v3.
-- Causa: UPSERT PostgREST usa ON CONFLICT (client_id) e exige UNIQUE nao-parcial.
-- Linhas antigas podem ter client_id NULL (SAP baixado); varios NULL sao permitidos no UNIQUE.

ALTER TABLE public.comboio_v2
  ADD COLUMN IF NOT EXISTS client_id uuid;

DROP INDEX IF EXISTS public.comboio_v2_client_id_key;

ALTER TABLE public.comboio_v2
  DROP CONSTRAINT IF EXISTS comboio_v2_client_id_key;

ALTER TABLE public.comboio_v2
  ADD CONSTRAINT comboio_v2_client_id_key UNIQUE (client_id);
