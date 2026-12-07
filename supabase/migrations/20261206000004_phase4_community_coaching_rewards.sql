-- CRONOS GYM - FASE 4: Coaching Hibrido, Comunidad, Cronos Wrapped y Marketplace de Recompensas

-- 1) Bucket privado para revisiones de tecnica (videos de atleta + audios de coach)
-- Nota: las politicas sobre storage.objects requieren rol supabase_storage_admin en el dashboard de Supabase.
INSERT INTO storage.buckets (id, name, public)
VALUES ('technique-reviews', 'technique-reviews', false)
ON CONFLICT (id) DO NOTHING;

-- 2) Revision de tecnica por video (athlete -> coach)
CREATE TABLE IF NOT EXISTS public.technique_video_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  coach_id uuid NULL REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  exercise_id text NOT NULL,
  exercise_name text NOT NULL DEFAULT '',
  video_path text NOT NULL,
  weight_kg numeric(6,2) NULL,
  reps smallint NULL,
  coach_audio_path text NULL,
  coach_feedback text NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS technique_video_reviews_athlete_idx
  ON public.technique_video_reviews (athlete_id, created_at DESC);

CREATE INDEX IF NOT EXISTS technique_video_reviews_coach_status_idx
  ON public.technique_video_reviews (coach_id, status, created_at DESC);

ALTER TABLE public.technique_video_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes insert own technique reviews" ON public.technique_video_reviews;
CREATE POLICY "Athletes insert own technique reviews"
  ON public.technique_video_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Athletes read own technique reviews" ON public.technique_video_reviews;
CREATE POLICY "Athletes read own technique reviews"
  ON public.technique_video_reviews
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = athlete_id);

DROP POLICY IF EXISTS "Coaches read assigned technique reviews" ON public.technique_video_reviews;
CREATE POLICY "Coaches read assigned technique reviews"
  ON public.technique_video_reviews
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('coach'::public.app_role, 'developer'::public.app_role)
    )
    AND (
      coach_id = (SELECT auth.uid())
      OR coach_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.coach_session_requests csr
        JOIN public.coaches c ON c.id = csr.coach_id
        WHERE csr.athlete_id = technique_video_reviews.athlete_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Coaches update assigned technique reviews" ON public.technique_video_reviews;
CREATE POLICY "Coaches update assigned technique reviews"
  ON public.technique_video_reviews
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('coach'::public.app_role, 'admin'::public.app_role, 'developer'::public.app_role)
    )
    AND (
      coach_id = (SELECT auth.uid())
      OR coach_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.coach_session_requests csr
        JOIN public.coaches c ON c.id = csr.coach_id
        WHERE csr.athlete_id = technique_video_reviews.athlete_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('coach'::public.app_role, 'admin'::public.app_role, 'developer'::public.app_role)
    )
  );

DROP POLICY IF EXISTS "Admins read all technique reviews" ON public.technique_video_reviews;
CREATE POLICY "Admins read all technique reviews"
  ON public.technique_video_reviews
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

-- 3) Ledger de puntos de recompensa + RPC segura para canjes
CREATE TABLE IF NOT EXISTS public.reward_points_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  delta_points integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('streak', 'challenge', 'redeem')),
  ref_id text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reward_points_ledger_user_idx
  ON public.reward_points_ledger (user_id, created_at DESC);

ALTER TABLE public.reward_points_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes read own reward points ledger" ON public.reward_points_ledger;
CREATE POLICY "Athletes read own reward points ledger"
  ON public.reward_points_ledger
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Admins read all reward points ledger" ON public.reward_points_ledger;
CREATE POLICY "Admins read all reward points ledger"
  ON public.reward_points_ledger
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Admins insert reward points ledger" ON public.reward_points_ledger;
CREATE POLICY "Admins insert reward points ledger"
  ON public.reward_points_ledger
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

-- RPC SECURITY DEFINER: unico canal seguro de canje desde cliente sin dar INSERT directo en ledger
CREATE OR REPLACE FUNCTION public.redeem_reward_points(
  p_product_id uuid,
  p_points_cost integer,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_balance integer := 0;
  v_ticket_number text;
  v_ticket_id uuid;
  v_product_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sesion requerida');
  END IF;

  IF p_points_cost IS NULL OR p_points_cost <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Costo de puntos invalido');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text));

  SELECT COALESCE(SUM(delta_points), 0)::integer
    INTO v_balance
    FROM public.reward_points_ledger
   WHERE user_id = v_uid;

  IF v_balance < p_points_cost THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Puntos insuficientes',
      'balance', v_balance
    );
  END IF;

  v_ticket_number := 'REW-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  SELECT id INTO v_product_id FROM public.products WHERE id = p_product_id;
  IF v_product_id IS NULL THEN
    SELECT id INTO v_product_id FROM public.products WHERE is_active = true ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_product_id IS NOT NULL THEN
    INSERT INTO public.purchase_tickets (
      product_id,
      user_id,
      ticket_number,
      quantity,
      unit_price_cents,
      total_cents,
      status,
      notes
    )
    VALUES (
      v_product_id,
      v_uid,
      v_ticket_number,
      1,
      0,
      0,
      'pending'::public.purchase_ticket_status,
      COALESCE(p_notes, 'Canje Cronos Rewards')
    )
    RETURNING id INTO v_ticket_id;
  END IF;

  INSERT INTO public.reward_points_ledger (
    user_id,
    delta_points,
    reason,
    ref_id
  )
  VALUES (
    v_uid,
    -p_points_cost,
    'redeem',
    COALESCE(v_ticket_id::text, v_ticket_number)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'new_balance', v_balance - p_points_cost,
    'ticket_number', v_ticket_number,
    'ticket_id', v_ticket_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_reward_points(uuid, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_reward_points(uuid, integer, text) TO authenticated, service_role;

-- 4) Extension retrocompatible de spot_requests para Gym Buddy / Spotter Inteligente
ALTER TABLE public.spot_requests
  ADD COLUMN IF NOT EXISTS time_window text NULL;

ALTER TABLE public.spot_requests
  ADD COLUMN IF NOT EXISTS strength_tier text NULL;

ALTER TABLE public.spot_requests
  ADD COLUMN IF NOT EXISTS muscle_focus text NULL;
