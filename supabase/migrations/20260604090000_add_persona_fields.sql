-- Add persona / branding fields to profiles (idempotent)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS tagline        text,
  ADD COLUMN IF NOT EXISTS role_title     text,
  ADD COLUMN IF NOT EXISTS office_address text,
  ADD COLUMN IF NOT EXISTS services       jsonb NOT NULL DEFAULT '[]'::jsonb;
