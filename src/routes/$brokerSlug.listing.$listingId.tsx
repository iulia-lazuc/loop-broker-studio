import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { ChevronLeft, ChevronRight, MapPin, ImageIcon, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/$brokerSlug/listing/$listingId")({
  component: ListingDetail,
  notFoundComponent: ListingUnavailable,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
});

type Profile = { id: string; brand_name: string | null; full_name: string | null; logo_url: string | null; slug: string };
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
  const [photoIdx, setPhotoIdx] = useState(0);

  const { data: profile, isLoading: pl } = useQuery({
    queryKey: ["public-profile", brokerSlug],
    queryFn: async () => {
      if (isReservedSlug(brokerSlug)) throw notFound();
      const { data, error } = await (supabase.from("profiles" as never) as any)
        .select("id,brand_name,full_name,logo_url,slug")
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

  return (
    <div className="min-h-screen bg-background pb-32">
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
          <div className="flex items-center gap-2 min-w-0">
            {profile.logo_url && (
              <div className="h-7 w-7 rounded-full bg-secondary overflow-hidden flex-shrink-0">
                <img src={profile.logo_url} alt="" className="h-full w-full object-cover" />
              </div>
            )}
            <span className="text-sm font-medium truncate">{displayName}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl">
        <div className="relative bg-secondary aspect-[4/3] sm:aspect-[16/10] overflow-hidden">
          {photos.length > 0 ? (
            <>
              <img
                src={photos[photoIdx]}
                alt={listing.title}
                className="h-full w-full object-cover select-none"
                draggable={false}
              />
              {photos.length > 1 && (
                <>
                  <button
                    onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/80 backdrop-blur flex items-center justify-center"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/80 backdrop-blur flex items-center justify-center"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
                    {photos.map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 rounded-full transition-all ${i === photoIdx ? "w-6 bg-foreground" : "w-1.5 bg-foreground/40"}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="h-full w-full flex items-center justify-center">
              <ImageIcon className="h-8 w-8 text-muted-foreground" />
            </div>
          )}
        </div>

        <div className="px-5 pt-6">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{listing.title}</h1>
          <p className="text-xl mt-2">{formatEUR(listing.price)}</p>
          {listing.location && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2">
              <MapPin className="h-4 w-4" />{listing.location}
            </p>
          )}

          {listing.description && (
            <div className="mt-8 pt-8 border-t border-hairline">
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
                {listing.description}
              </p>
            </div>
          )}

          {/* Future contact section placeholder */}
          <div className="mt-16 h-32" aria-hidden />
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
