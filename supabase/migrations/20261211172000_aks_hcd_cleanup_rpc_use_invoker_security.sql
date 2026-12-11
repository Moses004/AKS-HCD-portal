-- The cleanup RPC now runs with caller privileges. Its INSERT is governed by
-- storage_cleanup_queue grants and RLS, rather than SECURITY DEFINER privilege escalation.
ALTER FUNCTION public.enqueue_superseded_storage_object(text, text, text, text) SECURITY INVOKER;
