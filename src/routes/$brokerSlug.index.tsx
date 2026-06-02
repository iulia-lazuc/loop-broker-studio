import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatEUR } from "@/lib/image-utils";
import { isReservedSlug } from "@/lib/slug";
import { ImageIcon, MapPin } from "lucide-react";

export const Route = createFileRoute("/$brokerSlug/")({
  component: BrokerLanding,
  notFoundComponent: BrokerNotFound,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center px-5">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
});

type Profile = { id: string; brand_name: string | null; full_name: string | null; logo_url: string | null; slug: string };
type Listing = { id: string; title: string; price: number | null; location: string | null; photo_urls: string[] };

function BrokerLanding() {
  const { brokerSlug } = Route.useParams();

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

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="px-5 pt-10 pb-8 border-b border-hairline">
        <div className="mx-auto max-w-3xl flex items-center gap-4">
          {profile.logo_url && (
            <div className="h-14 w-14 rounded-full overflow-hidden bg-secondary flex-shrink-0">
              <img src={profile.logo_url} alt="" className="h-full w-full object-cover" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight truncate">{displayName}</h1>
            <p className="text-sm text-muted-foreground mt-1">Properties</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pt-8">
        {ll && <SkeletonGrid />}

        {!ll && listings && listings.length === 0 && (
          <div className="py-20 text-center">
            <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
              <ImageIcon className="h-6 w-6 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-medium">No listings yet</h2>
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
                      <img src={l.photo_urls[0]} alt={l.title} className="h-full w-full object-cover" />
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
                        <MapPin className="h-3 w-3 flex-shrink-0" />{l.location}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

function SkeletonPage() {
  return (
    <div className="min-h-screen px-5 pt-10">
      <div className="mx-auto max-w-3xl">
        <div className="h-8 w-48 bg-secondary rounded animate-pulse" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-64 rounded-xl bg-secondary animate-pulse" />)}
        </div>
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-64 rounded-xl bg-secondary animate-pulse" />)}
    </div>
  );
}

function BrokerNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-5">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight">Broker not found</h1>
        <p className="text-sm text-muted-foreground mt-2">
          This page doesn't exist or has moved.
        </p>
      </div>
    </div>
  );
}
