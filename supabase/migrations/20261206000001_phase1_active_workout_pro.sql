-- CRONOS GYM - FASE 1: Active Workout Pro
-- 1) Extensión retrocompatible de completed_sets (set_kind, e1rm_kg, is_pr)
ALTER TABLE public.completed_sets
  ADD COLUMN IF NOT EXISTS set_kind text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS e1rm_kg numeric NULL,
  ADD COLUMN IF NOT EXISTS is_pr boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'completed_sets_set_kind_check'
      AND conrelid = 'public.completed_sets'::regclass
  ) THEN
    ALTER TABLE public.completed_sets
      ADD CONSTRAINT completed_sets_set_kind_check
      CHECK (set_kind IN ('normal', 'warmup', 'failure', 'drop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'completed_sets_e1rm_non_negative_check'
      AND conrelid = 'public.completed_sets'::regclass
  ) THEN
    ALTER TABLE public.completed_sets
      ADD CONSTRAINT completed_sets_e1rm_non_negative_check
      CHECK (e1rm_kg IS NULL OR e1rm_kg >= 0);
  END IF;
END $$;

-- 2) Actualización retrocompatible de finalize_session (9 args, COALESCE para payloads offline previos)
CREATE OR REPLACE FUNCTION public.finalize_session(
  p_log_id uuid,
  p_user_id uuid,
  p_routine_id uuid,
  p_name text,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_duration_seconds integer,
  p_notes text,
  p_sets jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_log_user uuid;
  v_set jsonb;
  v_ex_id text;
  v_set_num integer;
  v_weight numeric;
  v_reps integer;
  v_rpe numeric;
  v_is_warmup boolean;
  v_set_kind text;
  v_e1rm_kg numeric;
  v_is_pr boolean;
  v_notes text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_user_id IS NULL OR v_uid <> p_user_id THEN
    RAISE EXCEPTION 'not_owner';
  END IF;
  IF p_log_id IS NULL THEN
    RAISE EXCEPTION 'invalid_log_id';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_log_id::text, 0));

  IF p_routine_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.routines WHERE id = p_routine_id AND user_id = v_uid) THEN
      RAISE EXCEPTION 'routine_not_authorized';
    END IF;
  END IF;

  IF p_sets IS NULL OR jsonb_typeof(p_sets) <> 'array' THEN
    RAISE EXCEPTION 'invalid_sets_payload';
  END IF;

  IF jsonb_array_length(p_sets) > 0 THEN
    FOR v_set IN SELECT * FROM jsonb_array_elements(p_sets)
    LOOP
      IF jsonb_typeof(v_set) <> 'object' THEN
        RAISE EXCEPTION 'invalid_set_object';
      END IF;
      v_ex_id := (v_set->>'exercise_id');
      IF v_ex_id IS NULL OR length(trim(v_ex_id)) = 0 THEN
        RAISE EXCEPTION 'invalid_exercise_id';
      END IF;
      v_ex_id := trim(v_ex_id);
      IF NOT EXISTS (SELECT 1 FROM public.exercises WHERE id = v_ex_id) THEN
        RAISE EXCEPTION 'exercise_not_found';
      END IF;

      IF v_set ? 'set_number' THEN
        IF (v_set->>'set_number') IS NULL OR trim(v_set->>'set_number') = '' THEN
          RAISE EXCEPTION 'invalid_set_number';
        END IF;
        BEGIN
          v_set_num := trim(v_set->>'set_number')::integer;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'invalid_set_number';
        END;
        IF v_set_num < 1 THEN
          RAISE EXCEPTION 'invalid_set_number';
        END IF;
      ELSE
        RAISE EXCEPTION 'invalid_set_number';
      END IF;

      IF v_set ? 'weight' AND (v_set->>'weight') IS NOT NULL AND trim(v_set->>'weight') <> '' THEN
        BEGIN
          v_weight := trim(v_set->>'weight')::numeric;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'invalid_weight';
        END;
        IF v_weight < 0 THEN
          RAISE EXCEPTION 'invalid_weight';
        END IF;
      END IF;

      IF v_set ? 'reps' AND (v_set->>'reps') IS NOT NULL AND trim(v_set->>'reps') <> '' THEN
        BEGIN
          v_reps := trim(v_set->>'reps')::integer;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'invalid_reps';
        END;
        IF v_reps < 0 THEN
          RAISE EXCEPTION 'invalid_reps';
        END IF;
      END IF;

      IF v_set ? 'rpe' AND (v_set->>'rpe') IS NOT NULL AND trim(v_set->>'rpe') <> '' THEN
        BEGIN
          v_rpe := trim(v_set->>'rpe')::numeric;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'invalid_rpe';
        END;
        IF v_rpe < 0 OR v_rpe > 10 THEN
          RAISE EXCEPTION 'invalid_rpe';
        END IF;
      END IF;

      IF v_set ? 'e1rm_kg' AND (v_set->>'e1rm_kg') IS NOT NULL AND trim(v_set->>'e1rm_kg') <> '' THEN
        BEGIN
          v_e1rm_kg := trim(v_set->>'e1rm_kg')::numeric;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'invalid_e1rm_kg';
        END;
        IF v_e1rm_kg < 0 THEN
          RAISE EXCEPTION 'invalid_e1rm_kg';
        END IF;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.workout_logs (id, user_id, routine_id, started_at, completed_at, journal_notes)
  VALUES (p_log_id, v_uid, p_routine_id, p_started_at, p_ended_at, p_notes)
  ON CONFLICT (id) DO UPDATE SET
    routine_id    = excluded.routine_id,
    started_at    = excluded.started_at,
    completed_at  = excluded.completed_at,
    journal_notes = excluded.journal_notes
  WHERE public.workout_logs.user_id = v_uid
  RETURNING user_id INTO v_log_user;

  IF v_log_user IS NULL OR v_log_user <> v_uid THEN
    RAISE EXCEPTION 'not_owner';
  END IF;

  DELETE FROM public.completed_sets WHERE log_id = p_log_id;

  IF jsonb_array_length(p_sets) > 0 THEN
    FOR v_set IN SELECT * FROM jsonb_array_elements(p_sets)
    LOOP
      v_ex_id := trim((v_set->>'exercise_id'));
      v_set_num := trim(v_set->>'set_number')::integer;
      v_weight := CASE WHEN v_set ? 'weight' AND (v_set->>'weight') IS NOT NULL AND trim(v_set->>'weight') <> '' THEN trim(v_set->>'weight')::numeric ELSE NULL END;
      v_reps := CASE WHEN v_set ? 'reps' AND (v_set->>'reps') IS NOT NULL AND trim(v_set->>'reps') <> '' THEN trim(v_set->>'reps')::integer ELSE NULL END;
      v_rpe := CASE WHEN v_set ? 'rpe' AND (v_set->>'rpe') IS NOT NULL AND trim(v_set->>'rpe') <> '' THEN trim(v_set->>'rpe')::numeric ELSE NULL END;
      v_is_warmup := COALESCE(
        CASE WHEN v_set ? 'is_warmup' AND (v_set->>'is_warmup') IS NOT NULL AND trim(v_set->>'is_warmup') <> '' THEN (v_set->>'is_warmup')::boolean ELSE NULL END,
        false
      );
      v_set_kind := COALESCE(
        NULLIF(trim(v_set->>'set_kind'), ''),
        CASE WHEN v_is_warmup THEN 'warmup' ELSE 'normal' END
      );
      IF v_set_kind NOT IN ('normal', 'warmup', 'failure', 'drop') THEN
        v_set_kind := CASE WHEN v_is_warmup THEN 'warmup' ELSE 'normal' END;
      END IF;
      v_e1rm_kg := CASE WHEN v_set ? 'e1rm_kg' AND (v_set->>'e1rm_kg') IS NOT NULL AND trim(v_set->>'e1rm_kg') <> '' THEN trim(v_set->>'e1rm_kg')::numeric ELSE NULL END;
      v_is_pr := COALESCE(
        CASE WHEN v_set ? 'is_pr' AND (v_set->>'is_pr') IS NOT NULL AND trim(v_set->>'is_pr') <> '' THEN (v_set->>'is_pr')::boolean ELSE NULL END,
        false
      );
      v_notes := v_set->>'notes';

      INSERT INTO public.completed_sets (
        log_id, exercise_id, set_number, weight, reps, rpe, is_warmup, set_kind, e1rm_kg, is_pr, notes
      )
      VALUES (
        p_log_id, v_ex_id, v_set_num, v_weight, v_reps, v_rpe, (v_is_warmup OR v_set_kind = 'warmup'), v_set_kind, v_e1rm_kg, v_is_pr, v_notes
      );
    END LOOP;
  END IF;

  RETURN p_log_id;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_session(uuid,uuid,uuid,text,timestamptz,timestamptz,integer,text,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finalize_session(uuid,uuid,uuid,text,timestamptz,timestamptz,integer,text,jsonb) TO authenticated, service_role;

-- 3) Notas persistentes por estación física y ejercicio (athlete_station_notes)
CREATE TABLE IF NOT EXISTS public.athlete_station_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  equipment_id text NOT NULL DEFAULT 'NONE',
  exercise_id text NOT NULL,
  setup_note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT athlete_station_notes_unique_key UNIQUE (user_id, equipment_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS athlete_station_notes_user_idx
  ON public.athlete_station_notes (user_id, equipment_id);

ALTER TABLE public.athlete_station_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes manage own station notes" ON public.athlete_station_notes;
CREATE POLICY "Athletes manage own station notes"
  ON public.athlete_station_notes
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Coaches read assigned athlete station notes" ON public.athlete_station_notes;
CREATE POLICY "Coaches read assigned athlete station notes"
  ON public.athlete_station_notes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.coach_session_requests r
      JOIN public.coaches c ON c.id = r.coach_id
      WHERE r.athlete_id = athlete_station_notes.user_id
        AND c.user_id = (SELECT auth.uid())
        AND r.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Admins read all station notes" ON public.athlete_station_notes;
CREATE POLICY "Admins read all station notes"
  ON public.athlete_station_notes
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
