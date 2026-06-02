import { MessageCircle, Phone } from "lucide-react";
import { phoneForWa, phoneDisplay } from "@/lib/phone";
import { LeadForm } from "@/components/LeadForm";

type Props = {
  brokerSlug: string;
  phone?: string | null;
  listingId?: string | null;
  context?: string;
};

export function BrokerCTAs({ brokerSlug, phone, listingId, context }: Props) {
  const digits = phoneForWa(phone);
  const waLink = digits
    ? `https://wa.me/${digits}${context ? `?text=${encodeURIComponent(`Hi! I'm interested in: ${context}`)}` : ""}`
    : null;
  const telLink = digits ? `tel:${phoneDisplay(phone)}` : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {waLink ? (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
        ) : (
          <button
            disabled
            className="h-12 rounded-xl bg-secondary text-muted-foreground flex items-center justify-center gap-2 text-sm font-medium cursor-not-allowed"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </button>
        )}
        {telLink ? (
          <a
            href={telLink}
            className="h-12 rounded-xl border border-hairline flex items-center justify-center gap-2 text-sm font-medium hover:bg-secondary transition-colors"
          >
            <Phone className="h-4 w-4" />
            Call
          </a>
        ) : (
          <button
            disabled
            className="h-12 rounded-xl border border-hairline text-muted-foreground flex items-center justify-center gap-2 text-sm font-medium cursor-not-allowed"
          >
            <Phone className="h-4 w-4" /> Call
          </button>
        )}
      </div>

      <LeadForm
        brokerSlug={brokerSlug}
        brokerPhone={phone}
        listingId={listingId ?? null}
        context={context}
      />
    </div>
  );
}
