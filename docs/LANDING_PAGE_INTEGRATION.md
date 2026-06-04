# Landing-page integration

Build a custom public landing page (any framework) against the Loop Studio backend using **only the Supabase anon key**. RLS enforces what you can and cannot read.

## 1. Setup

```ts
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL!,        // or process.env equivalent
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!, // anon / publishable key — safe in browser
);
```

⚠️ Never use the **service role key** on the landing page. It bypasses RLS and must remain in Supabase Edge Function secrets only.

---

## 2. Public read contract

Resolve the broker by URL slug, then read public profile fields + the broker's active listings.

### Profile fields (anon-readable)

`id`, `slug`, `full_name`, `brand_name`, `phone`, `public_email`, `bio`, `avatar_url`, `logo_url`, `instagram_url`, `facebook_url`, `tiktok_url`, `linkedin_url`, `website_url`, `enable_whatsapp`, `enable_call`, `enable_appointment`, `tagline`, `role_title`, `office_address`, `services`

**New persona fields:**
- `tagline` — hero value-proposition line (text, nullable)
- `role_title` — subtitle shown under name and in footer, e.g. "Senior Agent, Cluj" (text, nullable)
- `office_address` — physical office address for display in footer (text, nullable)
- `services` — array of `{title: string, description: string}` objects, up to 4; defaults to `[]`. Render as a services section; hide the section entirely if the array is empty.

### Listing fields (anon-readable, only where `status = 'active'`)

`id`, `title`, `reference_id`, `price`, `currency`, `location`, `description`, `photo_urls`, `show_contact_cta`, `created_at`

Anything outside this list is either non-existent or blocked by RLS.

---

## 3. Fetch broker + listings by slug

```ts
async function loadBroker(slug: string) {
  const { data: profile, error: pErr } = await supabase
    .from('profiles')
    .select(`
      id, slug, full_name, brand_name, phone, public_email, bio,
      avatar_url, logo_url,
      instagram_url, facebook_url, tiktok_url, linkedin_url, website_url,
      enable_whatsapp, enable_call, enable_appointment
    `)
    .eq('slug', slug)
    .maybeSingle();
  if (pErr || !profile) return null;

  const { data: listings } = await supabase
    .from('listings')
    .select(`
      id, title, reference_id, price, currency, location, description,
      photo_urls, show_contact_cta, created_at
    `)
    .eq('broker_id', profile.id)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  return { profile, listings: listings ?? [] };
}
```

### Fetching a single listing

```ts
const { data: listing } = await supabase
  .from('listings')
  .select(`
    id, title, reference_id, price, currency, location, description,
    photo_urls, show_contact_cta, created_at, broker_id
  `)
  .eq('id', listingId)
  .eq('status', 'active')
  .maybeSingle();
```

---

## 4. Render contact CTAs

```tsx
function ContactCTAs({ profile, listing }: { profile: Profile; listing?: Listing }) {
  // Per-listing kill switch
  if (listing && !listing.show_contact_cta) return null;

  const phone = (profile.phone ?? '').replace(/[^\d+]/g, '');

  return (
    <div className="cta-row">
      {profile.enable_call && phone && (
        <a href={`tel:${phone}`}>Call</a>
      )}
      {profile.enable_whatsapp && phone && (
        <a
          href={`https://wa.me/${phone.replace(/^\+/, '')}?text=${encodeURIComponent(
            listing ? `Hi, I'm interested in "${listing.title}"` : 'Hi, I have a question'
          )}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
      )}
      {profile.enable_appointment && (
        <button onClick={openLeadForm}>Book appointment</button>
      )}
    </div>
  );
}
```

---

## 5. Submit a lead (anon INSERT)

```ts
async function submitLead(input: {
  broker_id: string;          // required — from resolved profile.id
  listing_id?: string | null; // optional — from current listing
  name: string;               // 1–120
  phone: string;              // 4–40
  preferred_window?: string;  // ≤120
  message?: string;           // ≤2000
}) {
  const params = new URLSearchParams(window.location.search);
  const utm_source = params.get('utm_source');

  const { error } = await supabase.from('leads').insert({
    broker_id: input.broker_id,
    listing_id: input.listing_id ?? null,
    name: input.name.trim(),
    phone: input.phone.trim(),
    preferred_window: input.preferred_window ?? null,
    message: input.message ?? null,
    // attribution
    source: utm_source ?? 'direct',
    utm_source: utm_source,
    utm_medium: params.get('utm_medium'),
    utm_campaign: params.get('utm_campaign'),
    utm_term: params.get('utm_term'),
    utm_content: params.get('utm_content'),
    referrer: document.referrer || null,
    landing_path: window.location.pathname + window.location.search,
    user_agent: navigator.userAgent,
  });

  if (error) throw error;
}
```

Notes:
- The DB enforces length limits via the `Anyone can submit a lead` policy. Surface validation errors to the user.
- You **cannot read leads back** with the anon key. There is no public `SELECT` on `leads` by design.
- The insert automatically triggers an email to the broker (see `docs/EDGE_FUNCTIONS.md`). Email failure does not affect the insert — your form should treat a successful insert as success.

---

## 6. Attribution

Loop Studio convention: `leads.source` is set from the URL's `utm_source` (fallback `'direct'`). The other `utm_*` columns and `referrer`, `landing_path`, `user_agent` are stored alongside for future analytics. See `src/lib/attribution.ts` in this repo for a reference implementation you can copy into the landing page project.
