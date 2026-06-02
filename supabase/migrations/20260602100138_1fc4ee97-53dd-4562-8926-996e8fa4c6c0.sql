
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS enable_whatsapp boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS enable_call boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS enable_appointment boolean NOT NULL DEFAULT true;

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS show_contact_cta boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'EUR';
