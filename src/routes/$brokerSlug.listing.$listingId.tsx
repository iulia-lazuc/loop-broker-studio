import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { phoneDisplay, phoneForWa } from "@/lib/phone";
import { MapPin, ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactCapture, type ContactCaptureHandle } from "@/components/ContactCapture";

export const Route = createFileRoute("/$brokerSlug/listing/$listingId")({
  loader: async ({ params }) => {
    if (isReservedSlug(params.brokerSlug)) return { meta: null };
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: profile } = await (supabase.from("profiles" as never) as any)
        .select("full_name,brand_name,slug,avatar_url")
        .eq("slug", params.brokerSlug)
        .maybeSingle();
      if (!profile) return { meta: null };
      const { data: listing } = await supabase
        .from("listings")
        .select("title,price,currency,location,photo_urls,description,broker_id")
        .eq("id", params.listingId)
        .eq("status", "active")
        .maybeSingle();
      if (!listing || listing.broker_id !== profile.id) return { meta: null };
      return {
        meta: {
          profile: profile as { full_name: string | null; brand_name: string | null; slug: string; avatar_url: string | null },
          listing: listing as { title: string; price: number | null; currency: string; location: string | null; photo_urls: string[]; description: string | null },
        },
      };
    } catch {
      return { meta: null };
    }
  },
  head: (ctx) => {
    const m = ctx.loaderData?.meta;
    if (!m) return {};
    const brokerName = m.profile.full_name || m.profile.brand_name || "";
    const title = brokerName ? `${m.listing.title} · ${brokerName}` : m.listing.title;
    const priceStr =
      m.listing.price != null
        ? ` — ${new Intl.NumberFormat("ro-RO", { style: "currency", currency: m.listing.currency || "EUR", maximumFractionDigits: 0 }).format(m.listing.price)}`
        : "";
    const description = m.listing.location
      ? `${m.listing.location}${priceStr}`
      : m.listing.description?.slice(0, 160) ?? `Property listing${priceStr}`;
    const image = m.listing.photo_urls?.[0] || m.profile.avatar_url;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        ...(image ? [{ property: "og:image", content: image }] : []),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        ...(image ? [{ name: "twitter:image", content: image }] : []),
      ],
    };
  },
  component: ListingDetail,
  notFoundComponent: ListingUnavailable,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
});

type Profile = {
  id: string;
  brand_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  slug: string;
  phone: string | null;
  enable_whatsapp: boolean;
  enable_call: boolean;
  enable_appointment: boolean;
};

type Listing = {
  id: string;
  title: string;
  price: number | null;
  currency: string;
  location: string | null;
  description: string | null;
  photo_urls: string[];
  status: string;
  broker_id: string;
  show_contact_cta: boolean;
};

