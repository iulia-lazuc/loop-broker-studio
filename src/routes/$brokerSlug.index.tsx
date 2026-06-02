import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { phoneDisplay } from "@/lib/phone";
import { ImageIcon, MapPin, Mail, Phone } from "lucide-react";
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
  slug: string;
  bio: string | null;
  phone: string | null;
  public_email: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  linkedin_url: string | null;
  website_url: string | null;
};
type Listing = {
  id: string;
  title: string;
  price: number | null;
  location: string | null;
  photo_urls: string[];
};

const PROFILE_FIELDS =
  "id,brand_name,full_name,avatar_url,slug,bio,phone,public_email,instagram_url,facebook_url,tiktok_url,linkedin_url,website_url";

function BrokerLanding() {
  const { brokerSlug } = Route.useParams();

  const { data: profile, isLoading: pl } = useQuery({
    queryKey: ["public-profile", brokerSlug],
    queryFn: async () => {
      if (isReservedSlug(brokerSlug)) throw notFound();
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
        .select("id,title,price,location,photo_urls")
        .eq("broker_id", profile!.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Listing[];
    },
  });

  if (pl) return <SkeletonPage />;
  if (!profile) return <BrokerNotFound />;

  const displayName = profile.brand_name || profile.full_name || profile.slug;
  const headshot = profile.avatar_url;
  const tagline = profile.brand_name && profile.full_name ? profile.full_name : "Real estate";

  return (
    <div className="min-h-screen bg-background pb-16">
      {/* Hero */}
      <header className="px-5 pt-12 pb-10">
        <div className="mx-auto max-w-2xl flex flex-col items-center text-center">
          <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full overflow-hidden bg-secondary flex items-center justify-center">
            {headshot ? (
              <img src={headshot} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              <span className="text-2xl font-semibold text-muted-foreground">
                {displayName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-5">{displayName}</h1>
          <p className="text-sm text-muted-foreground mt-2">{tagline}</p>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 space-y-12">
        {/* About */}
        {profile.bio && (
          <section>
            <p className="text-[15px] leading-relaxed text-foreground/90 whitespace-pre-wrap text-center">
              {profile.bio}
            </p>
          </section>
        )}

        {/* Contact details */}
        {(profile.phone || profile.public_email) && (
          <section className="border-t border-hairline pt-8">
            <h2 className="text-xs uppercase tracking-wider text-muted-foreground mb-4 text-center">
              Contact
            </h2>
            <div className="flex flex-col items-center gap-2">
              {profile.phone && (
                <a
                  href={`tel:${phoneDisplay(profile.phone)}`}
                  className="flex items-center gap-2 text-sm hover:underline"
                >
                  <Phone className="h-4 w-4 text-muted-foreground" /> {phoneDisplay(profile.phone)}
                </a>
              )}
              {profile.public_email && (
                <a
                  href={`mailto:${profile.public_email}`}
                  className="flex items-center gap-2 text-sm hover:underline"
                >
                  <Mail className="h-4 w-4 text-muted-foreground" /> {profile.public_email}
                </a>
              )}
            </div>
          </section>
        )}

        {/* Social */}
        <section className="flex justify-center">
          <SocialLinks
            instagram_url={profile.instagram_url}
            facebook_url={profile.facebook_url}
            tiktok_url={profile.tiktok_url}
            linkedin_url={profile.linkedin_url}
            website_url={profile.website_url}
          />
        </section>

        {/* CTAs */}
        <section className="border-t border-hairline pt-8">
          <BrokerCTAs brokerSlug={profile.slug} phone={profile.phone} />
        </section>

        {/* Portfolio */}
        <section className="border-t border-hairline pt-8">
          <h2 className="text-lg font-semibold tracking-tight mb-5">Portfolio</h2>

          {ll && <SkeletonGrid />}

          {!ll && listings && listings.length === 0 && (
            <div className="py-12 text-center">
              <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
                <ImageIcon className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-base font-medium">No listings yet</h3>
              <p className="text-sm text-muted-foreground mt-1">Check back soon.</p>
            </div>
          )}

          {listings && listings.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {listings.map((l) => (
                <li key={l.id}>
                  <Link
                    to="/$brokerSlug/listing/$listingId"
                    params={{ brokerSlug: profile.slug, listingId: l.id }}
                    className="block rounded-xl border border-hairline overflow-hidden hover:bg-secondary/40 transition-colors"
                  >
                    <div className="aspect-[4/3] bg-secondary overflow-hidden">
                      {l.photo_urls?.[0] ? (
                        <img
                          src={l.photo_urls[0]}
                          alt={l.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center">
                          <ImageIcon className="h-6 w-6 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="font-medium truncate">{l.title}</h3>
                      <p className="text-sm mt-1">{formatEUR(l.price)}</p>
                      {l.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1 truncate">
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
    <div className="min-h-screen px-5 pt-12">
      <div className="mx-auto max-w-2xl flex flex-col items-center">
        <div className="h-24 w-24 rounded-full bg-secondary animate-pulse" />
        <div className="h-8 w-48 bg-secondary rounded mt-5 animate-pulse" />
        <div className="mt-12 w-full grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-xl bg-secondary animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-64 rounded-xl bg-secondary animate-pulse" />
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
