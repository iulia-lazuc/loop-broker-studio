-- Listings table: one row per property, owned by a broker.
-- This migration was missing from the original set — the table was created
-- via the Lovable UI and never captured. Added to allow fresh-DB bootstrap.
CREATE TABLE IF NOT EXISTS public.listings (
  id               UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  broker_id        UUID        NOT NULL,
  title            TEXT        NOT NULL,
  reference_id     TEXT,
  price            NUMERIC,
  location         TEXT,
  description      TEXT,
  photo_urls       TEXT[]      NOT NULL DEFAULT '{}',
  status           TEXT        NOT NULL DEFAULT 'active',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  show_contact_cta BOOLEAN     NOT NULL DEFAULT true,
  currency         TEXT        NOT NULL DEFAULT 'EUR'
);

GRANT SELECT ON public.listings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listings TO authenticated;
GRANT ALL ON public.listings TO service_role;

ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS listings_broker_id_idx ON public.listings USING btree (broker_id);
CREATE INDEX IF NOT EXISTS listings_status_idx    ON public.listings USING btree (status);

CREATE POLICY "Public can view active listings"
  ON public.listings FOR SELECT
  USING (status = 'active');

CREATE POLICY "Brokers can view their own listings"
  ON public.listings FOR SELECT TO authenticated
  USING (broker_id = auth.uid());

CREATE POLICY "Brokers can insert their own listings"
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (broker_id = auth.uid());

CREATE POLICY "Brokers can update their own listings"
  ON public.listings FOR UPDATE TO authenticated
  USING  (broker_id = auth.uid())
  WITH CHECK (broker_id = auth.uid());

CREATE POLICY "Brokers can delete their own listings"
  ON public.listings FOR DELETE TO authenticated
  USING (broker_id = auth.uid());
