-- Add marketing_consent to leads.
-- Defaults to false for all existing rows — consent capture on the public
-- lead form is a separate, future task. This column is infrastructure only.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false;
