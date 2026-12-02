-- =============================================================================
-- Supabase Free Tier Keep-Alive Heartbeat
-- =============================================================================
-- Crea una tabla mínima y un RPC seguro (`public.keepalive_ping`) para registrar
-- un ping periódico cada 3 días y evitar que Supabase pause el proyecto por
-- inactividad (límite de 7 días en el plan Free).
--
-- Propiedades de seguridad y mantenimiento:
--   * Idempotente (seguro de ejecutar varias veces en SQL Editor o migraciones).
--   * RLS habilitado sin políticas públicas: nadie puede leer/escribir la tabla
--     directamente por REST; todo pasa por el RPC con debounce de 10 minutos.
--   * Autopoda automática: conserva solo los últimos 30 registros (~2 KB).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.keepalive_heartbeats (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'github-actions',
  pinged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_keepalive_heartbeats_pinged_at
  ON public.keepalive_heartbeats (pinged_at DESC);

ALTER TABLE public.keepalive_heartbeats ENABLE ROW LEVEL SECURITY;

-- Bloquear acceso directo por REST; las escrituras solo entran por el RPC.
REVOKE ALL ON TABLE public.keepalive_heartbeats FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.keepalive_ping(
  p_source TEXT DEFAULT 'github-actions'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source TEXT := COALESCE(NULLIF(LEFT(TRIM(p_source), 64), ''), 'github-actions');
  v_last_ping TIMESTAMPTZ;
  v_now TIMESTAMPTZ := NOW();
  v_retained INTEGER;
BEGIN
  SELECT pinged_at
    INTO v_last_ping
    FROM public.keepalive_heartbeats
   ORDER BY id DESC
   LIMIT 1;

  -- Debounce de 10 minutos para evitar escrituras duplicadas desde múltiples ramas.
  IF v_last_ping IS NOT NULL AND v_last_ping > (v_now - INTERVAL '10 minutes') THEN
    SELECT COUNT(*)::INTEGER INTO v_retained FROM public.keepalive_heartbeats;
    RETURN jsonb_build_object(
      'ok', true,
      'skipped', true,
      'pinged_at', v_last_ping,
      'retained_rows', v_retained
    );
  END IF;

  INSERT INTO public.keepalive_heartbeats (source, pinged_at)
  VALUES (v_source, v_now);

  -- Autopoda: conservar únicamente los últimos 30 pings.
  DELETE FROM public.keepalive_heartbeats
   WHERE id NOT IN (
     SELECT id
       FROM public.keepalive_heartbeats
      ORDER BY id DESC
      LIMIT 30
   );

  SELECT COUNT(*)::INTEGER INTO v_retained FROM public.keepalive_heartbeats;

  RETURN jsonb_build_object(
    'ok', true,
    'skipped', false,
    'pinged_at', v_now,
    'retained_rows', v_retained
  );
END;
$$;

REVOKE ALL ON FUNCTION public.keepalive_ping(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keepalive_ping(TEXT) TO anon, authenticated, service_role;
