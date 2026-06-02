-- Enable pg_net for HTTP calls from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Trigger function: POST the new lead row to the Edge Function.
-- Best-effort: wrapped in BEGIN/EXCEPTION so insert never fails.
CREATE OR REPLACE FUNCTION public.notify_broker_on_lead()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  BEGIN
    PERFORM net.http_post(
      url := 'https://rnqpktbkcxoembvlglgy.supabase.co/functions/v1/notify-broker-lead',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object(
        'type', 'INSERT',
        'table', 'leads',
        'schema', 'public',
        'record', to_jsonb(NEW)
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE LOG 'notify_broker_on_lead: http_post failed: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_broker_on_lead ON public.leads;
CREATE TRIGGER trg_notify_broker_on_lead
AFTER INSERT ON public.leads
FOR EACH ROW
EXECUTE FUNCTION public.notify_broker_on_lead();