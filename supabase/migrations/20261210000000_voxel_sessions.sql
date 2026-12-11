-- Phase 2 / PLAN 2.1: short-lived voxel ticket issuance log (Route B)
-- Written only by Edge Function service role; users may read their own rows.

CREATE TABLE IF NOT EXISTS public.voxel_sessions (
  jti uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL,
  world text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voxel_sessions_user_issued
  ON public.voxel_sessions (user_id, issued_at);

ALTER TABLE public.voxel_sessions ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read their own ticket issuance rows.
DROP POLICY IF EXISTS voxel_sessions_select_own ON public.voxel_sessions;
CREATE POLICY voxel_sessions_select_own
  ON public.voxel_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- No INSERT / UPDATE / DELETE policies for authenticated.
-- Writes go through the service role (bypasses RLS) from voxelize-ticket.

COMMENT ON TABLE public.voxel_sessions IS
  'EdDSA voxel ticket issuance log (jti); written by voxelize-ticket Edge Function';
