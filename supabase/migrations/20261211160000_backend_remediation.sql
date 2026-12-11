-- AKS-HCD backend remediation (apply to production only after staging verification)
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO service_role;

-- Separate role-specific policies preserve published public access and avoid policy overlap.
DROP POLICY IF EXISTS state_hcd_activities_read_published ON public.state_hcd_activities;
DROP POLICY IF EXISTS state_hcd_activities_select_state_admin ON public.state_hcd_activities;
CREATE POLICY state_hcd_activities_select_published_anon
ON public.state_hcd_activities FOR SELECT TO anon USING (status = 'published');
CREATE POLICY state_hcd_activities_select_published_or_state_admin
ON public.state_hcd_activities FOR SELECT TO authenticated
USING (
  status = 'published'
  OR ((SELECT private.aks_hcd_current_role()) = 'state_admin' AND (SELECT auth.uid()) IS NOT NULL)
);

DROP POLICY IF EXISTS state_hcd_action_items_select_published_public ON public.state_hcd_activity_action_items;
DROP POLICY IF EXISTS state_hcd_action_items_select_state_admin ON public.state_hcd_activity_action_items;
CREATE POLICY state_hcd_action_items_select_published_anon
ON public.state_hcd_activity_action_items FOR SELECT TO anon
USING (
  EXISTS (
    SELECT 1 FROM public.state_hcd_activities AS a
    WHERE a.id = state_hcd_activity_action_items.activity_id AND a.status = 'published'
  )
);
CREATE POLICY state_hcd_action_items_select_published_or_state_admin
ON public.state_hcd_activity_action_items FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.state_hcd_activities AS a
    WHERE a.id = state_hcd_activity_action_items.activity_id AND a.status = 'published'
  )
  OR ((SELECT private.aks_hcd_current_role()) = 'state_admin' AND (SELECT auth.uid()) IS NOT NULL)
);

-- Leaked-password protection is intentionally not changed.
