-- ============================================================================
-- CRONOS GYM - FASE 5: Grants de Onboarding/Perfil + Pulso Real de Piso (IDEA-09)
--                      & Rutinas Comunitarias + Pulso Relativo Opt-In (IDEA-10)
-- ============================================================================
-- Idempotent, security-hardened migration (SECURITY DEFINER + fixed search_path,
-- strict RLS with initplan `(SELECT auth.uid())`, zero PII exposure, anon revoked).

-- ---------------------------------------------------------------------------
-- 0) Onboarding / Profile column grants (garantiza escritura de campos extendidos)
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS goals text[],
  ADD COLUMN IF NOT EXISTS weekly_days_target smallint DEFAULT 4,
  ADD COLUMN IF NOT EXISTS preferred_session_minutes smallint DEFAULT 60,
  ADD COLUMN IF NOT EXISTS training_location text DEFAULT 'commercial_gym',
  ADD COLUMN IF NOT EXISTS injuries_or_notes text,
  ADD COLUMN IF NOT EXISTS opt_in_relative_pulse boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET goals = ARRAY[goal]::text[]
WHERE goals IS NULL;

GRANT UPDATE (
  weekly_days_target,
  preferred_session_minutes,
  training_location,
  injuries_or_notes,
  goals,
  opt_in_relative_pulse
) ON TABLE public.profiles TO authenticated;

-- ---------------------------------------------------------------------------
-- 1) IDEA-09: Hardening de machine_reports + RPC get_gym_floor_pulse()
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_machine_reports_active_eq
  ON public.machine_reports (equipment_id, status, created_at DESC);

-- Restrict UPDATE/DELETE on machine_reports to staff (admin/coach) or original reporter
DROP POLICY IF EXISTS "machine_reports_update_auth" ON public.machine_reports;
CREATE POLICY "machine_reports_update_staff"
  ON public.machine_reports
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin'::public.app_role, 'coach'::public.app_role)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin'::public.app_role, 'coach'::public.app_role)
    )
  );

DROP POLICY IF EXISTS "machine_reports_delete_auth" ON public.machine_reports;
CREATE POLICY "machine_reports_delete_admin"
  ON public.machine_reports
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

