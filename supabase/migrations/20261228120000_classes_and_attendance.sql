-- Phase 2: classes, class enrolments and attendance.
-- ADDITIVE ONLY: creates three new tables; no existing table, row or policy is changed.
-- Safe to run more than once (IF NOT EXISTS / DROP ... IF EXISTS before CREATE).
--
-- Who can do what (enforced by Row Level Security, not just the website):
--   * Admin (the owner/teacher): create and edit classes, enrol students, record attendance.
--   * Student: read only their own enrolments and attendance, and (through my_classes())
--     the name, level, days, times, dates and place of the classes they are in.
--     Class notes are never visible to students.
--   * Signed-out visitors: nothing.
--   * Nobody can DELETE through the website: classes are archived, students are marked
--     "left", attendance is corrected by changing its status. History is kept.
-- "Recorded by / when" is stamped by the database and cannot be faked by the browser.
-- If a student's sign-in account is deleted, their enrolments and attendance go with it
-- (same as their profile today).

BEGIN;

-- -- Classes --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.classes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  level        text NOT NULL CHECK (level IN ('A1','A2','B1','B2')),
  class_mode   text NOT NULL DEFAULT 'inperson' CHECK (class_mode IN ('inperson','online','hybrid')),
  -- ISO weekdays: 1 = Monday ... 7 = Sunday
  meeting_days smallint[] NOT NULL DEFAULT '{}'
               CHECK (meeting_days <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
  start_time   time,
  end_time     time,
  starts_on    date,
  ends_on      date,
  location     text CHECK (location IS NULL OR length(location) <= 200),
  notes        text CHECK (notes IS NULL OR length(notes) <= 2000),
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','archived')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT classes_time_order CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time),
  CONSTRAINT classes_date_order CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on)
);

-- -- Enrolments (which student is in which class) -------------------------
CREATE TABLE IF NOT EXISTS public.class_enrollments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id    uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  student_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','left')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  left_at     timestamptz,
  changed_by  uuid,
  CONSTRAINT class_enrollments_once UNIQUE (class_id, student_id)
);
CREATE INDEX IF NOT EXISTS class_enrollments_student_idx ON public.class_enrollments (student_id);

-- -- Attendance (one mark per student, per class, per day) ----------------
CREATE TABLE IF NOT EXISTS public.attendance (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id     uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  student_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  status       text NOT NULL CHECK (status IN ('present','late','absent','excused')),
  note         text CHECK (note IS NULL OR length(note) <= 500),
  recorded_by  uuid,
  recorded_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_once_per_day UNIQUE (class_id, student_id, session_date)
);
CREATE INDEX IF NOT EXISTS attendance_student_idx ON public.attendance (student_id, session_date);
CREATE INDEX IF NOT EXISTS attendance_class_date_idx ON public.attendance (class_id, session_date);

-- -- Server-side stamps (who/when cannot be supplied by the browser) ------
CREATE OR REPLACE FUNCTION public.stamp_class()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_class ON public.classes;
CREATE TRIGGER stamp_class BEFORE INSERT OR UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.stamp_class();

CREATE OR REPLACE FUNCTION public.stamp_class_enrollment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.changed_by := auth.uid();
  IF TG_OP = 'INSERT' THEN
    NEW.enrolled_at := now();
    NEW.left_at := CASE WHEN NEW.status = 'left' THEN now() END;
  ELSE
    -- The class and student of an enrolment never change; enrol again instead.
    NEW.class_id := OLD.class_id;
    NEW.student_id := OLD.student_id;
    NEW.enrolled_at := CASE WHEN NEW.status = 'active' AND OLD.status = 'left' THEN now() ELSE OLD.enrolled_at END;
    NEW.left_at := CASE WHEN NEW.status = 'left' THEN COALESCE(OLD.left_at, now()) END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_class_enrollment ON public.class_enrollments;
CREATE TRIGGER stamp_class_enrollment BEFORE INSERT OR UPDATE ON public.class_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.stamp_class_enrollment();

CREATE OR REPLACE FUNCTION public.stamp_attendance()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.class_id := OLD.class_id;
    NEW.student_id := OLD.student_id;
    NEW.session_date := OLD.session_date;
  END IF;
  IF NEW.session_date > (now() AT TIME ZONE 'Africa/Kigali')::date THEN
    RAISE EXCEPTION 'Attendance cannot be recorded for a future date';
  END IF;
  NEW.recorded_by := auth.uid();
  NEW.recorded_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_attendance ON public.attendance;
CREATE TRIGGER stamp_attendance BEFORE INSERT OR UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.stamp_attendance();

-- -- Access rules ---------------------------------------------------------
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.classes, public.class_enrollments, public.attendance FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.classes, public.class_enrollments, public.attendance TO authenticated;

-- classes
DROP POLICY IF EXISTS "Admins can view classes" ON public.classes;
CREATE POLICY "Admins can view classes" ON public.classes
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
-- Students do NOT read the classes table directly (it holds the teacher's private notes).
-- They use public.my_classes() below, which returns only the public schedule fields.
DROP POLICY IF EXISTS "Students can view their classes" ON public.classes;
DROP POLICY IF EXISTS "Admins can create classes" ON public.classes;
CREATE POLICY "Admins can create classes" ON public.classes
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can update classes" ON public.classes;
CREATE POLICY "Admins can update classes" ON public.classes
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- class_enrollments
DROP POLICY IF EXISTS "Admins can view enrolments" ON public.class_enrollments;
CREATE POLICY "Admins can view enrolments" ON public.class_enrollments
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Students can view own enrolments" ON public.class_enrollments;
CREATE POLICY "Students can view own enrolments" ON public.class_enrollments
  FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "Admins can enrol students" ON public.class_enrollments;
CREATE POLICY "Admins can enrol students" ON public.class_enrollments
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can update enrolments" ON public.class_enrollments;
CREATE POLICY "Admins can update enrolments" ON public.class_enrollments
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- attendance
DROP POLICY IF EXISTS "Admins can view attendance" ON public.attendance;
CREATE POLICY "Admins can view attendance" ON public.attendance
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Students can view own attendance" ON public.attendance;
CREATE POLICY "Students can view own attendance" ON public.attendance
  FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "Admins can record attendance" ON public.attendance;
CREATE POLICY "Admins can record attendance" ON public.attendance
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can correct attendance" ON public.attendance;
CREATE POLICY "Admins can correct attendance" ON public.attendance
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Classes the signed-in student is currently in: schedule fields only, never notes.
CREATE OR REPLACE FUNCTION public.my_classes()
RETURNS TABLE (id uuid, name text, level text, class_mode text, meeting_days smallint[],
               start_time time, end_time time, starts_on date, ends_on date, location text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.name, c.level, c.class_mode, c.meeting_days, c.start_time, c.end_time,
         c.starts_on, c.ends_on, c.location, c.status
  FROM public.classes c
  JOIN public.class_enrollments e ON e.class_id = c.id
  WHERE e.student_id = auth.uid() AND e.status = 'active' AND c.status <> 'archived'
  ORDER BY c.name
$$;
REVOKE ALL ON FUNCTION public.my_classes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_classes() TO authenticated;

COMMIT;
