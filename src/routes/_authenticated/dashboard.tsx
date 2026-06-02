import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { formatEUR } from "@/lib/image-utils";
import { Plus, MapPin, ImageIcon, Share2, Check } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

type Listing = {
  id: string;
  title: string;
  price: number | null;
  location: string | null;
  photo_urls: string[];
  status: string;
  reference_id: string | null;
};

function useBrokerSlug(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-profile-slug", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("slug")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      return data.slug as string;
    },
  });
}

function ShareButton({ slug, listingId, title }: { slug: string; listingId: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/${slug}/listing/${listingId}?utm_source=share`;

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const shareData = { title, text: title, url };
    if (navigator.share && navigator.canShare?.(shareData)) {
      try {
        await navigator.share(shareData);
      } catch {
        // User cancelled or share failed — swallow silently
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Clipboard denied — ignore
      }
    }
  };

  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <button
      onClick={handleShare}
      className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-secondary transition-colors"
      aria-label={canNativeShare ? "Share listing" : "Copy link"}
      title={canNativeShare ? "Share" : "Copy link"}
    >
      {copied ? (
        <Check className="h-4 w-4 text-success" />
      ) : (
        <Share2 className="h-4 w-4 text-muted-foreground" />
      )}
    </button>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const { data: slug } = useBrokerSlug(user?.id);
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-listings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("id,title,price,location,photo_urls,status,reference_id")
        .eq("broker_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Listing[];
    },
  });

  return (
    <div className="pb-32">
      <div className="px-5 pt-8 pb-6">
        <h1 className="text-3xl font-semibold tracking-tight">My Listings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {data?.length ?? 0} {data?.length === 1 ? "listing" : "listings"}
        </p>
      </div>

      {isLoading && (
        <div className="px-5 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-secondary animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="px-5 text-sm text-destructive">Couldn't load listings. {(error as Error).message}</div>
      )}

      {!isLoading && data && data.length === 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <ImageIcon className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">No listings yet</h2>
          <p className="text-sm text-muted-foreground mt-1">Add your first property to get started.</p>
          <Link to="/listings/new" className="inline-flex mt-6 h-11 items-center rounded-xl bg-primary text-primary-foreground px-5 text-sm font-medium">
            <Plus className="h-4 w-4 mr-1" /> Add Listing
          </Link>
        </div>
      )}

      {data && data.length > 0 && (
        <ul className="px-5 space-y-3">
          {data.map((l) => (
            <li key={l.id}>
              <div className="flex gap-3 p-3 rounded-xl border border-hairline hover:bg-secondary/50 transition-colors">
                <Link to="/listings/$id/edit" params={{ id: l.id }} className="contents">
                  <div className="h-20 w-20 rounded-lg bg-secondary overflow-hidden flex-shrink-0">
                    {l.photo_urls?.[0] ? (
                      <img src={l.photo_urls[0]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center">
                        <ImageIcon className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                </Link>
                <div className="flex-1 min-w-0">
                  <Link to="/listings/$id/edit" params={{ id: l.id }} className="block">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block h-1.5 w-1.5 rounded-full ${l.status === "active" ? "bg-success" : "bg-muted-foreground/50"}`} />
                      <span className="text-xs uppercase tracking-wider text-muted-foreground">{l.status}</span>
                    </div>
                    <h3 className="mt-1 font-medium truncate">{l.title}</h3>
                    <p className="text-sm text-muted-foreground">{formatEUR(l.price)}</p>
                    {l.location && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="h-3 w-3 flex-shrink-0" />{l.location}
                      </p>
                    )}
                  </Link>
                </div>
                {slug && (
                  <div className="flex items-start pt-1">
                    <ShareButton slug={slug} listingId={l.id} title={l.title} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur border-t border-hairline safe-bottom px-5 pt-3">
        <div className="mx-auto max-w-2xl">
          <Link to="/listings/new" className="flex h-12 items-center justify-center rounded-xl bg-primary text-primary-foreground text-base font-medium">
            <Plus className="h-5 w-5 mr-1" /> Add Listing
          </Link>
        </div>
      </div>
    </div>
  );
}
