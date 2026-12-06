-- CRONOS GYM - FASE 3: Gimnasio Inteligente, IoT Ligero y Operación por Roles

-- 1) Presencia temporal por estación física (TTL 15 min)
CREATE TABLE IF NOT EXISTS public.station_presence_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  equipment_id text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS station_presence_pings_eq_exp_idx
  ON public.station_presence_pings (equipment_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS station_presence_pings_user_idx
  ON public.station_presence_pings (user_id, equipment_id);

ALTER TABLE public.station_presence_pings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes manage own presence pings" ON public.station_presence_pings;
CREATE POLICY "Athletes manage own presence pings"
  ON public.station_presence_pings
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Admins manage all presence pings" ON public.station_presence_pings;
CREATE POLICY "Admins manage all presence pings"
  ON public.station_presence_pings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

-- RPC agregada sin exponer identidades de otros socios al rol athlete
CREATE OR REPLACE FUNCTION public.get_live_station_occupancy()
RETURNS TABLE (equipment_id text, active_count integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.equipment_id, COUNT(DISTINCT p.user_id)::integer AS active_count
  FROM public.station_presence_pings p
  WHERE p.expires_at > now()
  GROUP BY p.equipment_id
  ORDER BY active_count DESC;
$$;

REVOKE ALL ON FUNCTION public.get_live_station_occupancy() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_live_station_occupancy() TO authenticated, service_role;

-- 2) Lista de espera inteligente en clases (class_waitlist)
CREATE TABLE IF NOT EXISTS public.class_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.gym_classes(id) ON DELETE CASCADE,
  schedule_id uuid NULL,
  booking_date date NOT NULL DEFAULT CURRENT_DATE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position > 0),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'promoted', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT class_waitlist_unique_entry UNIQUE (class_id, booking_date, user_id)
);

CREATE INDEX IF NOT EXISTS class_waitlist_lookup_idx
  ON public.class_waitlist (class_id, booking_date, status, position);

ALTER TABLE public.class_waitlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes manage own class waitlist" ON public.class_waitlist;
CREATE POLICY "Athletes manage own class waitlist"
  ON public.class_waitlist
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Admins manage all class waitlist" ON public.class_waitlist;
CREATE POLICY "Admins manage all class waitlist"
  ON public.class_waitlist
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

-- 3) Playlist colaborativa de sala (BETA)
CREATE TABLE IF NOT EXISTS public.gym_playlist_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  artist text NOT NULL DEFAULT '',
  requested_by uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'playing', 'removed')),
  vote_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gym_playlist_tracks_date_idx
  ON public.gym_playlist_tracks (vote_date, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.gym_playlist_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id uuid NOT NULL REFERENCES public.gym_playlist_tracks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  vote_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gym_playlist_votes_daily_unique UNIQUE (track_id, user_id, vote_date)
);

CREATE INDEX IF NOT EXISTS gym_playlist_votes_track_idx
  ON public.gym_playlist_votes (track_id, vote_date);

ALTER TABLE public.gym_playlist_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_playlist_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read today playlist" ON public.gym_playlist_tracks;
CREATE POLICY "Authenticated read today playlist"
  ON public.gym_playlist_tracks
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Checked-in athletes propose playlist tracks" ON public.gym_playlist_tracks;
CREATE POLICY "Checked-in athletes propose playlist tracks"
  ON public.gym_playlist_tracks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = requested_by
    AND (
      EXISTS (
        SELECT 1 FROM public.gym_attendance a
        WHERE a.user_id = (SELECT auth.uid())
          AND a.checked_in_on = CURRENT_DATE
      )
      OR EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'admin'::public.app_role
      )
    )
  );

DROP POLICY IF EXISTS "Admins moderate playlist tracks" ON public.gym_playlist_tracks;
CREATE POLICY "Admins moderate playlist tracks"
  ON public.gym_playlist_tracks
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Admins delete playlist tracks" ON public.gym_playlist_tracks;
CREATE POLICY "Admins delete playlist tracks"
  ON public.gym_playlist_tracks
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Authenticated read playlist votes" ON public.gym_playlist_votes;
CREATE POLICY "Authenticated read playlist votes"
  ON public.gym_playlist_votes
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Checked-in athletes vote playlist" ON public.gym_playlist_votes;
CREATE POLICY "Checked-in athletes vote playlist"
  ON public.gym_playlist_votes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (
      EXISTS (
        SELECT 1 FROM public.gym_attendance a
        WHERE a.user_id = (SELECT auth.uid())
          AND a.checked_in_on = CURRENT_DATE
      )
      OR EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'admin'::public.app_role
      )
    )
  );

DROP POLICY IF EXISTS "Athletes remove own votes" ON public.gym_playlist_votes;
CREATE POLICY "Athletes remove own votes"
  ON public.gym_playlist_votes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
