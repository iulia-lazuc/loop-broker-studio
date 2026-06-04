import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useEffect, useState } from "react";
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
  Instagram,
  Facebook,
  Linkedin,
  Globe,
  Music2,
} from "lucide-react";
import { ContactCapture } from "@/components/ContactCapture";

// ─── Types ────────────────────────────────────────────────────────────────────

type ServiceItem = { title: string; description: string };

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
  tagline: string | null;
  role_title: string | null;
  office_address: string | null;
  services: ServiceItem[];
};

type Listing = {
  id: string;
  title: string;
  price: number | null;
  currency: string;
  location: string | null;
  photo_urls: string[];
};

type MetaProfile = {
  full_name: string | null;
  brand_name: string | null;
  tagline: string | null;
  bio: string | null;
  avatar_url: string | null;
  slug: string;
};

const PROFILE_FIELDS = [
  "id", "brand_name", "full_name", "avatar_url", "logo_url", "slug", "bio",
  "phone", "public_email",
  "instagram_url", "facebook_url", "tiktok_url", "linkedin_url", "website_url",
  "enable_whatsapp", "enable_call", "enable_appointment",
  "tagline", "role_title", "office_address", "services",
].join(",");

// ─── Route ────────────────────────────────────────────────────────────────────

export const Route = createFileRoute("/$brokerSlug/")({
  loader: async ({ params }) => {
    if (isReservedSlug(params.brokerSlug)) return { meta: null };
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.from("profiles" as never) as any)
        .select("full_name,brand_name,tagline,bio,avatar_url,slug")
        .eq("slug", params.brokerSlug)
        .maybeSingle();
      return { meta: data as MetaProfile | null };
    } catch {
      return { meta: null };
    }
  },
  head: (ctx) => {
    const p = ctx.loaderData?.meta;
    if (!p) return {};
    const displayName = p.full_name || p.brand_name || p.slug;
    const title = `${displayName} · Real Estate`;
    const description =
      p.tagline ||
      (p.bio ? p.bio.slice(0, 160) : "Real estate, made personal.");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(p.avatar_url ? [{ property: "og:image", content: p.avatar_url }] : []),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        ...(p.avatar_url ? [{ name: "twitter:image", content: p.avatar_url }] : []),
      ],
    };
  },
  component: BrokerLanding,
  notFoundComponent: BrokerNotFound,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
});

// ─── Scroll reveal ────────────────────────────────────────────────────────────

