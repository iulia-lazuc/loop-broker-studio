# Loop Studio

Loop Studio is a **mobile-first headless CMS for real-estate brokers**. Brokers sign in to a minimal admin (Apple-style, mostly white, generous whitespace) to manage their **profile**, **listings** (with photos), and incoming **leads**. Public broker landing pages and per-listing pages are **rendered by a separate frontend** that reads this data over the Supabase anon key (public read contract documented below).

This repository contains the admin app + the backend (Postgres schema, RLS, storage, edge function for lead notifications).

---

## Tech stack

| Layer        | Tech                                                                 |
| ------------ | -------------------------------------------------------------------- |
| Framework    | **TanStack Start v1** (React 19, file-based routing, server fns)     |
| Build tool   | **Vite 7**                                                           |
| Styling      | **Tailwind CSS v4** (via `@tailwindcss/vite`, tokens in `src/styles.css`) |
| UI primitives| shadcn/ui + Radix UI                                                 |
| Data fetch   | `@tanstack/react-query` v5                                           |
| Backend      | **Supabase** — Postgres, Auth, Storage, Edge Functions               |
| Email        | **Resend** (transactional, called from the edge function)            |
| Deploy target| Edge runtime (Cloudflare Workers via Nitro)                          |

See `package.json` for exact versions.

---

## Local development

### 1. Install

```bash
bun install     # or: npm install / pnpm install
```

### 2. Environment variables

Copy `.env.example` to `.env` and fill in the **publishable** (anon) values:

```bash
cp .env.example .env
```

Only the public Supabase URL + anon key go in `.env`. **Never** put the service-role key or Resend API key in the frontend env — they live exclusively as Supabase Edge Function secrets.

### 3. Run

```bash
bun run dev      # vite dev server
bun run build    # production build
bun run preview  # preview built output
bun run lint
```

---

## Database schema

All tables live in the `public` schema. RLS is enabled on all of them. Standard fields (`id uuid PK`, `created_at`, `updated_at`) are present on every table; only domain fields are listed below in detail. The full SQL source of truth is in [`docs/SCHEMA.md`](docs/SCHEMA.md).

### `profiles` — one row per broker (PK = `auth.users.id`)

| Column                | Type    | Notes                                                  |
| --------------------- | ------- | ------------------------------------------------------ |
| `id`                  | uuid    | PK, equals `auth.users.id`                             |
| `slug`                | text    | Unique URL slug (lowercased, validated, reserved-list) |
| `full_name`           | text    |                                                        |
| `brand_name`          | text    |                                                        |
| `phone`               | text    | E.164-ish, used for Call / WhatsApp                    |
| `public_email`        | text    | Used by edge function to email broker                  |
| `bio`                 | text    |                                                        |
| `avatar_url`          | text    | Supabase Storage URL                                   |
| `logo_url`            | text    | Supabase Storage URL                                   |
| `instagram_url`       | text    |                                                        |
| `facebook_url`        | text    |                                                        |
| `tiktok_url`          | text    |                                                        |
| `linkedin_url`        | text    |                                                        |
| `website_url`         | text    |                                                        |
| `enable_whatsapp`     | bool    | Default `true` — show WhatsApp CTA                     |
| `enable_call`         | bool    | Default `true` — show Call CTA                         |
| `enable_appointment`  | bool    | Default `true` — show Book-appointment CTA             |

### `listings` — one row per property

| Column             | Type      | Notes                                            |
| ------------------ | --------- | ------------------------------------------------ |
| `id`               | uuid      | PK                                               |
| `broker_id`        | uuid      | Owner — `auth.users.id`                          |
| `title`            | text      |                                                  |
| `reference_id`     | text      | Broker-defined reference / MLS code              |
| `price`            | numeric   |                                                  |
| `currency`         | text      | Default `'EUR'`                                  |
| `location`         | text      |                                                  |
| `description`      | text      |                                                  |
| `photo_urls`       | text[]    | Ordered. URLs from the `listing-photos` bucket   |
| `status`           | text      | `'active'` (default) \| `'inactive'`             |
| `show_contact_cta` | bool      | Default `true` — render contact CTAs on this listing |

### `leads` — submissions from public landing pages

| Column              | Type | Notes                                                  |
| ------------------- | ---- | ------------------------------------------------------ |
| `id`                | uuid | PK                                                     |
| `broker_id`         | uuid | Required — landing page must include this              |
| `listing_id`        | uuid | Optional — when the lead came from a listing page      |
| `name`              | text | Required, 1–120 chars                                  |
| `phone`             | text | Required, 4–40 chars                                   |
| `preferred_window`  | text | Optional, ≤120 chars                                   |
| `message`           | text | Optional, ≤2000 chars                                  |
| `status`            | text | `'new'` (default) \| `'contacted'` \| `'closed'`       |
| `source`            | text | Default `'direct'`; landing page passes `utm_source`   |
| `utm_source` … `utm_content` | text | Captured client-side at landing               |
| `referrer`, `landing_path`, `user_agent` | text | Attribution context              |

### Storage bucket

- **`listing-photos`** — **public-read**. Brokers upload listing photos here; the resulting public URLs are stored in `listings.photo_urls`.

---

## Security / RLS model

| Role              | Where it's used                                                       |
| ----------------- | --------------------------------------------------------------------- |
| `anon`            | Frontends (admin + external landing pages). Only the **anon / publishable key** ships to the browser. |
| `authenticated`   | Brokers signed in to the admin                                        |
| `service_role`    | **Edge functions only.** Never imported by client code. Lives in `src/integrations/supabase/client.server.ts` (server-only) and in Supabase function env. |

