-- UNDO for 20261225140000_server_graded_assessments_and_chat.sql
-- Emergency use only: brings back browser-calculated scores (students could
-- send any score). Keeps the question bank, all quiz results and chat data so
-- the migration can be re-applied later without losing anything.

DROP FUNCTION IF EXISTS public.mark_conversation_read(uuid);
DROP TRIGGER IF EXISTS stamp_chat_message ON public.chat_messages;
DROP FUNCTION IF EXISTS public.stamp_chat_message();

DROP FUNCTION IF EXISTS public.submit_assessment(text, integer[]);
DROP FUNCTION IF EXISTS public.get_weekly_assignment();
DROP FUNCTION IF EXISTS public.get_assessment(text);
DROP FUNCTION IF EXISTS public.current_assignment_id(text);
DROP FUNCTION IF EXISTS public.assessment_week_number();

DROP POLICY IF EXISTS "Users can insert own quiz results" ON public.quiz_results;
CREATE POLICY "Users can insert own quiz results" ON public.quiz_results
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
