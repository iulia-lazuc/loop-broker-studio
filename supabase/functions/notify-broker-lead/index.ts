// Supabase Edge Function: notify-broker-lead
// Triggered by a DB webhook on INSERT into public.leads.
// Re-fetches the lead via service-role (so payload cannot be spoofed),
// looks up broker email + listing title, sends a Resend email to the broker.
// Best-effort: returns 200 even if email fails so retries don't stall.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FROM_ADDRESS = Deno.env.get("LEAD_FROM_ADDRESS") ?? "Loop Studio <onboarding@resend.dev>";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

function esc(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function digitsOnly(p: string): string {
  return (p || "").replace(/[^\d+]/g, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    // Supabase DB webhooks send { type, table, record, old_record, schema }
    const leadId: string | undefined = body?.record?.id ?? body?.lead_id ?? body?.id;
    if (!leadId) {
      console.error("notify-broker-lead: missing lead id in payload");
      return new Response(JSON.stringify({ ok: false, error: "missing lead id" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Re-fetch the lead from DB (source of truth, prevents spoofed payloads)
    const { data: lead, error: leadErr } = await admin
      .from("leads")
      .select("id, broker_id, listing_id, name, phone, preferred_window, message, source, created_at")
      .eq("id", leadId)
      .maybeSingle();

    if (leadErr || !lead) {
      console.error("notify-broker-lead: lead not found", leadErr);
      return new Response(JSON.stringify({ ok: false, error: "lead not found" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Resolve broker email: prefer profiles.public_email, fall back to auth.users.email
    let brokerEmail: string | null = null;
    const { data: profile } = await admin
      .from("profiles")
      .select("public_email, full_name")
      .eq("id", lead.broker_id)
      .maybeSingle();
    if (profile?.public_email) brokerEmail = profile.public_email;

    if (!brokerEmail) {
      const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(lead.broker_id);
      if (userErr) console.error("notify-broker-lead: getUserById error", userErr);
      brokerEmail = userRes?.user?.email ?? null;
    }

    if (!brokerEmail) {
      console.error("notify-broker-lead: no email for broker", lead.broker_id);
      return new Response(JSON.stringify({ ok: false, error: "no broker email" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Look up listing title (optional)
    let listingTitle: string | null = null;
    if (lead.listing_id) {
      const { data: listing } = await admin
        .from("listings")
        .select("title")
        .eq("id", lead.listing_id)
        .maybeSingle();
      listingTitle = listing?.title ?? null;
    }

    const contextLabel = listingTitle ?? "General enquiry";
    const subject = `New lead: ${lead.name} — ${contextLabel}`;
    const phoneDigits = digitsOnly(lead.phone);
    const waText = encodeURIComponent(`Hi ${lead.name}, regarding your enquiry...`);
    const receivedAt = new Date(lead.created_at).toLocaleString("en-GB", {
      timeZone: "Europe/Bucharest",
    });

    const html = `<!doctype html>
<html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f;background:#fff;padding:24px;max-width:560px;margin:0 auto;">
  <h2 style="font-size:20px;font-weight:600;margin:0 0 16px;">New lead</h2>
  <p style="color:#6e6e73;font-size:14px;margin:0 0 24px;">${esc(contextLabel)}</p>

  <table style="width:100%;border-collapse:collapse;font-size:14px;">
    <tr><td style="padding:8px 0;color:#6e6e73;width:140px;">Name</td><td style="padding:8px 0;">${esc(lead.name)}</td></tr>
    <tr><td style="padding:8px 0;color:#6e6e73;">Phone</td><td style="padding:8px 0;">${esc(lead.phone)}</td></tr>
    ${lead.preferred_window ? `<tr><td style="padding:8px 0;color:#6e6e73;">Preferred window</td><td style="padding:8px 0;">${esc(lead.preferred_window)}</td></tr>` : ""}
    ${lead.message ? `<tr><td style="padding:8px 0;color:#6e6e73;vertical-align:top;">Message</td><td style="padding:8px 0;white-space:pre-wrap;">${esc(lead.message)}</td></tr>` : ""}
    <tr><td style="padding:8px 0;color:#6e6e73;">Source</td><td style="padding:8px 0;">${esc(lead.source || "direct")}</td></tr>
    <tr><td style="padding:8px 0;color:#6e6e73;">Received</td><td style="padding:8px 0;">${esc(receivedAt)}</td></tr>
  </table>

  <div style="margin-top:28px;">
    <a href="tel:${esc(phoneDigits)}" style="display:inline-block;background:#1d1d1f;color:#fff;text-decoration:none;padding:12px 18px;border-radius:12px;font-size:14px;margin-right:8px;">Call ${esc(lead.name)}</a>
    <a href="https://wa.me/${esc(phoneDigits.replace(/^\+/, ""))}?text=${waText}" style="display:inline-block;background:#25D366;color:#fff;text-decoration:none;padding:12px 18px;border-radius:12px;font-size:14px;">WhatsApp</a>
  </div>

  <p style="color:#6e6e73;font-size:12px;margin-top:32px;">Loop Studio · Lead notification</p>
</body></html>`;

    if (!RESEND_API_KEY) {
      console.error("notify-broker-lead: RESEND_API_KEY missing");
      return new Response(JSON.stringify({ ok: false, error: "RESEND_API_KEY missing" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(
      "notify-broker-lead: using RESEND key prefix=",
      RESEND_API_KEY.slice(0, 6),
      "length=",
      RESEND_API_KEY.length,
      "from=",
      FROM_ADDRESS,
    );



    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: [brokerEmail],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("notify-broker-lead: resend failed", res.status, text);
      return new Response(JSON.stringify({ ok: false, error: "resend failed", status: res.status }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("notify-broker-lead: unexpected error", e);
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
