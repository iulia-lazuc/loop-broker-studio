
The `public.leads` table and basic RLS already exist from an earlier prompt. This plan closes the remaining gaps from the spec: add `source` + `status`, harden RLS (UPDATE/DELETE for broker only), and expose a clean slug-based public submission endpoint so the externally-hosted landing page only needs the broker's slug (never the raw `broker_id`).

## 1. Migration — extend `public.leads`

- Add `source text not null default 'direct'` (single attribution channel, e.g. `instagram`, `tiktok`, `facebook`, `direct`). The existing `utm_*` columns stay as detailed breadcrumbs.
- Add `status text not null default 'new'` with a validation trigger restricting it to `new | contacted | closed` (project convention is triggers, not CHECK constraints).
- Add missing FKs: `broker_id → auth.users(id) ON DELETE CASCADE`, `listing_id → public.listings(id) ON DELETE SET NULL`.
- Add indexes: `(broker_id)`, `(listing_id)`, `(created_at desc)`.
- Add RLS policies (currently missing):
  - `UPDATE` — `broker_id = auth.uid()` (lets broker change `status` later).
  - `DELETE` — `broker_id = auth.uid()`.
- Tighten the existing anon `INSERT` policy to also bound `source` length and require `broker_id IS NOT NULL`. Anon still cannot `SELECT`.

## 2. Public submission endpoint — `src/routes/api/public/leads.ts`

TanStack server route (POST). The external landing page calls this with the broker's slug, never the UUID.

- Validate body with zod: `slug` (1–80, `^[a-z0-9-]+$`), `listing_id?` (uuid), `name` (1–120), `phone` (4–40, digits/`+()-. `), `preferred_window?` (≤120), `message?` (≤2000), `source?` (≤60, default `'direct'`), plus optional UTM/referrer fields.
- Resolve `broker_id` server-side from `profiles.slug` using `supabaseAdmin`. Return 404 if slug not found.
- If `listing_id` provided, verify it belongs to that broker and `status='active'` (else 400).
- Insert the lead with `supabaseAdmin` (bypasses RLS cleanly for the verified payload).
- Permissive CORS (`Access-Control-Allow-Origin: *`, handle `OPTIONS`) so the externally-hosted page can POST cross-origin.
- Return `{ ok: true, id }` on success, `{ ok: false, error }` on failure with appropriate status codes.

## 3. Update in-app `LeadForm`

Switch `src/components/LeadForm.tsx` to POST `/api/public/leads` (same contract the external page will use) instead of inserting via the JS client directly. Pass `slug` (new prop), the captured UTM/referrer payload, and `source = utm_source || 'direct'`. Confirmation screen + WhatsApp handoff stay unchanged.

Pass `brokerSlug` from `src/routes/$brokerSlug.index.tsx` and `src/routes/$brokerSlug.listing.$listingId.tsx` through `BrokerCTAs` → `LeadForm`.

## Out of scope (per prompt)

- Broker email notification on new lead.
- Leads dashboard UI in Loop Studio.
- Story-image sharing.

## Technical notes

- `source` is a deliberately denormalized single-channel field for fast grouping in the future dashboard; the granular `utm_*` columns remain for forensic detail.
- Using a server route (not `createServerFn`) because the caller is an external origin with a fixed HTTP contract — matches the project's `/api/public/*` convention.
- `supabaseAdmin` is safe here: the route validates input, resolves slug→broker_id itself, and never returns lead data.
