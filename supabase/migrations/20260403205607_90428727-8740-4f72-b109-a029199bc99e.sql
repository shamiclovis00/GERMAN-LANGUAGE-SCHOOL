
-- Admin can view all profiles
CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can update any profile (change level)
CREATE POLICY "Admins can update profiles"
ON public.profiles FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can view all registrations
CREATE POLICY "Admins can view all registrations"
ON public.registrations FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can update registrations (approve/reject)
CREATE POLICY "Admins can update registrations"
ON public.registrations FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admin can view all quiz results
CREATE POLICY "Admins can view all quiz results"
ON public.quiz_results FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
