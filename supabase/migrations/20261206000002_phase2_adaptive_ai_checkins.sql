-- CRONOS GYM - FASE 2: IA Adaptativa y Check-ins Pre/Post-Entreno
-- Extensión retrocompatible de public.session_checkins
ALTER TABLE public.session_checkins
  ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'pre',
  ADD COLUMN IF NOT EXISTS available_minutes smallint NULL,
  ADD COLUMN IF NOT EXISTS joint_discomfort text[] NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'session_checkins_phase_check'
      AND conrelid = 'public.session_checkins'::regclass
  ) THEN
    ALTER TABLE public.session_checkins
      ADD CONSTRAINT session_checkins_phase_check
      CHECK (phase IN ('pre', 'post'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'session_checkins_available_minutes_check'
      AND conrelid = 'public.session_checkins'::regclass
  ) THEN
    ALTER TABLE public.session_checkins
      ADD CONSTRAINT session_checkins_available_minutes_check
      CHECK (available_minutes IS NULL OR available_minutes > 0);
  END IF;
END $$;
