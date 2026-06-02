import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { MapPin, ArrowLeft } from "lucide-react";
import { PhotoGallery } from "@/components/PhotoGallery";
import { BrokerCTAs } from "@/components/BrokerCTAs";

export const Route = createFileRoute("/$brokerSlug/listing/$listingId")({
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
  logo_url: string | null;
  avatar_url: string | null;
  slug: string;
  phone: string | null;
};
type Listing = {
  id: string;
  title: string;
  price: number | null;
  location: string | null;
  description: string | null;
  photo_urls: string[];
  status: string;
  broker_id: string;
};

function ListingDetail() {
  const { brokerSlug, listingId } = Route.useParams();

  const { data: profile, isLoading: pl } = useQuery({
    queryKey: ["public-profile-min", brokerSlug],
    queryFn: async () => {
      if (isReservedSlug(brokerSlug)) throw notFound();
      const { data, error } = await (supabase.from("profiles" as never) as any)
        .select("id,brand_name,full_name,logo_url,avatar_url,slug,phone")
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
        .select("id,title,price,location,description,photo_urls,status,broker_id")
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
      <div className="min-h-screen px-5 pt-10 max-w-3xl mx-auto">
        <div className="aspect-[4/3] rounded-xl bg-secondary animate-pulse" />
        <div className="h-8 w-2/3 bg-secondary rounded mt-6 animate-pulse" />
      </div>
    );
  }

  if (!profile || !listing) return <ListingUnavailable />;

  const photos = listing.photo_urls?.length ? listing.photo_urls : [];
  const displayName = profile.brand_name || profile.full_name || profile.slug;
  const headshot = profile.avatar_url || profile.logo_url;

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="border-b border-hairline">
        <div className="mx-auto max-w-3xl px-5 py-4 flex items-center gap-3">
          <Link
            to="/$brokerSlug"
            params={{ brokerSlug: profile.slug }}
            className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-secondary"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link
            to="/$brokerSlug"
            params={{ brokerSlug: profile.slug }}
            className="flex items-center gap-2 min-w-0 hover:opacity-80"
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

      <main className="mx-auto max-w-3xl">
        <PhotoGallery photos={photos} alt={listing.title} />

        <div className="px-5 pt-6 space-y-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{listing.title}</h1>
            <p className="text-xl mt-2">{formatEUR(listing.price)}</p>
            {listing.location && (
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2">
                <MapPin className="h-4 w-4" />{listing.location}
              </p>
            )}
          </div>

          {listing.description && (
            <div className="pt-8 border-t border-hairline">
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
                {listing.description}
              </p>
            </div>
          )}

          <div className="pt-8 border-t border-hairline">
            <BrokerCTAs brokerId={profile.id} phone={profile.phone} listingId={listing.id} context={listing.title} />
          </div>
        </div>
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
