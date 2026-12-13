-- Keep the target-performance view read-only for application users.
-- The frontend only reads this derived reporting view; writes belong on
-- hcd_indicator_targets and are protected by that table's own RLS policies.
REVOKE ALL PRIVILEGES ON TABLE public.hcd_lga_target_performance FROM authenticated;
GRANT SELECT ON TABLE public.hcd_lga_target_performance TO authenticated;

-- The private schema is not exposed to PostgREST and anon has no USAGE,
-- but remove the redundant direct EXECUTE grants as defense in depth.
REVOKE EXECUTE ON FUNCTION private.aks_hcd_current_role() FROM anon;
REVOKE EXECUTE ON FUNCTION private.aks_hcd_current_lga() FROM anon;
