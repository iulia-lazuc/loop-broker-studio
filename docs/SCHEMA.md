# Database schema & security model

Source of truth for the Loop Studio Postgres schema, RLS policies, triggers, and storage. All tables are in the `public` schema with RLS enabled.

---

## Roles

| Role             | Used by                                                          |
| ---------------- | ---------------------------------------------------------------- |
| `anon`           | Unauthenticated browser sessions (landing pages, public reads, lead submit) |
| `authenticated` | Signed-in brokers (admin app)                                    |
| `service_role`   | Edge functions ONLY — bypasses RLS                               |

---

## Table: `profiles`

One row per broker. `id` equals `auth.users.id` (no FK to auth schema).

| Column                | Type        | Null | Default | Notes                                  |
| --------------------- | ----------- | ---- | ------- | -------------------------------------- |
| `id`                  | uuid        | no   |         | PK; equals `auth.users.id`             |
| `slug`                | text        | yes  |         | Lowercased, unique URL slug            |
| `full_name`           | text        | yes  |         |                                        |
| `brand_name`          | text        | yes  |         |                                        |
| `phone`               | text        | yes  |         | For Call / WhatsApp CTAs               |
| `public_email`        | text        | yes  |         | Used by `notify-broker-lead`           |
| `bio`                 | text        | yes  |         |                                        |
| `avatar_url`          | text        | yes  |         |                                        |
| `logo_url`            | text        | yes  |         |                                        |
| `instagram_url`       | text        | yes  |         |                                        |
| `facebook_url`        | text        | yes  |         |                                        |
| `tiktok_url`          | text        | yes  |         |                                        |
| `linkedin_url`        | text        | yes  |         |                                        |
| `website_url`         | text        | yes  |         |                                        |
| `enable_whatsapp`     | bool        | no   | `true`  |                                        |
| `enable_call`         | bool        | no   | `true`  |                                        |
| `enable_appointment`  | bool        | no   | `true`  |                                        |
| `tagline`             | text        | yes  |         | Hero value-proposition line            |
| `role_title`          | text        | yes  |         | Subtitle, e.g. "Senior Agent, Cluj"    |
| `office_address`      | text        | yes  |         | Physical office address for footer     |
| `services`            | jsonb       | no   | `'[]'`  | Array of `{title,description}`, max 4  |
| `created_at`          | timestamptz | no   | `now()` |                                        |
| `updated_at`          | timestamptz | no   | `now()` |                                        |

### Triggers

- `validate_profile_slug` (BEFORE INSERT/UPDATE): lowercases slug, enforces `^[a-z0-9]([a-z0-9-]*[a-z0-9])?$`, and rejects reserved slugs (`login`, `signup`, `dashboard`, `profile`, `reset-password`, `forgot-password`, `admin`, `api`, `app`, `settings`, `listing`, `listings`, `auth`, `b`, `assets`, `static`, `public`).

### RLS policies

| Policy                                  | Cmd    | Roles           | Expression                |
| --------------------------------------- | ------ | --------------- | ------------------------- |
| Profiles are publicly readable          | SELECT | public          | `true`                    |
| Brokers can insert their own profile    | INSERT | authenticated   | `WITH CHECK id = auth.uid()` |
| Brokers can update their own profile    | UPDATE | authenticated   | `USING id = auth.uid()` / `WITH CHECK id = auth.uid()` |

No `DELETE` policy — profile deletion is not exposed.

> Public read returns the **whole row**. Treat every column as public; never add private fields to this table.

---

## Table: `listings`

| Column             | Type        | Null | Default     | Notes                                   |
| ------------------ | ----------- | ---- | ----------- | --------------------------------------- |
| `id`               | uuid        | no   | `gen_random_uuid()` | PK                              |
| `broker_id`        | uuid        | no   |             | Owner — `auth.users.id`                 |
| `title`            | text        | no   |             |                                         |
| `reference_id`     | text        | yes  |             | Broker-defined reference / MLS code     |
| `price`            | numeric     | yes  |             |                                         |
| `currency`         | text        | no   | `'EUR'`     |                                         |
| `location`         | text        | yes  |             |                                         |
| `description`      | text        | yes  |             |                                         |
| `photo_urls`       | text[]      | no   | `'{}'`      | Public URLs from `listing-photos` bucket|
| `status`           | text        | no   | `'active'`  | `'active'` \| `'inactive'`              |
| `show_contact_cta` | bool        | no   | `true`      |                                         |
| `created_at`       | timestamptz | no   | `now()`     |                                         |
| `updated_at`       | timestamptz | no   | `now()`     |                                         |

