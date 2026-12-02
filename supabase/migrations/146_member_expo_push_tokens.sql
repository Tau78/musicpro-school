-- Token Expo Push per app nativa (@musicpro/mobile).

CREATE TABLE IF NOT EXISTS public.member_expo_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL,
  platform TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT member_expo_push_tokens_token_unique UNIQUE (expo_push_token)
);

CREATE INDEX IF NOT EXISTS member_expo_push_tokens_member_id_idx
  ON public.member_expo_push_tokens (member_id);

COMMENT ON TABLE public.member_expo_push_tokens IS
  'Device token Expo per push OS (app mobile School).';

CREATE TABLE IF NOT EXISTS public.lesson_pack_push_sent (
  course_enrollment_id UUID NOT NULL REFERENCES public.course_enrollments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'last_lesson',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (course_enrollment_id, kind)
);

COMMENT ON TABLE public.lesson_pack_push_sent IS
  'Evita push duplicate (es. ultima lezione del pacchetto).';

ALTER TABLE public.member_expo_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_pack_push_sent ENABLE ROW LEVEL SECURITY;

CREATE POLICY member_expo_push_tokens_own
  ON public.member_expo_push_tokens
  FOR ALL
  TO authenticated
  USING (member_id = public.current_member_id())
  WITH CHECK (member_id = public.current_member_id());

CREATE POLICY lesson_pack_push_sent_no_client
  ON public.lesson_pack_push_sent
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);