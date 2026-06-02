
-- Add source + status columns
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'direct',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new';

-- Validation trigger for status (project convention: triggers, not CHECK)
CREATE OR REPLACE FUNCTION public.validate_lead_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status NOT IN ('new', 'contacted', 'closed') THEN
    RAISE EXCEPTION 'Invalid lead status: %, must be new|contacted|closed', NEW.status;
  END IF;
  IF NEW.source IS NULL OR length(NEW.source) > 60 THEN
    RAISE EXCEPTION 'Invalid lead source';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_lead_status_trg ON public.leads;
CREATE TRIGGER validate_lead_status_trg
BEFORE INSERT OR UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.validate_lead_status();

-- Foreign keys (idempotent)
DO $$ BEGIN
  ALTER TABLE public.leads
    ADD CONSTRAINT leads_broker_id_fkey FOREIGN KEY (broker_id)
    REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.leads
    ADD CONSTRAINT leads_listing_id_fkey FOREIGN KEY (listing_id)
    REFERENCES public.listings(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_leads_broker_id ON public.leads(broker_id);
CREATE INDEX IF NOT EXISTS idx_leads_listing_id ON public.leads(listing_id);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads(created_at DESC);

-- Broker UPDATE/DELETE policies
CREATE POLICY "Brokers can update their own leads"
ON public.leads FOR UPDATE TO authenticated
USING (broker_id = auth.uid())
WITH CHECK (broker_id = auth.uid());

CREATE POLICY "Brokers can delete their own leads"
ON public.leads FOR DELETE TO authenticated
USING (broker_id = auth.uid());
