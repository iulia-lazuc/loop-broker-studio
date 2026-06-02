import { forwardRef, useImperativeHandle, useState } from "react";
import { captureAttribution } from "@/lib/attribution";
import { phoneForWa, phoneDisplay } from "@/lib/phone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MessageCircle, Phone, Calendar, ChevronDown, Check, Loader2 } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ContactCaptureHandle = {
  /** Insert lead + open wa.me. Returns false if capture isn't ready (caller should scroll to form). */
  triggerWhatsApp: () => Promise<boolean>;
  /** Insert lead + open tel: link. Returns false if capture isn't ready. */
  triggerCall: () => Promise<boolean>;
};

type Props = {
  brokerSlug: string;
  brokerPhone?: string | null;
  listingId?: string | null;
  listingTitle?: string | null;
  enableWhatsapp?: boolean;
  enableCall?: boolean;
  enableAppointment?: boolean;
};

const TIME_WINDOWS = ["Morning", "Afternoon", "Evening", "Flexible"] as const;

const nameRe = /^.{1,120}$/;
const phoneRe = /^[\d\s+()\-.]{4,40}$/;

// ─── Lead insert ──────────────────────────────────────────────────────────────

async function postLead(payload: Record<string, unknown>): Promise<void> {
  const res = await fetch("/api/public/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.ok) throw new Error(body?.error ?? "Insert failed");
}

// ─── Component ────────────────────────────────────────────────────────────────

export const ContactCapture = forwardRef<ContactCaptureHandle, Props>(function ContactCapture(
  {
    brokerSlug,
    brokerPhone,
    listingId,
    listingTitle,
    enableWhatsapp = true,
    enableCall = true,
    enableAppointment = true,
  },
  ref,
) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [callbackOpen, setCallbackOpen] = useState(false);
  const [timeWindow, setTimeWindow] = useState("");
  const [message, setMessage] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [callbackSubmitting, setCallbackSubmitting] = useState(false);
  const [callbackDone, setCallbackDone] = useState(false);
  const [callbackError, setCallbackError] = useState<string | null>(null);

  const captureReady = nameRe.test(name.trim()) && phoneRe.test(phone.trim());

  const digits = phoneForWa(brokerPhone);
  const waLink = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(
        listingTitle ? `Hi! I'm interested in: ${listingTitle}` : "Hi! I'd like to connect.",
      )}`
    : null;
  const telLink = digits ? `tel:${phoneDisplay(brokerPhone)}` : null;

  function buildPayload(source: string, extra?: { preferred_window?: string; message?: string }) {
    const attr = captureAttribution();
    return {
      slug: brokerSlug,
      listing_id: listingId ?? null,
      name: name.trim(),
      phone: phone.trim(),
      source,
      preferred_window: extra?.preferred_window ?? null,
      message: extra?.message ?? null,
      ...attr,
    };
  }

  async function handleWhatsApp(): Promise<boolean> {
    if (!captureReady || actionSubmitting || !waLink) return false;
    setActionSubmitting(true);
    try {
      await postLead(buildPayload("whatsapp"));
    } catch (e) {
      console.error("[ContactCapture] whatsapp insert:", e);
    }
    setActionSubmitting(false);
    window.open(waLink, "_blank", "noopener,noreferrer");
    return true;
  }

  async function handleCall(): Promise<boolean> {
    if (!captureReady || actionSubmitting || !telLink) return false;
    setActionSubmitting(true);
    try {
      await postLead(buildPayload("call"));
    } catch (e) {
      console.error("[ContactCapture] call insert:", e);
    }
    setActionSubmitting(false);
    window.location.href = telLink;
    return true;
  }

  useImperativeHandle(ref, () => ({
    triggerWhatsApp: handleWhatsApp,
    triggerCall: handleCall,
  }));

  async function handleCallbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!captureReady || callbackSubmitting) return;
    setCallbackError(null);
    setCallbackSubmitting(true);
    try {
      await postLead(
        buildPayload("callback", {
          preferred_window: timeWindow || undefined,
          message: message || undefined,
        }),
      );
      setCallbackDone(true);
    } catch (err) {
      setCallbackError(err instanceof Error ? err.message : "Could not send. Please try again.");
    } finally {
      setCallbackSubmitting(false);
    }
  }

  const showWa = enableWhatsapp && !!waLink;
  const showCallOption = enableCall && !!telLink;
  const showCallbackOption = enableAppointment;
  const hasAnyAction = showWa || showCallOption || showCallbackOption;

  if (callbackDone) {
    return (
      <div className="rounded-2xl border border-hairline p-8 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-full bg-secondary flex items-center justify-center">
          <Check className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">Request received</p>
          <p className="text-sm text-muted-foreground mt-1">
            You'll be contacted
            {timeWindow ? ` — ${timeWindow.toLowerCase()} works` : " shortly"}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ── Step 1: Capture ── */}
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Interested? Leave your details and choose how to connect.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cc-name" className="text-xs">
              Name
            </Label>
            <Input
              id="cc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={120}
              autoComplete="name"
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-phone" className="text-xs">
              Phone
            </Label>
            <Input
              id="cc-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+351…"
              maxLength={40}
              autoComplete="tel"
              className="h-11"
            />
          </div>
        </div>
      </div>

      {/* ── Step 2: Actions ── */}
      {hasAnyAction && (
        <div
          className={`rounded-2xl border border-hairline overflow-hidden divide-y divide-hairline transition-opacity duration-200 ${
            captureReady ? "" : "opacity-40"
          }`}
        >
          {showWa && (
            <button
              type="button"
              disabled={!captureReady || actionSubmitting}
              onClick={handleWhatsApp}
              className="w-full flex items-center gap-4 px-5 py-4 text-sm bg-background hover:bg-secondary transition-colors disabled:cursor-not-allowed"
            >
              <MessageCircle className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
              <span className="font-medium flex-1 text-left">Message on WhatsApp</span>
              {actionSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : (
                <span className="text-muted-foreground text-xs">→</span>
              )}
            </button>
          )}

          {showCallOption && (
            <button
              type="button"
              disabled={!captureReady || actionSubmitting}
              onClick={handleCall}
              className="w-full flex items-center gap-4 px-5 py-4 text-sm bg-background hover:bg-secondary transition-colors disabled:cursor-not-allowed"
            >
              <Phone className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
              <span className="font-medium flex-1 text-left">Call</span>
              {actionSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : (
                <span className="text-muted-foreground text-xs">→</span>
              )}
            </button>
          )}

          {showCallbackOption && (
            <div>
              <button
                type="button"
                disabled={!captureReady}
                onClick={() => captureReady && setCallbackOpen((o) => !o)}
                className="w-full flex items-center gap-4 px-5 py-4 text-sm bg-background hover:bg-secondary transition-colors disabled:cursor-not-allowed"
              >
                <Calendar className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                <span className="font-medium flex-1 text-left">Request a callback</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
                    callbackOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {callbackOpen && captureReady && (
                <form
                  onSubmit={handleCallbackSubmit}
                  className="border-t border-hairline bg-secondary/30 px-5 pt-4 pb-5 space-y-4"
                >
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Best time to call (optional)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_WINDOWS.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setTimeWindow(timeWindow === w ? "" : w)}
                          className={`h-7 px-3 rounded-full text-xs font-medium border transition-colors ${
                            timeWindow === w
                              ? "bg-foreground text-background border-foreground"
                              : "border-hairline bg-background hover:bg-secondary"
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cc-message" className="text-xs">
                      Message (optional)
                    </Label>
                    <Textarea
                      id="cc-message"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Anything specific you'd like to mention…"
                      maxLength={2000}
                      rows={2}
                      className="resize-none"
                    />
                  </div>

                  {callbackError && <p className="text-xs text-destructive">{callbackError}</p>}

                  <button
                    type="submit"
                    disabled={callbackSubmitting}
                    className="w-full h-11 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {callbackSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {callbackSubmitting ? "Sending…" : "Request callback"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
