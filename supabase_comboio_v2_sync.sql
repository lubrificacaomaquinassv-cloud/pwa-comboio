-- Executar UMA VEZ no Supabase (SQL Editor) antes de publicar app.js v3.
-- Garante numero oficial no banco e evita duplicata quando o celular reenvia.

ALTER TABLE public.comboio_v2
  ADD COLUMN IF NOT EXISTS client_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS comboio_v2_client_id_key
  ON public.comboio_v2 (client_id)
  WHERE client_id IS NOT NULL;

-- Se a trigger de order_number ainda nao existir, use algo nesta linha:
-- (Ajuste conforme a funcao que voces ja usam hoje no projeto.)
--
-- CREATE OR REPLACE FUNCTION public.comboio_v2_set_order_number()
-- RETURNS trigger
-- LANGUAGE plpgsql
-- AS $$
-- DECLARE
--   next_num integer;
-- BEGIN
--   IF NEW.order_number IS NULL OR btrim(NEW.order_number) = '' THEN
--     SELECT COALESCE(MAX((regexp_match(order_number, '^COM-([0-9]+)$'))[1]::integer), 0) + 1
--       INTO next_num
--       FROM public.comboio_v2;
--     NEW.order_number := 'COM-' || lpad(next_num::text, 5, '0');
--   END IF;
--   RETURN NEW;
-- END;
-- $$;
--
-- DROP TRIGGER IF EXISTS tr_comboio_v2_order_number ON public.comboio_v2;
-- CREATE TRIGGER tr_comboio_v2_order_number
--   BEFORE INSERT ON public.comboio_v2
--   FOR EACH ROW
--   EXECUTE FUNCTION public.comboio_v2_set_order_number();
