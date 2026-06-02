import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Phone, MessageCircle, Inbox, ChevronDown, ChevronUp } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsPage,
});

type LeadStatus = "new" | "contacted" | "closed";

type Lead = {
  id: string;
  name: string;
  phone: string;
  message: string | null;
  preferred_window: string | null;
  status: LeadStatus;
  source: string;
  listing_id: string | null;
  created_at: string;
  listing?: { title: string } | null;
};

type Listing = { id: string; title: string };

const STATUSES: { value: "all" | LeadStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

function relTime(iso: string) {
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function intlPhone(p: string) {
  return p.replace(/[^\d]/g, "");
}

function StatusBadge({ status }: { status: LeadStatus }) {
  const styles: Record<LeadStatus, string> = {
    new: "bg-primary/10 text-primary",
    contacted: "bg-secondary text-foreground",
    closed: "bg-secondary text-muted-foreground",
  };
  return (
    <span className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-medium uppercase tracking-wider ${styles[status]}`}>
      {status}
    </span>
  );
}

function LeadsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"all" | LeadStatus>("all");
  const [listingFilter, setListingFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { data: listings } = useQuery({
    queryKey: ["my-listings-titles", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("id,title")
        .eq("broker_id", user!.id);
      if (error) throw error;
      return data as Listing[];
    },
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["my-leads", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("id,name,phone,message,preferred_window,status,source,listing_id,created_at")
        .eq("broker_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Lead[];
    },
  });

  const listingMap = useMemo(() => {
    const m = new Map<string, string>();
    listings?.forEach((l) => m.set(l.id, l.title));
    return m;
  }, [listings]);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (listingFilter !== "all") {
        if (listingFilter === "none" && l.listing_id) return false;
        if (listingFilter !== "none" && l.listing_id !== listingFilter) return false;
      }
      return true;
    });
  }, [data, statusFilter, listingFilter]);

  const newCount = data?.filter((l) => l.status === "new").length ?? 0;

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: LeadStatus }) => {
      const { error } = await supabase.from("leads").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ["my-leads", user?.id] });
      const prev = qc.getQueryData<Lead[]>(["my-leads", user?.id]);
      qc.setQueryData<Lead[]>(["my-leads", user?.id], (old) =>
        old?.map((l) => (l.id === id ? { ...l, status } : l)) ?? [],
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["my-leads", user?.id], ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["my-leads", user?.id] });
      qc.invalidateQueries({ queryKey: ["my-leads-new-count", user?.id] });
    },
  });

  return (
    <div className="pb-16">
      <div className="px-5 pt-8 pb-4">
        <h1 className="text-3xl font-semibold tracking-tight">Leads</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {newCount} new {newCount === 1 ? "lead" : "leads"}
        </p>
      </div>

      <div className="px-5 pb-4 space-y-2">
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {STATUSES.map((s) => {
            const active = statusFilter === s.value;
            return (
              <button
                key={s.value}
                onClick={() => setStatusFilter(s.value)}
                className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-foreground text-background"
                    : "bg-secondary text-foreground"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        {listings && listings.length > 0 && (
          <select
            value={listingFilter}
            onChange={(e) => setListingFilter(e.target.value)}
            className="h-9 w-full rounded-lg border border-hairline bg-background px-3 text-sm"
          >
            <option value="all">All listings</option>
            <option value="none">General enquiry</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        )}
      </div>

      {isLoading && (
        <div className="px-5 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-secondary animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="px-5 text-sm text-destructive">
          Couldn't load leads. {(error as Error).message}
        </div>
      )}

      {!isLoading && data && filtered.length === 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">
            {data.length === 0 ? "No leads yet" : "No leads match these filters"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
            {data.length === 0
              ? "Share your listings to start receiving enquiries."
              : "Try a different status or listing."}
          </p>
        </div>
      )}

      {filtered.length > 0 && (
        <ul className="px-5 space-y-3">
          {filtered.map((lead) => {
            const listingTitle = lead.listing_id
              ? listingMap.get(lead.listing_id) ?? "Listing"
              : "General enquiry";
            const isLong = (lead.message?.length ?? 0) > 140;
            const isExpanded = expanded[lead.id];
            const phoneIntl = intlPhone(lead.phone);
            const waText = encodeURIComponent(
              lead.listing_id && listingMap.get(lead.listing_id)
                ? `Hi ${lead.name}, thanks for your interest in "${listingMap.get(lead.listing_id)}".`
                : `Hi ${lead.name}, thanks for reaching out.`,
            );

            return (
              <li
                key={lead.id}
                className="rounded-xl border border-hairline p-4 bg-background"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-medium truncate">{lead.name}</h3>
                      <StatusBadge status={lead.status} />
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">{lead.phone}</p>
                  </div>
                  <time
                    className="text-xs text-muted-foreground flex-shrink-0"
                    title={new Date(lead.created_at).toLocaleString()}
                  >
                    {relTime(lead.created_at)}
                  </time>
                </div>

                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="truncate max-w-full">{listingTitle}</span>
                  <span className="uppercase tracking-wider">{lead.source}</span>
                  {lead.preferred_window && (
                    <span>Prefers: {lead.preferred_window}</span>
                  )}
                </div>

                {lead.message && (
                  <div className="mt-3 text-sm leading-relaxed">
                    {isLong && !isExpanded
                      ? `${lead.message.slice(0, 140)}…`
                      : lead.message}
                    {isLong && (
                      <button
                        onClick={() =>
                          setExpanded((e) => ({ ...e, [lead.id]: !isExpanded }))
                        }
                        className="ml-1 text-xs text-primary inline-flex items-center"
                      >
                        {isExpanded ? (
                          <>Less <ChevronUp className="h-3 w-3" /></>
                        ) : (
                          <>More <ChevronDown className="h-3 w-3" /></>
                        )}
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-4 flex items-center gap-2">
                  <a
                    href={`tel:${lead.phone}`}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                  <a
                    href={`https://wa.me/${phoneIntl}?text=${waText}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                  <div className="ml-auto">
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-hairline text-xs font-medium uppercase tracking-wider">
                        {lead.status} <ChevronDown className="h-3 w-3" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {(["new", "contacted", "closed"] as LeadStatus[]).map((s) => (
                          <DropdownMenuItem
                            key={s}
                            disabled={lead.status === s}
                            onClick={() =>
                              updateStatus.mutate({ id: lead.id, status: s })
                            }
                            className="capitalize"
                          >
                            {s}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
