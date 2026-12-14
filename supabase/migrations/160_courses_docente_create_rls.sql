-- Docente: creazione corso (incl. gruppo Musica di Insieme senza allievi).
-- Fix RETURNING dopo INSERT, identity course_code, rollback delete.

CREATE POLICY "courses_select_own_titular"
  ON public.courses FOR SELECT
  TO authenticated
  USING (
    public.has_member_role('docente'::public.member_role)
    AND titular_member_id = public.current_member_id()
  );

CREATE POLICY "courses_delete_own_pending"
  ON public.courses FOR DELETE
  TO authenticated
  USING (
    public.has_member_role('docente'::public.member_role)
    AND titular_member_id = public.current_member_id()
    AND status = 'in_attesa'
  );

DO $$
BEGIN
  IF to_regclass('public.courses_course_code_seq') IS NOT NULL THEN
    GRANT USAGE, SELECT ON SEQUENCE public.courses_course_code_seq TO authenticated;
    GRANT USAGE, SELECT ON SEQUENCE public.courses_course_code_seq TO service_role;
  END IF;
END
$$;

COMMENT ON POLICY "courses_select_own_titular" ON public.courses IS
  'Titolare legge il proprio corso subito dopo INSERT (RETURNING / course_code).';