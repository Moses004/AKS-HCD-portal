-- These fields are required by the state-level activity forms and service
-- payloads. The state-level tables are currently empty, so this tightens the
-- contract without transforming existing records.
ALTER TABLE public.state_hcd_activities
  ALTER COLUMN activity_code SET NOT NULL,
  ALTER COLUMN location SET NOT NULL;

ALTER TABLE public.state_hcd_activity_action_items
  ALTER COLUMN responsible_institution SET NOT NULL,
  ALTER COLUMN due_date SET NOT NULL;
