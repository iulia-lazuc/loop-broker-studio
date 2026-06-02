import { useState } from "react";
import { z } from "zod";
import { captureAttribution } from "@/lib/attribution";
import { phoneForWa } from "@/lib/phone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MessageCircle, Check, Loader2 } from "lucide-react";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: z
    .string()
    .trim()
    .min(4, "Enter a valid phone")
    .max(40)
    .regex(/^[\d\s+()\-.]+$/, "Phone can only contain digits and + ( ) - ."),
  preferred_window: z.string().trim().max(120).optional(),
  message: z.string().trim().max(2000).optional(),
});

type Props = {
  brokerSlug: string;
  brokerPhone?: string | null;
  listingId?: string | null;
  context?: string; // listing title for WhatsApp handoff
};

export function LeadForm({ brokerSlug, brokerPhone, listingId, context }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [window_, setWindow] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanPhone = phoneForWa(brokerPhone);
  const waText = context
    ? `Hi! I just submitted my details about: ${context}`
    : `Hi! I just submitted my details on your page.`;
  const waLink = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}`
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = schema.safeParse({
      name,
      phone,
      preferred_window: window_ || undefined,
      message: message || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    setSubmitting(true);
    try {
      const attribution = captureAttribution();
      const res = await fetch("/api/public/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: brokerSlug,
          listing_id: listingId ?? null,
          name: parsed.data.name,
          phone: parsed.data.phone,
          preferred_window: parsed.data.preferred_window ?? null,
          message: parsed.data.message ?? null,
          source: attribution.utm_source ?? "direct",
          ...attribution,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.ok) {
        throw new Error(body?.error ?? "Could not send. Please try again.");
      }
      setDone(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not send. Please try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-hairline p-6 text-center space-y-4">
        <div className="mx-auto h-10 w-10 rounded-full bg-foreground/5 flex items-center justify-center">
          <Check className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-medium">Thanks — your details are in.</p>
          <p className="text-sm text-muted-foreground mt-1">You'll hear back shortly.</p>
        </div>
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <MessageCircle className="h-4 w-4" />
            Message on WhatsApp now
          </a>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-hairline p-5">
      <div>
        <h3 className="text-base font-semibold">Express interest</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Leave your details and you'll be contacted.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lead-name">Name</Label>
        <Input
          id="lead-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={120}
          autoComplete="name"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lead-phone">Phone</Label>
        <Input
          id="lead-phone"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          maxLength={40}
          autoComplete="tel"
          placeholder="+351 ..."
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lead-window">Preferred time (optional)</Label>
        <Input
          id="lead-window"
          value={window_}
          onChange={(e) => setWindow(e.target.value)}
          maxLength={120}
          placeholder="e.g. Weekdays after 6pm"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lead-message">Message (optional)</Label>
        <Textarea
          id="lead-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          rows={3}
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
      >
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {submitting ? "Sending..." : "Send"}
      </button>
    </form>
  );
}
