-- AKS-HCD production hardening: align activity deletion UI/RLS and validate cleanup ownership.
-- LGA Desk Workers cannot delete activities under the existing RLS policy; only State Admins can.
-- Keep the database policy as-is and remove the misleading LGA delete affordance in the frontend.

CREATE OR REPLACE FUNCTION public.enqueue_superseded_storage_object(
  p_storage_path text,
  p_activity_id text DEFAULT NULL,
  p_lga_id text DEFAULT NULL,
  p_reason text DEFAULT 'superseded_evidence_replacement'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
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
BEGIN
  v_role := public.aks_hcd_current_role();
  v_user_lga := public.aks_hcd_current_lga();

  IF auth.uid() IS NULL OR v_role NOT IN ('lga_admin', 'state_admin') THEN
    RAISE EXCEPTION 'Unauthorized: an approved LGA Desk Officer or State Administrator is required.';
  END IF;

  IF p_storage_path IS NULL
     OR length(p_storage_path) > 1024
     OR p_storage_path LIKE '/%'
     OR p_storage_path LIKE '%\\%'
     OR p_storage_path ~ '(^|/)\.\.?(/|$)'
  THEN
    RAISE EXCEPTION 'Invalid storage path.';
  END IF;

  v_path_parts := string_to_array(p_storage_path, '/');
  IF array_length(v_path_parts, 1) <> 3
     OR v_path_parts[2] IS DISTINCT FROM p_activity_id
     OR coalesce(v_path_parts[1], '') = ''
     OR coalesce(v_path_parts[3], '') = ''
     OR coalesce(p_activity_id, '') = ''
  THEN
    RAISE EXCEPTION 'Storage path must identify one activity and one file.';
  END IF;

  IF v_path_parts[1] = 'state-level' THEN
    IF v_role <> 'state_admin'
       OR p_lga_id IS NOT NULL
       OR p_activity_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR NOT EXISTS (
         SELECT 1
         FROM public.state_hcd_activities AS a
         WHERE a.id = p_activity_id::uuid
       )
    THEN
      RAISE EXCEPTION 'State-level cleanup must reference an existing state activity and be queued by a State Administrator.';
    END IF;
  ELSE
    SELECT a.lga_id
      INTO v_activity_lga
    FROM public.activities AS a
    WHERE a.id = p_activity_id
      AND a.lga_id = v_path_parts[1]
      AND a.lga_id = p_lga_id;

    IF v_activity_lga IS NULL THEN
      RAISE EXCEPTION 'Storage path does not belong to the supplied activity and LGA.';
    END IF;

    IF v_role = 'lga_admin'
       AND (v_user_lga IS NULL OR v_activity_lga <> v_user_lga)
    THEN
      RAISE EXCEPTION 'Cross-LGA violation: cleanup is limited to the caller assigned LGA.';
    END IF;
  END IF;

  v_reason := coalesce(nullif(trim(p_reason), ''), 'superseded_evidence_replacement');
  IF length(v_reason) > 120 THEN
    RAISE EXCEPTION 'Cleanup reason is too long.';
  END IF;

  SELECT up.display_name
    INTO v_display_name
  FROM public.user_profiles AS up
  WHERE up.user_id = auth.uid()
  LIMIT 1;

  INSERT INTO public.storage_cleanup_queue (
    bucket_id, storage_path, activity_id, lga_id, reason,
    status, queued_by, queued_by_name
  ) VALUES (
    'hcd-evidence-vault',
    p_storage_path,
    p_activity_id,
    CASE WHEN v_path_parts[1] = 'state-level' THEN NULL ELSE v_activity_lga END,
    v_reason,
    'pending',
    auth.uid(),
    coalesce(v_display_name, 'Authorized Officer')
  )
  RETURNING id INTO v_queue_id;

  RETURN jsonb_build_object(
    'success', true,
    'queue_id', v_queue_id,
    'storage_path', p_storage_path
  );
END;
$function$;

-- Public may read active pillar definitions, but must not receive write or table-maintenance grants.
REVOKE ALL PRIVILEGES ON TABLE public.hcd_pillars FROM anon;
GRANT SELECT ON TABLE public.hcd_pillars TO anon;

-- The cleanup queue is administrative and must not be directly accessible to anonymous clients.
REVOKE ALL PRIVILEGES ON TABLE public.storage_cleanup_queue FROM anon;

-- Preserve authenticated RPC use with strict ownership checks in the function.
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) TO service_role;
