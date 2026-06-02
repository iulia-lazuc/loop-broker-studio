import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { supabaseAdmin } from '@/integrations/supabase/client.server'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
} as const

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  })

const Body = z.object({
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/),
  listing_id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(4).max(40).regex(/^[\d\s+()\-.]+$/),
  preferred_window: z.string().trim().max(120).optional().nullable(),
  message: z.string().trim().max(2000).optional().nullable(),
  source: z.string().trim().min(1).max(60).optional(),
  utm_source: z.string().max(200).optional().nullable(),
  utm_medium: z.string().max(200).optional().nullable(),
  utm_campaign: z.string().max(200).optional().nullable(),
  utm_term: z.string().max(200).optional().nullable(),
  utm_content: z.string().max(200).optional().nullable(),
  referrer: z.string().max(500).optional().nullable(),
  landing_path: z.string().max(500).optional().nullable(),
  user_agent: z.string().max(300).optional().nullable(),
})

export const Route = createFileRoute('/api/public/leads')({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        let raw: unknown
        try {
          raw = await request.json()
        } catch {
          return json({ ok: false, error: 'Invalid JSON' }, 400)
        }
        const parsed = Body.safeParse(raw)
        if (!parsed.success) {
          return json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' }, 400)
        }
        const data = parsed.data

        // Resolve broker_id from slug
        const { data: profile, error: pErr } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .eq('slug', data.slug)
          .maybeSingle()
        if (pErr) return json({ ok: false, error: 'Lookup failed' }, 500)
        if (!profile) return json({ ok: false, error: 'Broker not found' }, 404)

        // Validate listing belongs to this broker (if provided)
        if (data.listing_id) {
          const { data: listing, error: lErr } = await supabaseAdmin
            .from('listings')
            .select('id,broker_id,status')
            .eq('id', data.listing_id)
            .maybeSingle()
          if (lErr) return json({ ok: false, error: 'Listing lookup failed' }, 500)
          if (!listing || listing.broker_id !== profile.id || listing.status !== 'active') {
            return json({ ok: false, error: 'Invalid listing' }, 400)
          }
        }

        const source = (data.source ?? data.utm_source ?? 'direct').slice(0, 60)

        const { data: inserted, error: insErr } = await supabaseAdmin
          .from('leads')
          .insert({
            broker_id: profile.id,
            listing_id: data.listing_id ?? null,
            name: data.name,
            phone: data.phone,
            preferred_window: data.preferred_window ?? null,
            message: data.message ?? null,
            source,
            utm_source: data.utm_source ?? null,
            utm_medium: data.utm_medium ?? null,
            utm_campaign: data.utm_campaign ?? null,
            utm_term: data.utm_term ?? null,
            utm_content: data.utm_content ?? null,
            referrer: data.referrer ?? null,
            landing_path: data.landing_path ?? null,
            user_agent: data.user_agent ?? null,
          })
          .select('id')
          .single()

        if (insErr) return json({ ok: false, error: 'Could not save lead' }, 500)
        return json({ ok: true, id: inserted.id }, 201)
      },
    },
  },
})