function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (delay > 0) {
            setTimeout(() => setVisible(true), delay);
          } else {
            setVisible(true);
          }
          obs.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -40px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"
      } ${className}`}
    >
      {children}
    </div>
  );
}

// ─── Hero parallax ────────────────────────────────────────────────────────────

function useParallax() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el) return;
    let rafId = 0;
    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        el.style.transform = `translateY(${window.scrollY * 0.12}px)`;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return ref;
}

// ─── Smooth scroll ────────────────────────────────────────────────────────────

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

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
  const hasServices = Array.isArray(profile.services) && profile.services.length > 0;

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

      {/* 3 ── Services — hidden if empty */}
      {hasServices && <ServicesSection services={profile.services} />}

      {/* 4 ── Portfolio — hidden if no listings */}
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
  const heroName = profile.full_name || profile.brand_name || profile.slug;
  const eyebrow = profile.full_name && profile.brand_name ? profile.brand_name : null;
  const parallaxRef = useParallax();

  const socialItems = [
    { url: profile.instagram_url, Icon: Instagram, label: "Instagram" },
    { url: profile.facebook_url, Icon: Facebook, label: "Facebook" },
    { url: profile.tiktok_url, Icon: Music2, label: "TikTok" },
    { url: profile.linkedin_url, Icon: Linkedin, label: "LinkedIn" },
    { url: profile.website_url, Icon: Globe, label: "Website" },
  ].filter((s) => s.url);

  return (
    <section className="relative md:min-h-[100vh] md:flex md:items-stretch">
      {/* Photo panel */}
      <div className="md:w-[45%] md:flex-shrink-0 overflow-hidden">
        <div className="relative h-[72vw] min-h-[320px] max-h-[520px] md:h-full md:max-h-none bg-surface-warm">
          {profile.avatar_url ? (
            <div
              ref={parallaxRef}
              className="absolute inset-x-0 h-[calc(100%+80px)] -top-[40px] will-change-transform"
            >
              <img
                src={profile.avatar_url}
                alt={heroName}
                className="h-full w-full object-cover object-top"
              />
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center select-none">
              <span className="text-[25vw] md:text-[15vw] font-semibold text-foreground/[0.06] leading-none">
                {heroName.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          {profile.logo_url && (
            <div className="absolute bottom-5 left-5 md:bottom-8 md:left-8 z-10">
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
        <div className="w-full px-6 py-14 md:px-12 lg:px-16 xl:px-20 md:py-20 max-w-2xl">
          {eyebrow && (
            <Reveal>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium mb-5">
                {eyebrow}
              </p>
            </Reveal>
          )}
          <Reveal delay={eyebrow ? 60 : 0}>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight leading-[1.02]">
              {heroName}
            </h1>
          </Reveal>
          {profile.role_title && (
            <Reveal delay={100}>
              <p className="text-base text-muted-foreground mt-3 font-light tracking-wide">
                {profile.role_title}
              </p>
            </Reveal>
          )}
          <Reveal delay={140}>
            <p className="mt-5 text-lg text-muted-foreground font-light leading-relaxed max-w-sm">
              {profile.tagline || "Real estate, made personal."}
            </p>
          </Reveal>
          <Reveal delay={200}>
            <div className="mt-10">
              <a
                href="#contact"
                onClick={(e) => { e.preventDefault(); scrollTo("contact"); }}
                className="inline-flex items-center h-14 px-9 rounded-full bg-foreground text-background text-base font-medium hover:opacity-85 active:opacity-75 transition-opacity"
              >
                Get in touch
              </a>
            </div>
          </Reveal>
          {socialItems.length > 0 && (
            <Reveal delay={260}>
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
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── 2. About ─────────────────────────────────────────────────────────────────

function AboutSection({ bio }: { bio: string }) {
  return (
    <section id="about" className="bg-surface-warm py-24 md:py-32">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <Reveal>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium">
            About me
          </p>
        </Reveal>
        <Reveal delay={60}>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight mt-4 mb-12 md:mb-16">
            My story
          </h2>
        </Reveal>
        <div className="md:grid md:grid-cols-12 md:gap-12">
          <div className="md:col-span-8">
            <Reveal delay={120}>
              <div className="relative">
                <span
                  className="absolute -top-3 -left-2 text-8xl leading-none font-serif text-foreground/[0.05] select-none pointer-events-none"
                  aria-hidden
                >
                  "
                </span>
                <p className="relative text-[17px] sm:text-[18px] leading-loose text-foreground/80 whitespace-pre-wrap">
                  {bio}
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 3. Services — data-driven, hidden if empty ───────────────────────────────

function ServicesSection({ services }: { services: ServiceItem[] }) {
  const gridClass =
    services.length === 1
      ? "sm:grid-cols-1 max-w-md"
      : services.length === 2
        ? "sm:grid-cols-2"
        : services.length === 3
          ? "sm:grid-cols-3"
          : "sm:grid-cols-2 lg:grid-cols-4";

  return (
    <section className="bg-background py-24 md:py-32">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <Reveal>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium">
            What I offer
          </p>
        </Reveal>
        <Reveal delay={60}>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight mt-4 mb-14 md:mb-18">
            How I can help
          </h2>
        </Reveal>
        <div className={`grid gap-10 md:gap-12 ${gridClass}`}>
          {services.map((svc, i) => (
            <Reveal key={i} delay={100 + i * 60}>
              <div className="border-t border-foreground/12 pt-5">
                <p className="text-[11px] font-mono text-muted-foreground mb-3 tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="font-semibold text-base mb-2.5">{svc.title}</h3>
                <p className="text-[15px] text-muted-foreground leading-relaxed">
                  {svc.description}
                </p>
              </div>
            </Reveal>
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
    <section id="portfolio" className="bg-surface-warm py-24 md:py-32">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <Reveal>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium">
            Portfolio
          </p>
        </Reveal>
        <Reveal delay={60}>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight mt-4 mb-10">
            Current listings
          </h2>
        </Reveal>

        {loading && (
          <div className="grid sm:grid-cols-2 gap-6 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl overflow-hidden bg-background">
                <div className="aspect-[16/10] bg-secondary" />
                <div className="p-5 space-y-2.5">
                  <div className="h-4 w-3/4 bg-secondary rounded" />
                  <div className="h-3.5 w-1/3 bg-secondary rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && listings && listings.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-6">
            {listings.map((l, i) => (
              <Reveal key={l.id} delay={120 + i * 50}>
                <Link
                  to="/$brokerSlug/listing/$listingId"
                  params={{ brokerSlug, listingId: l.id }}
                  className="group block"
                >
                  <article className="rounded-2xl overflow-hidden bg-background shadow-[0_2px_16px_rgba(0,0,0,0.07)] group-hover:shadow-[0_8px_40px_rgba(0,0,0,0.13)] transition-shadow duration-500">
                    <div className="relative aspect-[16/10] overflow-hidden">
                      {l.photo_urls?.[0] ? (
                        <>
                          <img
                            src={l.photo_urls[0]}
                            alt={l.title}
                            className="h-full w-full object-cover group-hover:scale-[1.04] transition-transform duration-700 ease-[cubic-bezier(0.25,0.46,0.45,0.94)]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />
                          {l.price != null && (
                            <div className="absolute bottom-0 inset-x-0 px-5 pb-4">
                              <p className="text-white font-semibold text-lg leading-tight drop-shadow-sm">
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
                      <h3 className="font-semibold text-[15px] leading-snug line-clamp-2">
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
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ─── 5. Contact ───────────────────────────────────────────────────────────────

function ContactSection({ profile }: { profile: Profile }) {
  return (
    <section id="contact" className="bg-background py-24 md:py-32">
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <div className="grid md:grid-cols-2 gap-14 md:gap-20 items-start">
          {/* Left: heading + copy + contact details */}
          <div>
            <Reveal>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium">
                Get in touch
              </p>
            </Reveal>
            <Reveal delay={60}>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight mt-4 mb-5">
                Let's talk
              </h2>
            </Reveal>
            <Reveal delay={100}>
              <p className="text-[16px] text-muted-foreground leading-relaxed">
                Whether you're buying, selling, or simply exploring your options — I'm here to
                help. Reach out and let's start the conversation.
              </p>
            </Reveal>

            {(profile.phone || profile.public_email) && (
              <Reveal delay={160}>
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
              </Reveal>
            )}
          </div>

          {/* Right: capture-first contact form, unchanged logic */}
          <Reveal delay={80}>
            <div className="rounded-2xl border border-hairline bg-secondary/30 p-6 md:p-8">
              <ContactCapture
                brokerSlug={profile.slug}
                brokerPhone={profile.phone}
                enableWhatsapp={profile.enable_whatsapp}
                enableCall={profile.enable_call}
                enableAppointment={profile.enable_appointment}
              />
            </div>
          </Reveal>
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
            {profile.role_title && (
              <p className="text-background/50 text-sm mt-1">{profile.role_title}</p>
            )}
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
              {profile.office_address && (
                <p className="text-sm text-background/50">{profile.office_address}</p>
              )}
            </div>
          </div>

          {/* Social + nav links */}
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
              <Link
                to="/privacy"
                className="block text-sm text-background/40 hover:text-background/70 transition-colors"
              >
                Privacy Policy
              </Link>
              <a
                href="#about"
                onClick={(e) => { e.preventDefault(); scrollTo("about"); }}
                className="block text-sm text-background/40 hover:text-background/70 transition-colors"
              >
                About
              </a>
              <a
                href="#contact"
                onClick={(e) => { e.preventDefault(); scrollTo("contact"); }}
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

// ─── Skeleton + 404 ───────────────────────────────────────────────────────────

function SkeletonPage() {
  return (
    <div className="min-h-screen animate-pulse">
      <div className="md:min-h-screen md:flex">
        <div className="md:w-[45%] h-[72vw] min-h-[320px] max-h-[520px] md:h-auto md:max-h-none bg-surface-warm" />
        <div className="flex-1 px-6 py-14 md:px-16 md:py-0 flex flex-col justify-center gap-5">
          <div className="h-2.5 w-24 bg-secondary rounded" />
          <div className="h-14 w-72 bg-secondary rounded-xl" />
          <div className="h-14 w-52 bg-secondary rounded-xl" />
          <div className="h-5 w-80 bg-secondary rounded mt-1" />
          <div className="h-14 w-40 bg-secondary rounded-full mt-2" />
        </div>
      </div>
      <div className="bg-surface-warm py-24 px-6">
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="h-2.5 w-20 bg-secondary rounded" />
          <div className="h-10 w-48 bg-secondary rounded-xl" />
          <div className="h-5 w-full max-w-lg bg-secondary rounded mt-8" />
          <div className="h-5 w-4/5 max-w-lg bg-secondary rounded" />
          <div className="h-5 w-2/3 max-w-lg bg-secondary rounded" />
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