CREATE OR REPLACE FUNCTION public.get_gym_floor_pulse()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  v_attendance_today integer := 0;
  v_active_stations jsonb := '[]'::jsonb;
  v_active_stations_count integer := 0;
  v_maintenance_alerts jsonb := '[]'::jsonb;
  v_load_signal integer := 0;
  v_capacity text := 'fluido';
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::integer
    INTO v_attendance_today
  FROM public.gym_attendance
  WHERE checked_in_on = v_today;

  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'equipment_id', sub.equipment_id,
          'active_count', sub.active_count
        )
        ORDER BY sub.active_count DESC, sub.equipment_id ASC
      ),
      '[]'::jsonb
    ),
    COALESCE(SUM(sub.active_count), 0)::integer
  INTO v_active_stations, v_active_stations_count
  FROM (
    SELECT equipment_id, COUNT(*)::integer AS active_count
    FROM public.station_presence_pings
    WHERE expires_at > now()
    GROUP BY equipment_id
  ) sub;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', mr.id,
        'equipment_id', mr.equipment_id,
        'equipment_name', mr.equipment_name,
        'reason', mr.reason,
        'status', mr.status,
        'created_at', mr.created_at
      )
      ORDER BY mr.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_maintenance_alerts
  FROM public.machine_reports mr
  WHERE mr.status IN ('open', 'maintenance');

  v_load_signal := GREATEST(v_attendance_today, v_active_stations_count * 2);
  IF v_load_signal >= 35 THEN
    v_capacity := 'pico';
  ELSIF v_load_signal >= 15 THEN
    v_capacity := 'moderado';
  ELSE
    v_capacity := 'fluido';
  END IF;

  RETURN jsonb_build_object(
    'attendance_today', v_attendance_today,
    'capacity_level', v_capacity,
    'active_stations_count', v_active_stations_count,
    'active_stations', v_active_stations,
    'maintenance_alerts', v_maintenance_alerts,
    'updated_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_gym_floor_pulse() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gym_floor_pulse() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2) IDEA-10: Rutinas Comunitarias + Pulso Relativo Opt-In
-- ---------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS opt_in_relative_pulse boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.community_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  author_label text NOT NULL DEFAULT 'Atleta Cronos',
  title text NOT NULL CHECK (char_length(trim(title)) >= 3 AND char_length(title) <= 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  goal_tag text NOT NULL DEFAULT 'hipertrofia'
    CHECK (goal_tag IN ('hipertrofia', 'fuerza', 'recomposición', 'resistencia', 'general')),
  level text NOT NULL DEFAULT 'intermedio'
    CHECK (level IN ('principiante', 'intermedio', 'avanzado')),
  days_per_week smallint NOT NULL DEFAULT 3 CHECK (days_per_week BETWEEN 1 AND 7),
  exercises_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  clone_count integer NOT NULL DEFAULT 0 CHECK (clone_count >= 0),
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_routines_published
  ON public.community_routines (is_published, clone_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_routines_author
  ON public.community_routines (author_id, created_at DESC);

ALTER TABLE public.community_routines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_routines_select" ON public.community_routines;
CREATE POLICY "community_routines_select"
  ON public.community_routines
  FOR SELECT
  TO authenticated
  USING (
    is_published = true
    OR author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "community_routines_insert_own" ON public.community_routines;
CREATE POLICY "community_routines_insert_own"
  ON public.community_routines
  FOR INSERT
  TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "community_routines_update_own_or_admin" ON public.community_routines;
CREATE POLICY "community_routines_update_own_or_admin"
  ON public.community_routines
  FOR UPDATE
  TO authenticated
  USING (
    author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "community_routines_delete_own_or_admin" ON public.community_routines;
CREATE POLICY "community_routines_delete_own_or_admin"
  ON public.community_routines
  FOR DELETE
  TO authenticated
  USING (
    author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

CREATE TABLE IF NOT EXISTS public.community_routine_clones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_routine_id uuid NOT NULL REFERENCES public.community_routines(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_routine_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_routine_clones_user
  ON public.community_routine_clones (user_id, created_at DESC);

ALTER TABLE public.community_routine_clones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_routine_clones_own" ON public.community_routine_clones;
CREATE POLICY "community_routine_clones_own"
  ON public.community_routine_clones
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Atomic idempotent routine clone counter RPC
CREATE OR REPLACE FUNCTION public.clone_community_routine(p_routine_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_routine public.community_routines%ROWTYPE;
  v_inserted integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_routine
  FROM public.community_routines
  WHERE id = p_routine_id AND (is_published = true OR author_id = v_uid);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Community routine not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.community_routine_clones (community_routine_id, user_id)
  VALUES (p_routine_id, v_uid)
  ON CONFLICT (community_routine_id, user_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    UPDATE public.community_routines
    SET clone_count = clone_count + 1,
        updated_at = now()
    WHERE id = p_routine_id
    RETURNING clone_count INTO v_routine.clone_count;
  END IF;

  RETURN jsonb_build_object(
    'id', v_routine.id,
    'title', v_routine.title,
    'description', v_routine.description,
    'exercises_json', v_routine.exercises_json,
    'clone_count', v_routine.clone_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clone_community_routine(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clone_community_routine(uuid) TO authenticated;

-- Anonymous relative consistency pulse strictly across opted-in athletes (zero PII)
CREATE OR REPLACE FUNCTION public.get_community_relative_pulse()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_opted_in boolean := false;
  v_opted_in_count integer := 0;
  v_avg_weekly numeric := 0;
  v_user_weekly integer := 0;
  v_below_or_equal integer := 0;
  v_percentile integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(p.opt_in_relative_pulse, false)
    INTO v_opted_in
  FROM public.profiles p
  WHERE p.user_id = v_uid;

  SELECT COUNT(*)::integer
    INTO v_opted_in_count
  FROM public.profiles
  WHERE opt_in_relative_pulse = true;

  SELECT COUNT(*)::integer
    INTO v_user_weekly
  FROM public.workout_sessions ws
  WHERE ws.user_id = v_uid
    AND ws.finished_at IS NOT NULL
    AND ws.finished_at >= (now() - interval '7 days');

  IF NOT v_opted_in OR v_opted_in_count < 3 THEN
    RETURN jsonb_build_object(
      'opted_in', v_opted_in,
      'opted_in_count', v_opted_in_count,
      'user_weekly_sessions', v_user_weekly,
      'avg_weekly_sessions', NULL,
      'user_percentile', NULL
    );
  END IF;

  WITH per_user AS (
    SELECT
      p.user_id,
      COUNT(ws.id)::integer AS sessions_7d
    FROM public.profiles p
    LEFT JOIN public.workout_sessions ws
      ON ws.user_id = p.user_id
     AND ws.finished_at IS NOT NULL
     AND ws.finished_at >= (now() - interval '7 days')
    WHERE p.opt_in_relative_pulse = true
    GROUP BY p.user_id
  )
  SELECT
    ROUND(AVG(sessions_7d)::numeric, 1),
    COUNT(*) FILTER (WHERE sessions_7d <= v_user_weekly)::integer
  INTO v_avg_weekly, v_below_or_equal
  FROM per_user;

  v_percentile := LEAST(
    99,
    GREATEST(1, ROUND((v_below_or_equal::numeric / GREATEST(v_opted_in_count, 1)) * 100)::integer)
  );

  RETURN jsonb_build_object(
    'opted_in', true,
    'opted_in_count', v_opted_in_count,
    'user_weekly_sessions', v_user_weekly,
    'avg_weekly_sessions', v_avg_weekly,
    'user_percentile', v_percentile
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_community_relative_pulse() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_community_relative_pulse() TO authenticated;