### Per-table policies (summary)

**`profiles`**
- Public `SELECT` — anyone (anon included) can read all profile rows. The contract is that profile rows contain only public, broker-chosen fields.
- `INSERT` / `UPDATE`: only the authenticated broker, scoped to `id = auth.uid()`.
- No `DELETE`.

**`listings`**
- Public `SELECT` only where `status = 'active'`.
- Authenticated brokers can `SELECT` / `INSERT` / `UPDATE` / `DELETE` only their own rows (`broker_id = auth.uid()`), including inactive ones.

**`leads`**
- `INSERT` allowed for **`anon` and `authenticated`** (landing-page submissions). Length checks are enforced in the policy `WITH CHECK` (name 1–120, phone 4–40, preferred_window ≤120, message ≤2000).
- **No public `SELECT`.** Brokers `SELECT` / `UPDATE` / `DELETE` only their own leads (`broker_id = auth.uid()`).

**Server side**
- `notify-broker-lead` (edge function) uses the **service role** to re-fetch the just-inserted lead, resolve broker email, and send via Resend. Email failures are logged but **never block the insert** (the function always returns 200).

---

## Public read contract (anon key)

An external landing page should use the **Supabase anon key only** and is expected to consume exactly these fields, resolved by broker `slug`:

### Profile (`profiles`, by `slug`)
`id`, `slug`, `full_name`, `brand_name`, `phone`, `public_email`, `bio`, `avatar_url`, `logo_url`, `instagram_url`, `facebook_url`, `tiktok_url`, `linkedin_url`, `website_url`, `enable_whatsapp`, `enable_call`, `enable_appointment`

### Listings (`listings`, where `broker_id = profile.id AND status = 'active'`)
`id`, `title`, `reference_id`, `price`, `currency`, `location`, `description`, `photo_urls`, `show_contact_cta`, `created_at`

Anything **not** in these lists must not be relied on from the public side (and RLS will block it anyway for `leads` and inactive listings).

---

## Connecting a custom landing page

1. **Resolve the broker by slug** (anon key):
   ```ts
   const { data: profile } = await supabase
     .from('profiles')
     .select('id, full_name, brand_name, phone, public_email, bio, avatar_url, logo_url, instagram_url, facebook_url, tiktok_url, linkedin_url, website_url, enable_whatsapp, enable_call, enable_appointment')
     .eq('slug', slug)
     .maybeSingle();
   ```
2. **Load active listings**:
   ```ts
   const { data: listings } = await supabase
     .from('listings')
     .select('id, title, reference_id, price, currency, location, description, photo_urls, show_contact_cta, created_at')
     .eq('broker_id', profile.id)
     .eq('status', 'active')
     .order('created_at', { ascending: false });
   ```
3. **Render contact CTAs** conditionally:
   - WhatsApp button → only if `profile.enable_whatsapp`
   - Call button → only if `profile.enable_call`
   - Appointment CTA → only if `profile.enable_appointment`
   - On a listing page, only show the above block if `listing.show_contact_cta` is true.
4. **Submit leads** via anon `INSERT` into `leads`:
   ```ts
   await supabase.from('leads').insert({
     broker_id: profile.id,
     listing_id: listing?.id ?? null,
     name, phone,
     preferred_window, message,
     source: new URLSearchParams(location.search).get('utm_source') ?? 'direct',
   });
   ```
   The `WITH CHECK` policy enforces length limits; surface validation errors to the user.

Full integration guide with copy-pasteable code: [`docs/LANDING_PAGE_INTEGRATION.md`](docs/LANDING_PAGE_INTEGRATION.md).

---

## Lead flow (end-to-end)

```
Landing page (anon key)
   │  insert into public.leads { broker_id, name, phone, ... , source = utm_source }
   ▼
Postgres RLS policy "Anyone can submit a lead" (length-checked)
   │
   ▼
DB trigger / webhook  ──►  Edge Function: notify-broker-lead
                              │
                              │ re-fetch lead via service-role (anti-spoof)
                              │ resolve broker email (profiles.public_email → auth.users.email)
                              │ look up listing title (optional)
                              ▼
                          Resend API → email broker
                          (failures logged, never block the lead)
```

### Attribution

The landing page reads `utm_source` from the URL and stores it as `leads.source`. Additional `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `referrer`, `landing_path`, and `user_agent` columns are available — see `src/lib/attribution.ts` for the reference implementation.

---

## Repo layout

```
src/
  routes/                    # TanStack Start file-based routes
    _authenticated/          # Broker admin (dashboard, leads, listings, profile)
    $brokerSlug.index.tsx    # (admin-internal preview)
    api/public/leads.ts      # Public POST endpoint (optional alt to direct insert)
  integrations/supabase/     # client.ts (browser, anon) + client.server.ts (service role, server only)
  lib/                       # attribution, slug helpers, auth context
  components/                # LeadForm, ListingForm, BrokerCTAs, etc.
supabase/
  functions/notify-broker-lead/
  migrations/
docs/                        # SCHEMA.md, LANDING_PAGE_INTEGRATION.md, EDGE_FUNCTIONS.md
```

---

## Further docs

- [`docs/SCHEMA.md`](docs/SCHEMA.md) — full schema + RLS (source of truth)
- [`docs/LANDING_PAGE_INTEGRATION.md`](docs/LANDING_PAGE_INTEGRATION.md) — build a custom landing page against this backend
- [`docs/EDGE_FUNCTIONS.md`](docs/EDGE_FUNCTIONS.md) — `notify-broker-lead` reference
