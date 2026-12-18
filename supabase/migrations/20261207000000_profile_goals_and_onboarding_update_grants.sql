-- Additive profile goals and authenticated onboarding write grants.
-- Idempotent: safe to re-run; existing `goal` remains the scalar primary goal.
--
-- Rollback (keeps the four grants that fix onboarding writes):
--   DROP TRIGGER IF EXISTS profiles_sync_goals ON public.profiles;
--   DROP FUNCTION IF EXISTS public.sync_profile_goals();
--   ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_goals_allowed_check;
--   REVOKE UPDATE (goals) ON TABLE public.profiles FROM authenticated;
--   ALTER TABLE public.profiles DROP COLUMN IF EXISTS goals;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS goals text[];

UPDATE public.profiles
SET goals = ARRAY[goal]::text[]
WHERE goals IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN goals SET DEFAULT ARRAY['maintain']::text[],
  ALTER COLUMN goals SET NOT NULL;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_goals_allowed_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_goals_allowed_check
  CHECK (
    cardinality(goals) BETWEEN 1 AND 3
    AND goals <@ ARRAY['lose_weight', 'gain_muscle', 'strength', 'maintain', 'endurance']::text[]
  );

CREATE OR REPLACE FUNCTION public.sync_profile_goals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.goals IS NULL OR (NEW.goals = ARRAY['maintain']::text[] AND NEW.goal <> 'maintain') THEN
      NEW.goals := ARRAY[NEW.goal]::text[];
    ELSE
      NEW.goal := NEW.goals[1];
    END IF;
  ELSIF NEW.goals IS DISTINCT FROM OLD.goals THEN
    NEW.goal := NEW.goals[1];
  ELSIF NEW.goal IS DISTINCT FROM OLD.goal THEN
    NEW.goals := ARRAY[NEW.goal]::text[];
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_sync_goals ON public.profiles;

CREATE TRIGGER profiles_sync_goals
  BEFORE INSERT OR UPDATE OF goal, goals ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_goals();

GRANT UPDATE (
  weekly_days_target,
  preferred_session_minutes,
  training_location,
  injuries_or_notes,
  goals
) ON TABLE public.profiles TO authenticated;
