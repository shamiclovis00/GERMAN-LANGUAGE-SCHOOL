-- Harden registrations and live-chat insert rules.
-- Approved by the project owner on 2026-12-25.
-- Only tightens existing policies: no data is changed or deleted, RLS stays enabled.

-- ── Registrations ────────────────────────────────────────────────────────────
-- Before: WITH CHECK (true) let anyone insert a row already marked 'approved'
-- or attached to another user's account.
-- The Register page inserts user_id = own id (or NULL when signed out) and
-- leaves status to its 'pending' default, so it keeps working.
DROP POLICY IF EXISTS "Anyone can insert registration" ON public.registrations;
CREATE POLICY "Anyone can insert registration"
  ON public.registrations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND (user_id IS NULL OR user_id = auth.uid())
  );

-- Only admins may change registrations, and the result must still pass the
-- admin check (explicit WITH CHECK instead of relying on the USING default).
DROP POLICY IF EXISTS "Admins can update registrations" ON public.registrations;
CREATE POLICY "Admins can update registrations"
  ON public.registrations FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Allowed status values. NOT VALID: enforced for new and changed rows only,
-- so any unusual existing value is kept (run the review query to find them).
ALTER TABLE public.registrations
  DROP CONSTRAINT IF EXISTS registrations_status_check;
ALTER TABLE public.registrations
  ADD CONSTRAINT registrations_status_check
  CHECK (status IN ('pending', 'approved', 'rejected')) NOT VALID;

-- ── Live chat ────────────────────────────────────────────────────────────────
-- Before: a student could insert a message with is_admin = true and appear as
-- "Admin" in their own conversation.
DROP POLICY IF EXISTS "Users can insert own messages" ON public.chat_messages;
CREATE POLICY "Users can insert own messages"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND is_admin = false);

-- Admin replies: unchanged in effect, recreated so the rule is explicit that an
-- admin reply is stored in the student's conversation (user_id = student).
DROP POLICY IF EXISTS "Admins can insert messages" ON public.chat_messages;
CREATE POLICY "Admins can insert messages"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
