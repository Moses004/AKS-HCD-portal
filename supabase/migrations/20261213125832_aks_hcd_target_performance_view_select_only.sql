-- Restore least-privilege view grants after recreating the target-performance view.
REVOKE ALL PRIVILEGES ON TABLE public.hcd_lga_target_performance FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hcd_lga_target_performance TO authenticated;
