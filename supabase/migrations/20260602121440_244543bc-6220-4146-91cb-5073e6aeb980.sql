-- Test lead insertion to verify notify-broker-lead trigger + email sender domain
INSERT INTO public.leads (broker_id, name, phone, source, message)
VALUES (
  '6f9e8188-67e0-42e2-8f31-6ce6112294ba',
  'Test Lead — Sender Verify',
  '+40700000000',
  'verify-test',
  'Verifying notify-broker-lead trigger fires and email sends from send@loop-studio.ro'
);