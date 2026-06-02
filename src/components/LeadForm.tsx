import { useState } from "react";
import { z } from "zod";
import { captureAttribution } from "@/lib/attribution";
import { phoneForWa } from "@/lib/phone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MessageCircle, Check, Loader2, Phone } from "lucide-react";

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

const TIME_WINDOWS = ["Morning", "Afternoon", "Evening", "Flexible"] as const;

type Props = {
  brokerSlug: string;
  brokerPhone?: string | null;
  listingId?: string | null;
  context?: string;
};

export function LeadForm({ brokerSlug, brokerPhone, listingId, context }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [timeWindow, setTimeWindow] = useState("");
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
      preferred_window: timeWindow || undefined,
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
      <div className="rounded-2xl border border-hairline bg-card p-6 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-full bg-secondary flex items-center justify-center">
          <Check className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">Request received</p>
          <p className="text-sm text-muted-foreground mt-1">
            You'll be contacted{timeWindow ? ` — ${timeWindow.toLowerCase()} works` : " shortly"}.
          </p>
        </div>
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl text-white text-sm font-medium hover:opacity-90 transition-opacity"
            style={{ backgroundColor: "#25D366" }}
          >
            <MessageCircle className="h-4 w-4" />
            Message on WhatsApp
          </a>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-hairline bg-card p-5 space-y-4"
    >
      <div>
        <h3 className="font-semibold">Request a callback</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Leave your details and you'll be called back.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="lead-name" className="text-xs">
            Name
          </Label>
          <Input
            id="lead-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={120}
            autoComplete="name"
            className="h-11"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lead-phone" className="text-xs">
            Phone
          </Label>
          <Input
            id="lead-phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            maxLength={40}
            autoComplete="tel"
            placeholder="+351…"
            className="h-11"
          />
        </div>
      </div>

      {/* Best time chips */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Best time to call (optional)</p>
        <div className="flex flex-wrap gap-2">
          {TIME_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setTimeWindow(timeWindow === w ? "" : w)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium border transition-colors ${
                timeWindow === w
                  ? "bg-foreground text-background border-foreground"
                  : "border-hairline hover:bg-secondary"
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lead-message" className="text-xs">
          Message (optional)
        </Label>
        <Textarea
          id="lead-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          rows={2}
          placeholder="Anything specific you'd like to mention…"
          className="resize-none"
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
      >
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
        {submitting ? "Sending…" : "Request callback"}
      </button>
    </form>
  );
}
