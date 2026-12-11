-- AKS-HCD backend remediation (apply to production only after staging verification)
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO service_role;

-- Preserve intended visibility while removing overlapping permissive SELECT policies.
-- Anonymous users: published records only. Authenticated State Admin: all records.
DROP POLICY IF EXISTS state_hcd_activities_read_published ON public.state_hcd_activities;
DROP POLICY IF EXISTS state_hcd_activities_select_state_admin ON public.state_hcd_activities;
CREATE POLICY state_hcd_activities_select_public_or_state_admin
ON public.state_hcd_activities FOR SELECT TO anon, authenticated
USING (
  status = 'published'
  OR ((SELECT private.aks_hcd_current_role()) = 'state_admin' AND (SELECT auth.uid()) IS NOT NULL)
);

DROP POLICY IF EXISTS state_hcd_action_items_select_published_public ON public.state_hcd_activity_action_items;
DROP POLICY IF EXISTS state_hcd_action_items_select_state_admin ON public.state_hcd_activity_action_items;
CREATE POLICY state_hcd_action_items_select_public_or_state_admin
ON public.state_hcd_activity_action_items FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.state_hcd_activities AS a
    WHERE a.id = state_hcd_activity_action_items.activity_id AND a.status = 'published'
  )
  OR ((SELECT private.aks_hcd_current_role()) = 'state_admin' AND (SELECT auth.uid()) IS NOT NULL)
);

-- Leaked-password protection is intentionally not changed.
