-- Keep the cleanup RPC SECURITY INVOKER and use private, caller-scoped role helpers.
-- The table's INSERT RLS policy also uses those private helpers.
CREATE OR REPLACE FUNCTION public.enqueue_superseded_storage_object(
  p_storage_path text,
  p_activity_id text DEFAULT NULL,
  p_lga_id text DEFAULT NULL,
  p_reason text DEFAULT 'superseded_evidence_replacement'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_role text;
  v_user_lga text;
  v_display_name text;
  v_queue_id uuid;
  v_path_parts text[];
  v_activity_lga text;
  v_reason text;
  v_owned boolean := false;
BEGIN
  v_role := private.aks_hcd_current_role();
  v_user_lga := private.aks_hcd_current_lga();

  IF auth.uid() IS NULL OR v_role NOT IN ('lga_admin', 'state_admin') THEN
    RAISE EXCEPTION 'Unauthorized: an approved LGA Desk Officer or State Administrator is required.';
  END IF;

  IF p_storage_path IS NULL OR length(p_storage_path) > 1024
     OR p_storage_path LIKE '/%' OR p_storage_path LIKE '%\\%'
     OR p_storage_path ~ '(^|/)\.\.?(/|$)' THEN
    RAISE EXCEPTION 'Invalid storage path.';
  END IF;

  v_path_parts := string_to_array(p_storage_path, '/');
  IF array_length(v_path_parts, 1) <> 3
     OR v_path_parts[2] IS DISTINCT FROM p_activity_id
     OR coalesce(v_path_parts[1], '') = ''
     OR coalesce(v_path_parts[3], '') = ''
     OR coalesce(p_activity_id, '') = '' THEN
    RAISE EXCEPTION 'Storage path must identify one activity and one file.';
  END IF;

  IF v_path_parts[1] = 'state-level' THEN
    IF v_role <> 'state_admin' OR p_lga_id IS NOT NULL
       OR p_activity_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'State-level cleanup must be queued by a State Administrator and identify a state activity.';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.state_hcd_activities AS a
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(a.evidence_files, '[]'::jsonb)) AS evidence(item)
      WHERE a.id = p_activity_id::uuid
        AND coalesce(evidence.item->>'storagePath', evidence.item->>'file_path') = p_storage_path
    ) INTO v_owned;
    IF NOT v_owned THEN
      RAISE EXCEPTION 'Storage path is not registered as evidence for the supplied state activity.';
    END IF;
  ELSE
    SELECT a.lga_id, (
      EXISTS (
        SELECT 1 FROM jsonb_array_elements(coalesce(a.media_assets, '[]'::jsonb)) AS evidence(item)
        WHERE coalesce(evidence.item->>'storagePath', evidence.item->>'file_path') = p_storage_path
      ) OR a.attendance_registry_url = p_storage_path
    ) INTO v_activity_lga, v_owned
    FROM public.activities AS a
    WHERE a.lga_id = v_path_parts[1] AND a.lga_id = p_lga_id
      AND (
        EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(a.media_assets, '[]'::jsonb)) AS evidence(item)
          WHERE coalesce(evidence.item->>'storagePath', evidence.item->>'file_path') = p_storage_path
        ) OR a.attendance_registry_url = p_storage_path
      )
    LIMIT 1;
    IF v_activity_lga IS NULL OR NOT v_owned THEN
      RAISE EXCEPTION 'Storage path is not registered against an activity in the supplied LGA.';
    END IF;
    IF v_role = 'lga_admin' AND (v_user_lga IS NULL OR v_activity_lga <> v_user_lga) THEN
      RAISE EXCEPTION 'Cross-LGA violation: cleanup is limited to the caller assigned LGA.';
    END IF;
  END IF;

  v_reason := coalesce(nullif(trim(p_reason), ''), 'superseded_evidence_replacement');
  IF length(v_reason) > 120 THEN RAISE EXCEPTION 'Cleanup reason is too long.'; END IF;

  SELECT up.display_name INTO v_display_name
  FROM public.user_profiles AS up WHERE up.user_id = auth.uid() LIMIT 1;

  INSERT INTO public.storage_cleanup_queue (
    bucket_id, storage_path, activity_id, lga_id, reason, status, queued_by, queued_by_name
  ) VALUES (
    'hcd-evidence-vault', p_storage_path, p_activity_id,
    CASE WHEN v_path_parts[1] = 'state-level' THEN NULL ELSE v_activity_lga END,
    v_reason, 'pending', auth.uid(), coalesce(v_display_name, 'Authorized Officer')
  ) RETURNING id INTO v_queue_id;

  RETURN jsonb_build_object('success', true, 'queue_id', v_queue_id, 'storage_path', p_storage_path);
END;
$function$;

DROP POLICY IF EXISTS storage_cleanup_queue_authorized_insert ON public.storage_cleanup_queue;
CREATE POLICY storage_cleanup_queue_authorized_insert
ON public.storage_cleanup_queue FOR INSERT TO authenticated
WITH CHECK (
  private.aks_hcd_current_role() = 'state_admin'
  OR (
    private.aks_hcd_current_role() = 'lga_admin'
    AND lga_id IS NOT NULL
    AND lga_id = private.aks_hcd_current_lga()
  )
);
