import { MessageCircle, Phone, Mail } from "lucide-react";

type Props = {
  phone?: string | null;
  context?: string; // e.g., listing title for prefilled WhatsApp message
};

export function BrokerCTAs({ phone, context }: Props) {
  const cleanPhone = phone?.replace(/[^\d]/g, "") || "";
  const waLink = cleanPhone
    ? `https://wa.me/${cleanPhone}${context ? `?text=${encodeURIComponent(`Hi! I'm interested in: ${context}`)}` : ""}`
    : null;
  const telLink = cleanPhone ? `tel:+${cleanPhone}` : null;

  return (
    <div className="space-y-3">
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
          <button disabled className="h-12 rounded-xl bg-secondary text-muted-foreground flex items-center justify-center gap-2 text-sm font-medium cursor-not-allowed">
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
          <button disabled className="h-12 rounded-xl border border-hairline text-muted-foreground flex items-center justify-center gap-2 text-sm font-medium cursor-not-allowed">
            <Phone className="h-4 w-4" /> Call
          </button>
        )}
      </div>

      {/* Express interest placeholder (lead form coming next) */}
      <div className="rounded-xl border border-dashed border-hairline p-4 flex items-start gap-3">
        <Mail className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-medium">Express interest</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Lead form coming soon. For now, use WhatsApp or call.
          </p>
        </div>
      </div>
    </div>
  );
}
