import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { phoneDisplay, phoneForWa } from "@/lib/phone";
import { ImageIcon, MapPin, Mail, Phone, MessageCircle } from "lucide-react";
import { BrokerCTAs } from "@/components/BrokerCTAs";
import { SocialLinks } from "@/components/SocialLinks";

export const Route = createFileRoute("/$brokerSlug/")({
  component: BrokerLanding,
  notFoundComponent: BrokerNotFound,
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
  logo_url: string | null;
  slug: string;
  bio: string | null;
  phone: string | null;
  public_email: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  linkedin_url: string | null;
  website_url: string | null;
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
  photo_urls: string[];
};

const PROFILE_FIELDS = [
  "id",
  "brand_name",
  "full_name",
  "avatar_url",
  "logo_url",
  "slug",
  "bio",
  "phone",
  "public_email",
  "instagram_url",
  "facebook_url",
  "tiktok_url",
  "linkedin_url",
  "website_url",
  "enable_whatsapp",
  "enable_call",
  "enable_appointment",
].join(",");

function BrokerLanding() {
  const { brokerSlug } = Route.useParams();

  const { data: profile, isLoading: pl } = useQuery({
    queryKey: ["public-profile", brokerSlug],
    queryFn: async () => {
      if (isReservedSlug(brokerSlug)) throw notFound();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from("profiles" as never) as any)
        .select(PROFILE_FIELDS)
        .eq("slug", brokerSlug)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data as Profile;
    },
    retry: false,
  });

  const { data: listings, isLoading: ll } = useQuery({
    queryKey: ["public-listings", profile?.id],
    enabled: !!profile?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("id,title,price,currency,location,photo_urls")
        .eq("broker_id", profile!.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Listing[];
    },
  });

  if (pl) return <SkeletonPage />;
  if (!profile) return <BrokerNotFound />;

  // Display name: brand_name takes precedence; if both set, show full_name as subtitle
  const displayName = profile.brand_name || profile.full_name || profile.slug;
  const subName = profile.brand_name && profile.full_name ? profile.full_name : null;

  // Sticky bar: quick-action WhatsApp + Call, mobile only
  const digits = phoneForWa(profile.phone);
  const stickyWaLink = profile.enable_whatsapp && digits ? `https://wa.me/${digits}` : null;
  const stickyTelLink = profile.enable_call && digits ? `tel:${phoneDisplay(profile.phone)}` : null;
  const showStickyBar = !!(stickyWaLink || stickyTelLink);

  const hasAnyCTA = profile.enable_whatsapp || profile.enable_call || profile.enable_appointment;

  const hasSocialLinks =
    profile.instagram_url ||
    profile.facebook_url ||
    profile.tiktok_url ||
    profile.linkedin_url ||
    profile.website_url;

  return (
    <div className={`min-h-screen bg-background ${showStickyBar ? "pb-28 sm:pb-14" : "pb-14"}`}>
      {/* ── Sticky mobile CTA bar ── */}
      {showStickyBar && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-sm border-t border-hairline px-4 flex gap-2.5 py-3 safe-bottom sm:hidden">
          {stickyWaLink && (
            <a
              href={stickyWaLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 h-12 rounded-xl flex items-center justify-center gap-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#25D366" }}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          )}
          {stickyTelLink && (
            <a
              href={stickyTelLink}
              className="flex-1 h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Phone className="h-4 w-4" />
              Call
            </a>
          )}
        </div>
      )}

      {/* ── Hero ── */}
      <header className="px-5 pt-14 pb-10">
        <div className="mx-auto max-w-2xl flex flex-col items-center text-center">
          {/* Avatar with optional logo badge */}
          <div className="relative mb-5">
            <div className="h-28 w-28 rounded-full overflow-hidden bg-secondary ring-1 ring-black/[0.08] flex items-center justify-center">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-semibold text-muted-foreground">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            {profile.logo_url && (
              <div className="absolute -bottom-2 -right-2 h-10 w-10 rounded-full bg-white ring-2 ring-background shadow-sm overflow-hidden flex items-center justify-center p-1.5">
                <img src={profile.logo_url} alt="" className="h-full w-full object-contain" />
              </div>
            )}
          </div>

          {/* Name */}
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
            {displayName}
          </h1>
          {subName && <p className="text-[15px] text-muted-foreground mt-1.5">{subName}</p>}

          {/* Bio */}
          {profile.bio && (
            <p className="mt-4 text-[15px] leading-relaxed text-foreground/80 max-w-lg whitespace-pre-wrap">
              {profile.bio}
            </p>
          )}

          {/* Contact pills */}
          {(profile.phone || profile.public_email) && (
            <div className="flex flex-wrap justify-center gap-2 mt-5">
              {profile.phone && (
                <a
                  href={`tel:${phoneDisplay(profile.phone)}`}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-hairline text-sm hover:bg-secondary transition-colors"
                >
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                  {phoneDisplay(profile.phone)}
                </a>
              )}
              {profile.public_email && (
                <a
                  href={`mailto:${profile.public_email}`}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-hairline text-sm hover:bg-secondary transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  {profile.public_email}
                </a>
              )}
            </div>
          )}

          {/* Social links */}
          {hasSocialLinks && (
            <div className="mt-4">
              <SocialLinks
                instagram_url={profile.instagram_url}
                facebook_url={profile.facebook_url}
                tiktok_url={profile.tiktok_url}
                linkedin_url={profile.linkedin_url}
                website_url={profile.website_url}
              />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 space-y-12">
        {/* Contact CTAs */}
        {hasAnyCTA && (
          <section id="contact">
            <BrokerCTAs
              brokerSlug={profile.slug}
              phone={profile.phone}
              enableWhatsapp={profile.enable_whatsapp}
              enableCall={profile.enable_call}
              enableAppointment={profile.enable_appointment}
            />
          </section>
        )}

        {/* Portfolio */}
        <section className="border-t border-hairline pt-10">
          <h2 className="text-xl font-semibold tracking-tight mb-6">Portfolio</h2>

          {ll && <SkeletonGrid />}

          {!ll && listings?.length === 0 && (
            <div className="py-14 text-center">
              <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
                <ImageIcon className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="text-[15px] font-medium">No listings yet</p>
              <p className="text-sm text-muted-foreground mt-1">Check back soon.</p>
            </div>
          )}

          {listings && listings.length > 0 && (
            <ul className="grid gap-5 sm:grid-cols-2">
              {listings.map((l) => (
                <li key={l.id}>
                  <Link
                    to="/$brokerSlug/listing/$listingId"
                    params={{ brokerSlug: profile.slug, listingId: l.id }}
                    className="group block rounded-2xl overflow-hidden border border-hairline hover:shadow-lg transition-shadow duration-200"
                  >
                    <div className="relative aspect-[4/3] bg-secondary overflow-hidden">
                      {l.photo_urls?.[0] ? (
                        <>
                          <img
                            src={l.photo_urls[0]}
                            alt={l.title}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          {l.price != null && (
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-4 pb-3 pt-10">
                              <p className="text-white font-semibold text-base leading-tight">
                                {formatEUR(l.price)}
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="h-full w-full flex items-center justify-center">
                          <ImageIcon className="h-8 w-8 text-muted-foreground/40" />
                        </div>
                      )}
                    </div>
                    <div className="px-4 py-3.5">
                      <h3 className="font-medium leading-snug truncate">{l.title}</h3>
                      {!l.photo_urls?.[0] && l.price != null && (
                        <p className="text-sm font-semibold mt-0.5">{formatEUR(l.price)}</p>
                      )}
                      {l.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1.5 truncate">
                          <MapPin className="h-3 w-3 flex-shrink-0" />
                          {l.location}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

function SkeletonPage() {
  return (
    <div className="min-h-screen animate-pulse">
      <div className="px-5 pt-14 pb-10">
        <div className="mx-auto max-w-2xl flex flex-col items-center gap-3">
          <div className="h-28 w-28 rounded-full bg-secondary" />
          <div className="h-9 w-52 bg-secondary rounded-xl mt-2" />
          <div className="h-4 w-72 bg-secondary rounded" />
          <div className="h-4 w-48 bg-secondary rounded" />
        </div>
      </div>
      <div className="mx-auto max-w-2xl px-5">
        <div className="grid gap-5 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl overflow-hidden border border-hairline">
              <div className="aspect-[4/3] bg-secondary" />
              <div className="p-4 space-y-2">
                <div className="h-4 w-3/4 bg-secondary rounded" />
                <div className="h-3 w-1/2 bg-secondary rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 animate-pulse">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl overflow-hidden border border-hairline">
          <div className="aspect-[4/3] bg-secondary" />
          <div className="p-4 space-y-2">
            <div className="h-4 w-3/4 bg-secondary rounded" />
            <div className="h-3 w-1/2 bg-secondary rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

function BrokerNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-5">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight">Broker not found</h1>
        <p className="text-sm text-muted-foreground mt-2">This page doesn't exist or has moved.</p>
      </div>
    </div>
  );
}