function ListingDetail() {
  const { brokerSlug, listingId } = Route.useParams();
  const captureRef = useRef<ContactCaptureHandle>(null);

  const { data: profile, isLoading: pl } = useQuery({
    queryKey: ["public-profile-min", brokerSlug],
    queryFn: async () => {
      if (isReservedSlug(brokerSlug)) throw notFound();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from("profiles" as never) as any)
        .select(
          "id,brand_name,full_name,avatar_url,slug,phone,enable_whatsapp,enable_call,enable_appointment",
        )
        .eq("slug", brokerSlug)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data as Profile;
    },
    retry: false,
  });

  const { data: listing, isLoading: ll } = useQuery({
    queryKey: ["public-listing", listingId, profile?.id],
    enabled: !!profile?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select(
          "id,title,price,currency,location,description,photo_urls,status,broker_id,show_contact_cta",
        )
        .eq("id", listingId)
        .eq("status", "active")
        .maybeSingle();
      if (error) throw error;
      if (!data || data.broker_id !== profile!.id) throw notFound();
      return data as Listing;
    },
    retry: false,
  });

  if (pl || ll) {
    return (
      <div className="min-h-screen max-w-3xl mx-auto animate-pulse">
        <div className="h-14 border-b border-hairline bg-background" />
        <div className="aspect-[4/3] sm:aspect-[16/10] bg-secondary" />
        <div className="px-5 pt-6 space-y-3">
          <div className="h-8 w-2/3 bg-secondary rounded-xl" />
          <div className="h-6 w-1/3 bg-secondary rounded-lg" />
          <div className="h-4 w-1/4 bg-secondary rounded" />
        </div>
      </div>
    );
  }

  if (!profile || !listing) return <ListingUnavailable />;

  const photos = listing.photo_urls?.length ? listing.photo_urls : [];
  const displayName = profile.brand_name || profile.full_name || profile.slug;
  const headshot = profile.avatar_url;

  // Sticky bar: respect show_contact_cta + individual toggles
  const digits = phoneForWa(profile.phone);
  const showCTAs = listing.show_contact_cta;
  const stickyShowWa = showCTAs && profile.enable_whatsapp && !!digits;
  const stickyShowCall = showCTAs && profile.enable_call && !!digits;
  const showStickyBar = stickyShowWa || stickyShowCall;

  function scrollToContact() {
    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
  }

  async function onStickyWhatsApp() {
    const handled = await captureRef.current?.triggerWhatsApp();
    if (!handled) scrollToContact();
  }

  async function onStickyCall() {
    const handled = await captureRef.current?.triggerCall();
    if (!handled) scrollToContact();
  }

  return (
    <div className={`min-h-screen bg-background ${showStickyBar ? "pb-28" : "pb-12"}`}>
      {/* ── Sticky mobile CTA bar ── */}
      {showStickyBar && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-sm border-t border-hairline px-4 py-3 flex gap-2.5 safe-bottom sm:hidden">
          {stickyShowWa && (
            <button
              type="button"
              onClick={onStickyWhatsApp}
              className="flex-1 h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </button>
          )}
          {stickyShowCall && (
            <button
              type="button"
              onClick={onStickyCall}
              className="flex-1 h-12 rounded-xl border border-foreground/20 text-foreground flex items-center justify-center gap-2 text-sm font-medium hover:bg-secondary transition-colors"
            >
              <Phone className="h-4 w-4" />
              Call
            </button>
          )}
        </div>
      )}

      {/* ── Sticky header ── */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-hairline">
        <div className="mx-auto max-w-3xl px-4 h-14 flex items-center gap-3">
          <Link
            to="/$brokerSlug"
            params={{ brokerSlug: profile.slug }}
            className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-secondary transition-colors flex-shrink-0"
            aria-label="Back to broker page"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link
            to="/$brokerSlug"
            params={{ brokerSlug: profile.slug }}
            className="flex items-center gap-2.5 min-w-0 hover:opacity-75 transition-opacity"
          >
            {headshot && (
              <div className="h-7 w-7 rounded-full bg-secondary overflow-hidden flex-shrink-0">
                <img src={headshot} alt="" className="h-full w-full object-cover" />
              </div>
            )}
            <span className="text-sm font-medium truncate">{displayName}</span>
          </Link>
        </div>
      </header>

      {/* ── Photo gallery ── */}
      <div className="mx-auto max-w-3xl">
        <PhotoGallery photos={photos} alt={listing.title} />
      </div>

      {/* ── Listing content ── */}
      <main className="mx-auto max-w-3xl px-5 pt-6 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-tight">
            {listing.title}
          </h1>
          {listing.price != null && (
            <p className="text-xl font-semibold mt-2">{formatEUR(listing.price)}</p>
          )}
          {listing.location && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2">
              <MapPin className="h-4 w-4 flex-shrink-0" />
              {listing.location}
            </p>
          )}
        </div>

        {listing.description && (
          <div className="border-t border-hairline pt-8">
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/80">
              {listing.description}
            </p>
          </div>
        )}

        {showCTAs && (
          <div id="contact" className="border-t border-hairline pt-8">
            <ContactCapture
              ref={captureRef}
              brokerSlug={profile.slug}
              brokerPhone={profile.phone}
              listingId={listing.id}
              listingTitle={listing.title}
              enableWhatsapp={profile.enable_whatsapp}
              enableCall={profile.enable_call}
              enableAppointment={profile.enable_appointment}
            />
          </div>
        )}
      </main>
    </div>
  );
}

function ListingUnavailable() {
  return (
    <div className="min-h-screen flex items-center justify-center px-5">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight">Listing not available</h1>
        <p className="text-sm text-muted-foreground mt-2">
          This listing may have been removed or is no longer active.
        </p>
      </div>
    </div>
  );
}
