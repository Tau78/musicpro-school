-- Parità ScuolaSemplice: email domenicale con PDF orario settimana entrante (opt-in docente).

ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS weekly_schedule_email boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.teacher_profiles.weekly_schedule_email IS
  'Se true: domenica 17:00 (Europe/Rome) email con PDF orario della settimana entrante.';

CREATE TABLE IF NOT EXISTS public.teacher_weekly_schedule_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id  uuid NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  week_start date NOT NULL,
  sent_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_weekly_schedule_log_member_week UNIQUE (member_id, week_start)
);

COMMENT ON TABLE public.teacher_weekly_schedule_log IS
  'Dedup invii orario settimanale docente (una riga per docente × lunedì di settimana).';

CREATE INDEX IF NOT EXISTS idx_teacher_weekly_schedule_log_week
  ON public.teacher_weekly_schedule_log (week_start);

ALTER TABLE public.teacher_weekly_schedule_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.teacher_weekly_schedule_log TO service_role;
GRANT INSERT ON TABLE public.teacher_weekly_schedule_log TO service_role;

CREATE OR REPLACE FUNCTION public.teacher_set_weekly_schedule_email(p_enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid := public.current_member_id();
BEGIN
  IF v_id IS NULL OR NOT public.has_member_role('docente'::public.member_role) THEN
    RAISE EXCEPTION 'Non autorizzato' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.teacher_profiles (member_id, weekly_schedule_email)
  VALUES (v_id, COALESCE(p_enabled, false))
  ON CONFLICT (member_id)
  DO UPDATE SET weekly_schedule_email = EXCLUDED.weekly_schedule_email;
END;
$$;

COMMENT ON FUNCTION public.teacher_set_weekly_schedule_email(boolean) IS
  'Docente: attiva/disattiva email domenicale con PDF orario settimana entrante.';

GRANT EXECUTE ON FUNCTION public.teacher_set_weekly_schedule_email(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_set_weekly_schedule_email(boolean) TO service_role;