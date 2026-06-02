import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { phoneDisplay, phoneForWa } from "@/lib/phone";
import {
  MapPin,
  Mail,
  Phone,
  MessageCircle,
  Building2,
  Users,
  ShieldCheck,
  Instagram,
  Facebook,
  Linkedin,
  Globe,
  Music2,
} from "lucide-react";
import { ContactCapture } from "@/components/ContactCapture";

export const Route = createFileRoute("/$brokerSlug/")({
  component: BrokerLanding,
  notFoundComponent: BrokerNotFound,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
});

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Services (static template copy — wire to real data when a DB field exists) ─

const SERVICES = [
  {
    Icon: Building2,
    title: "Local expertise",
    description:
      "Deep knowledge of the local market, neighbourhoods, and pricing dynamics — so every decision is an informed one.",
  },
  {
    Icon: Users,
    title: "Personal guidance",
    description:
      "Dedicated, one-on-one attention from first viewing to final signature. You're never just a number.",
  },
  {
    Icon: ShieldCheck,
    title: "End-to-end support",
    description:
      "Legal, financial, and negotiation support at every step, so you can focus on what matters most.",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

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

  const digits = phoneForWa(profile.phone);
  const stickyWaLink = profile.enable_whatsapp && digits ? `https://wa.me/${digits}` : null;
  const stickyTelLink = profile.enable_call && digits ? `tel:${phoneDisplay(profile.phone)}` : null;
  const showStickyBar = !!(stickyWaLink || stickyTelLink);
  const hasAnyCTA = profile.enable_whatsapp || profile.enable_call || profile.enable_appointment;
  const hasListings = !ll && listings && listings.length > 0;

  return (
    <div className={showStickyBar ? "pb-24 sm:pb-0" : undefined}>
      {/* ── Sticky mobile CTA bar ── */}
      {showStickyBar && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-sm border-t border-hairline px-4 flex gap-2.5 py-3 safe-bottom sm:hidden">
          {stickyWaLink && (
            <a
              href={stickyWaLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 h-12 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          )}
          {stickyTelLink && (
            <a
              href={stickyTelLink}
              className="flex-1 h-12 rounded-xl border border-foreground/20 text-foreground flex items-center justify-center gap-2 text-sm font-medium hover:bg-secondary transition-colors"
            >
              <Phone className="h-4 w-4" />
              Call
            </a>
          )}
        </div>
      )}

      {/* 1 ── Hero */}
      <HeroSection profile={profile} />

      {/* 2 ── About */}
      {profile.bio && <AboutSection bio={profile.bio} />}

      {/* 3 ── Services */}
      <ServicesSection />

      {/* 4 ── Portfolio */}
      {(ll || hasListings) && (
        <PortfolioSection listings={listings} loading={ll} brokerSlug={profile.slug} />
      )}

      {/* 5 ── Contact */}
      {hasAnyCTA && <ContactSection profile={profile} />}

      {/* 6 ── Footer */}
      <PageFooter profile={profile} />
    </div>
  );
}

// ─── 1. Hero ──────────────────────────────────────────────────────────────────

function HeroSection({ profile }: { profile: Profile }) {
  // Personal brand: person name is the headline, brand is the eyebrow
  const heroName = profile.full_name || profile.brand_name || profile.slug;
  const eyebrow = profile.full_name && profile.brand_name ? profile.brand_name : null;

  const hasSocial =
    profile.instagram_url ||
    profile.facebook_url ||
    profile.tiktok_url ||
    profile.linkedin_url ||
    profile.website_url;

  const socialItems = [
    { url: profile.instagram_url, Icon: Instagram, label: "Instagram" },
    { url: profile.facebook_url, Icon: Facebook, label: "Facebook" },
    { url: profile.tiktok_url, Icon: Music2, label: "TikTok" },
    { url: profile.linkedin_url, Icon: Linkedin, label: "LinkedIn" },
    { url: profile.website_url, Icon: Globe, label: "Website" },
  ].filter((s) => s.url);

  return (
    <section className="md:min-h-[90vh] md:flex md:items-stretch overflow-hidden">
      {/* Photo panel */}
      <div className="md:w-[42%] md:flex-shrink-0">
        <div className="relative h-[65vw] min-h-[280px] max-h-[500px] md:h-full md:max-h-none bg-surface-warm">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={heroName}
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center select-none">
              <span className="text-[28vw] md:text-[18vw] font-semibold text-foreground/[0.07] leading-none">
                {heroName.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          {/* Logo overlay bottom-left */}
          {profile.logo_url && (
            <div className="absolute bottom-4 left-4 md:bottom-6 md:left-6">
              <div className="h-10 px-3 rounded-lg bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center">
                <img
                  src={profile.logo_url}
                  alt=""
                  className="h-6 w-auto object-contain max-w-[120px]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Text panel */}
      <div className="flex-1 flex items-center bg-background">
        <div className="w-full px-6 py-12 md:px-12 lg:px-16 xl:px-20 md:py-16 max-w-xl">
          {eyebrow && (
            <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium mb-5">
              {eyebrow}
            </p>
          )}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.05]">
            {heroName}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground font-light leading-relaxed">
            Real estate, made personal.
          </p>

          <div className="mt-10">
            <a
              href="#contact"
              className="inline-flex items-center h-14 px-8 rounded-full bg-foreground text-background text-base font-medium hover:opacity-90 transition-opacity"
            >
              Get in touch
            </a>
          </div>

          {hasSocial && (
            <div className="flex flex-wrap items-center gap-2 mt-10">
              {socialItems.map(({ url, Icon, label }) => (
                <a
                  key={label}
                  href={url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="h-9 w-9 rounded-full border border-hairline flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors"
                >
                  <Icon className="h-3.5 w-3.5" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── 2. About ─────────────────────────────────────────────────────────────────

function AboutSection({ bio }: { bio: string }) {
  return (
    <section id="about" className="bg-surface-warm py-20 md:py-28">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
          About me
        </p>
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-3 mb-8">Who I am</h2>
        <div className="md:grid md:grid-cols-12 md:gap-12">
          <div className="md:col-span-7">
            <p className="text-[17px] leading-relaxed text-foreground/80 whitespace-pre-wrap">
              {bio}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 3. Services ──────────────────────────────────────────────────────────────

function ServicesSection() {
  return (
    <section className="bg-background py-20 md:py-28">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
          What I offer
        </p>
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-3 mb-12 md:mb-16">
          How I can help
        </h2>
        <div className="grid sm:grid-cols-3 gap-10 md:gap-14">
          {SERVICES.map(({ Icon, title, description }) => (
            <div key={title}>
              <div className="h-11 w-11 rounded-xl bg-secondary flex items-center justify-center mb-5">
                <Icon className="h-5 w-5 text-foreground" />
              </div>
              <h3 className="text-base font-semibold mb-2">{title}</h3>
              <p className="text-[15px] text-muted-foreground leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── 4. Portfolio ─────────────────────────────────────────────────────────────

function PortfolioSection({
  listings,
  loading,
  brokerSlug,
}: {
  listings: Listing[] | undefined;
  loading: boolean;
  brokerSlug: string;
}) {
  return (
    <section id="portfolio" className="bg-surface-warm py-20 md:py-28">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
          Properties
        </p>
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-3 mb-10">
          Current listings
        </h2>

        {loading && (
          <div className="grid sm:grid-cols-2 gap-6 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl overflow-hidden bg-background shadow-sm">
                <div className="aspect-[4/3] bg-secondary" />
                <div className="p-5 space-y-2.5">
                  <div className="h-4 w-3/4 bg-secondary rounded" />
                  <div className="h-4 w-1/2 bg-secondary rounded" />
                  <div className="h-3.5 w-2/5 bg-secondary rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && listings && listings.length > 0 && (
          <ul className="grid sm:grid-cols-2 gap-6">
            {listings.map((l) => (
              <li key={l.id}>
                <Link
                  to="/$brokerSlug/listing/$listingId"
                  params={{ brokerSlug, listingId: l.id }}
                  className="group block"
                >
                  <article className="rounded-2xl overflow-hidden bg-background shadow-sm group-hover:shadow-md transition-shadow duration-300">
                    <div className="relative aspect-[4/3] overflow-hidden">
                      {l.photo_urls?.[0] ? (
                        <>
                          <img
                            src={l.photo_urls[0]}
                            alt={l.title}
                            className="h-full w-full object-cover group-hover:scale-[1.04] transition-transform duration-700"
                          />
                          {l.price != null && (
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-5 pb-4 pt-12">
                              <p className="text-white font-semibold text-[17px] leading-tight">
                                {formatEUR(l.price)}
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="h-full w-full bg-secondary flex items-center justify-center">
                          <Building2 className="h-10 w-10 text-muted-foreground/25" />
                        </div>
                      )}
                    </div>
                    <div className="px-5 py-4">
                      <h3 className="font-semibold text-base leading-snug line-clamp-2">
                        {l.title}
                      </h3>
                      {!l.photo_urls?.[0] && l.price != null && (
                        <p className="font-semibold mt-1">{formatEUR(l.price)}</p>
                      )}
                      {l.location && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2 truncate">
                          <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                          {l.location}
                        </p>
                      )}
                    </div>
                  </article>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ─── 5. Contact ───────────────────────────────────────────────────────────────

function ContactSection({ profile }: { profile: Profile }) {
  return (
    <section id="contact" className="bg-background py-20 md:py-28">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <div className="grid md:grid-cols-2 gap-12 md:gap-20 items-start">
          {/* Left: heading + copy + contact details */}
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
              Get in touch
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-3 mb-5">
              Let's talk
            </h2>
            <p className="text-[15px] text-muted-foreground leading-relaxed">
              Whether you're buying, selling, or simply exploring your options — I'm here to help.
              Reach out and let's start the conversation.
            </p>

            {(profile.phone || profile.public_email) && (
              <div className="mt-8 space-y-3">
                {profile.phone && (
                  <a
                    href={`tel:${phoneDisplay(profile.phone)}`}
                    className="flex items-center gap-3.5 text-sm group"
                  >
                    <div className="h-10 w-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0 group-hover:bg-secondary/80 transition-colors">
                      <Phone className="h-4 w-4" />
                    </div>
                    <span className="group-hover:underline underline-offset-2">
                      {phoneDisplay(profile.phone)}
                    </span>
                  </a>
                )}
                {profile.public_email && (
                  <a
                    href={`mailto:${profile.public_email}`}
                    className="flex items-center gap-3.5 text-sm group"
                  >
                    <div className="h-10 w-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0 group-hover:bg-secondary/80 transition-colors">
                      <Mail className="h-4 w-4" />
                    </div>
                    <span className="group-hover:underline underline-offset-2">
                      {profile.public_email}
                    </span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Right: capture-first contact form */}
          <div>
            <ContactCapture
              brokerSlug={profile.slug}
              brokerPhone={profile.phone}
              enableWhatsapp={profile.enable_whatsapp}
              enableCall={profile.enable_call}
              enableAppointment={profile.enable_appointment}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 6. Footer ────────────────────────────────────────────────────────────────

function PageFooter({ profile }: { profile: Profile }) {
  const displayName = profile.brand_name || profile.full_name || profile.slug;

  const socialItems = [
    { url: profile.instagram_url, Icon: Instagram, label: "Instagram" },
    { url: profile.facebook_url, Icon: Facebook, label: "Facebook" },
    { url: profile.tiktok_url, Icon: Music2, label: "TikTok" },
    { url: profile.linkedin_url, Icon: Linkedin, label: "LinkedIn" },
    { url: profile.website_url, Icon: Globe, label: "Website" },
  ].filter((s) => s.url);

  return (
    <footer className="bg-foreground text-background py-16 md:py-20">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <div className="grid md:grid-cols-2 gap-12 items-start">
          {/* Brand + contact */}
          <div>
            <p className="text-lg font-semibold">{displayName}</p>
            <p className="text-background/50 text-sm mt-1">Real estate specialist</p>
            <div className="mt-6 space-y-2">
              {profile.phone && (
                <a
                  href={`tel:${phoneDisplay(profile.phone)}`}
                  className="block text-sm text-background/70 hover:text-background transition-colors"
                >
                  {phoneDisplay(profile.phone)}
                </a>
              )}
              {profile.public_email && (
                <a
                  href={`mailto:${profile.public_email}`}
                  className="block text-sm text-background/70 hover:text-background transition-colors"
                >
                  {profile.public_email}
                </a>
              )}
              {/* Address placeholder — wire to a real field when available */}
              <p className="text-sm text-background/40">Portugal</p>
            </div>
          </div>

          {/* Social + links */}
          <div className="md:text-right">
            {socialItems.length > 0 && (
              <div className="flex flex-wrap md:justify-end gap-2 mb-8">
                {socialItems.map(({ url, Icon, label }) => (
                  <a
                    key={label}
                    href={url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="h-9 w-9 rounded-full border border-background/15 flex items-center justify-center text-background/60 hover:text-background hover:border-background/30 transition-colors"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </a>
                ))}
              </div>
            )}
            <div className="space-y-2.5">
              <a
                href="#"
                className="block text-sm text-background/40 hover:text-background/70 transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href="#about"
                className="block text-sm text-background/40 hover:text-background/70 transition-colors"
              >
                About
              </a>
              <a
                href="#contact"
                className="block text-sm text-background/40 hover:text-background/70 transition-colors"
              >
                Contact
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-background/10 mt-12 pt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-background/30">
            © {new Date().getFullYear()} {displayName}. All rights reserved.
          </p>
          <p className="text-xs text-background/20">Powered by Loop Studio</p>
        </div>
      </div>
    </footer>
  );
}

// ─── Skeletons + 404 ──────────────────────────────────────────────────────────

function SkeletonPage() {
  return (
    <div className="min-h-screen animate-pulse">
      {/* Hero skeleton */}
      <div className="md:min-h-[90vh] md:flex">
        <div className="md:w-[42%] h-[65vw] min-h-[280px] md:h-auto bg-secondary" />
        <div className="flex-1 px-6 py-12 md:px-16 md:py-0 flex flex-col justify-center gap-4">
          <div className="h-3 w-24 bg-secondary rounded" />
          <div className="h-12 w-72 bg-secondary rounded-xl" />
          <div className="h-12 w-52 bg-secondary rounded-xl" />
          <div className="h-5 w-48 bg-secondary rounded mt-2" />
          <div className="h-14 w-40 bg-secondary rounded-full mt-4" />
        </div>
      </div>
      {/* About skeleton */}
      <div className="bg-surface-warm py-20 px-6">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="h-3 w-20 bg-secondary rounded" />
          <div className="h-9 w-40 bg-secondary rounded-xl" />
          <div className="h-4 w-full max-w-lg bg-secondary rounded mt-6" />
          <div className="h-4 w-4/5 max-w-lg bg-secondary rounded" />
          <div className="h-4 w-2/3 max-w-lg bg-secondary rounded" />
        </div>
      </div>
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
