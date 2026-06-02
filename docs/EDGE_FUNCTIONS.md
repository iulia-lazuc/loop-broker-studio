# Edge functions

## `notify-broker-lead`

Source: `supabase/functions/notify-broker-lead/index.ts`

### Purpose
Email the broker as soon as a new lead is captured, using Resend.

### Trigger
Fired by an `AFTER INSERT` trigger on `public.leads` (`notify_broker_on_lead` DB function), which `POST`s the new row to the function URL:

```
https://<project-ref>.supabase.co/functions/v1/notify-broker-lead
```

Payload shape (Supabase DB-webhook style):
```json
{ "type": "INSERT", "table": "leads", "schema": "public", "record": { ...lead } }
```

The function ignores the payload body for security and **re-fetches the lead by id from Postgres** using the service-role client. This prevents spoofed payloads from sending arbitrary emails.

### What it reads (all via service role, bypassing RLS)
1. `leads` — re-fetches the just-inserted row by `id`.
2. `profiles` — looks up `public_email` and `full_name` for `broker_id`.
3. `auth.users` (via `admin.auth.admin.getUserById`) — fallback email if `profiles.public_email` is empty.
4. `listings` — looks up `title` for `listing_id` (if present) to enrich the subject line.

### What it sends
A small HTML email to the broker with:
- Lead name, phone, preferred window, message, source, received timestamp (Europe/Bucharest).
- Tap-to-call link (`tel:`) and WhatsApp link (`https://wa.me/`).

### Required secrets
Set in Supabase Dashboard → Project Settings → Edge Functions → Secrets. **Never** put any of these in the frontend `.env`.

| Secret                       | Purpose                                                                |
| ---------------------------- | ---------------------------------------------------------------------- |
| `SUPABASE_URL`               | Auto-provided by Supabase runtime                                      |
| `SUPABASE_SERVICE_ROLE_KEY`  | Auto-provided. Bypasses RLS for the re-fetch / admin auth lookup       |
| `RESEND_API_KEY`             | Resend API key (required to actually send mail)                        |
| `LEAD_FROM_ADDRESS`          | Sender, e.g. `"Loop Studio <noreply@yourdomain.com>"` (defaults to `onboarding@resend.dev`) |
| `RESEND_LEAD_TEMPLATE_ID`    | *(optional)* Reserved for a future Resend template-based variant       |

### Failure policy (CRITICAL)

> **Email failure must never block the lead insert.**

This is enforced in two layers:
1. The DB trigger (`notify_broker_on_lead`) wraps `net.http_post` in `BEGIN/EXCEPTION WHEN OTHERS` and only logs on failure.
2. The function itself catches every error path (missing lead id, lead not found, no broker email, missing `RESEND_API_KEY`, Resend non-200, unexpected exception) and **always returns HTTP 200** with `{ ok: false, error }` so Supabase does not retry-storm and the user's submission remains successful.

If you change this function, keep that contract: never throw, always 200, log errors to function logs.

### Local invocation / debugging
- Logs: Supabase Dashboard → Edge Functions → `notify-broker-lead` → Logs.
- Manually re-fire for a given lead by `POST`ing `{"record":{"id":"<lead-uuid>"}}` to the function URL with the project anon or service key.