### Triggers

- `validate_listing_status` (BEFORE INSERT/UPDATE): `status` must be `'active'` or `'inactive'`.

### RLS policies

| Policy                                  | Cmd    | Roles           | Expression                            |
| --------------------------------------- | ------ | --------------- | ------------------------------------- |
| Public can view active listings         | SELECT | public          | `status = 'active'`                   |
| Brokers can view their own listings     | SELECT | authenticated   | `broker_id = auth.uid()`              |
| Brokers can insert their own listings   | INSERT | authenticated   | `WITH CHECK broker_id = auth.uid()`   |
| Brokers can update their own listings   | UPDATE | authenticated   | `USING / WITH CHECK broker_id = auth.uid()` |
| Brokers can delete their own listings   | DELETE | authenticated   | `broker_id = auth.uid()`              |

---

## Table: `leads`

| Column              | Type        | Null | Default     | Notes                                  |
| ------------------- | ----------- | ---- | ----------- | -------------------------------------- |
| `id`                | uuid        | no   | `gen_random_uuid()` | PK                            |
| `broker_id`         | uuid        | no   |             | Must be supplied by the landing page   |
| `listing_id`        | uuid        | yes  |             | Optional                               |
| `name`              | text        | no   |             | 1–120 chars (RLS enforced)             |
| `phone`             | text        | no   |             | 4–40 chars (RLS enforced)              |
| `preferred_window`  | text        | yes  |             | ≤120 chars                             |
| `message`           | text        | yes  |             | ≤2000 chars                            |
| `status`            | text        | no   | `'new'`     | `'new'` \| `'contacted'` \| `'closed'` |
| `source`            | text        | no   | `'direct'`  | Typically the URL's `utm_source`       |
| `utm_source`        | text        | yes  |             |                                        |
| `utm_medium`        | text        | yes  |             |                                        |
| `utm_campaign`      | text        | yes  |             |                                        |
| `utm_term`          | text        | yes  |             |                                        |
| `utm_content`       | text        | yes  |             |                                        |
| `referrer`          | text        | yes  |             |                                        |
| `landing_path`      | text        | yes  |             |                                        |
| `user_agent`        | text        | yes  |             |                                        |
| `created_at`        | timestamptz | no   | `now()`     |                                        |

### Triggers

- `validate_lead_status` (BEFORE INSERT/UPDATE): rejects status outside `new|contacted|closed`; rejects null/empty/over-60-char `source`.
- `notify_broker_on_lead` (AFTER INSERT, SECURITY DEFINER): calls `notify-broker-lead` edge function via `net.http_post`. Wrapped in `BEGIN/EXCEPTION` — HTTP failures are logged but cannot block the insert.

### RLS policies

| Policy                              | Cmd    | Roles                  | Expression                              |
| ----------------------------------- | ------ | ---------------------- | --------------------------------------- |
| Anyone can submit a lead            | INSERT | anon, authenticated    | length checks on name/phone/preferred_window/message (see below) |
| Brokers can view their own leads    | SELECT | authenticated          | `broker_id = auth.uid()`                |
| Brokers can update their own leads  | UPDATE | authenticated          | `USING / WITH CHECK broker_id = auth.uid()` |
| Brokers can delete their own leads  | DELETE | authenticated          | `broker_id = auth.uid()`                |

Insert `WITH CHECK`:
```
length(name) BETWEEN 1 AND 120
AND length(phone) BETWEEN 4 AND 40
AND (preferred_window IS NULL OR length(preferred_window) <= 120)
AND (message IS NULL OR length(message) <= 2000)
```

> **There is no public `SELECT` on `leads`.** A landing page can only insert.

---

## Storage

### Bucket: `listing-photos`

- **Public read.** Objects are addressable by URL; URLs are stored in `listings.photo_urls`.
- Writes are performed from the authenticated admin (brokers uploading to their own listings).

---

## Helper functions

- `update_updated_at_column()` — generic `BEFORE UPDATE` timestamp trigger.
- `validate_profile_slug()`, `validate_listing_status()`, `validate_lead_status()` — described above.
- `notify_broker_on_lead()` — described above.
- `rls_auto_enable()` — event trigger that auto-enables RLS on any newly created `public.*` table (defense-in-depth).
