import { MessageCircle, Phone } from "lucide-react";
import { phoneForWa, phoneDisplay } from "@/lib/phone";
import { LeadForm } from "@/components/LeadForm";

type Props = {
  brokerSlug: string;
  phone?: string | null;
  listingId?: string | null;
  context?: string;
  enableWhatsapp?: boolean;
  enableCall?: boolean;
  enableAppointment?: boolean;
};

export function BrokerCTAs({
  brokerSlug,
  phone,
  listingId,
  context,
  enableWhatsapp = true,
  enableCall = true,
  enableAppointment = true,
}: Props) {
  const digits = phoneForWa(phone);
  const waLink =
    enableWhatsapp && digits
      ? `https://wa.me/${digits}${
          context ? `?text=${encodeURIComponent(`Hi! I'm interested in: ${context}`)}` : ""
        }`
      : null;
  const telLink = enableCall && digits ? `tel:${phoneDisplay(phone)}` : null;

  const hasQuickActions = waLink || telLink;
  const cols = waLink && telLink ? "grid-cols-2" : "grid-cols-1";

  return (
    <div className="space-y-3">
      {hasQuickActions && (
        <div className={`grid gap-3 ${cols}`}>
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="h-12 rounded-xl flex items-center justify-center gap-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#25D366" }}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          )}
          {telLink && (
            <a
              href={telLink}
              className="h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Phone className="h-4 w-4" />
              Call
            </a>
          )}
        </div>
      )}
      {enableAppointment && (
        <LeadForm
          brokerSlug={brokerSlug}
          brokerPhone={phone}
          listingId={listingId ?? null}
          context={context}
        />
      )}
    </div>
  );
}
