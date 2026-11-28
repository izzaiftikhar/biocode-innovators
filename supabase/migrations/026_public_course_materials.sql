-- Public preview is already covered by the existing scoped policies:
-- "public preview published course assignments"
-- "public preview published assignment files"
--
-- Do not recreate broader policies here: permissive RLS policies combine
-- with OR and could bypass sequential module locking.

DROP POLICY IF EXISTS
  "public read assignments for published courses"
ON public.assignments;

DROP POLICY IF EXISTS
  "public read published course problem attachments"
ON storage.objects;