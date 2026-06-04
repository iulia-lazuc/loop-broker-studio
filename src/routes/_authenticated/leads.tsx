import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { phoneForWa, phoneDisplay } from "@/lib/phone";
import { Phone, MessageCircle, Inbox, ChevronDown, ChevronUp, ArrowLeft, Mail } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsPage,
});

// ── Types ──────────────────────────────────────────────────────────────────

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
};

type Listing = { id: string; title: string };

// ── Constants ──────────────────────────────────────────────────────────────

const STATUSES: { value: "all" | LeadStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

// ── Helpers ─────────────────────────────────────────────────────────────────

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

function StatusBadge({ status }: { status: LeadStatus }) {
  const styles: Record<LeadStatus, string> = {
    new: "bg-primary/10 text-primary",
    contacted: "bg-secondary text-foreground",
    closed: "bg-secondary text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-medium uppercase tracking-wider ${styles[status]}`}
    >
      {status}
    </span>
  );
}

// ── Page shell ─────────────────────────────────────────────────────────────

function LeadsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"inbox" | "contacts">("inbox");

  // ── Shared data (both tabs) ────────────────────────────────────────────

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

  const {
    data: allLeads = [],
    isLoading,
    error,
  } = useQuery({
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

  // ── Shared mutation ────────────────────────────────────────────────────

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: LeadStatus }) => {
      const { error } = await supabase.from("leads").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ["my-leads", user?.id] });
      const prev = qc.getQueryData<Lead[]>(["my-leads", user?.id]);
      qc.setQueryData<Lead[]>(
        ["my-leads", user?.id],
        (old) => old?.map((l) => (l.id === id ? { ...l, status } : l)) ?? [],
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

  const onUpdateStatus = (id: string, status: LeadStatus) => updateStatus.mutate({ id, status });

  const newCount = allLeads.filter((l) => l.status === "new").length;

  return (
    <div>
      {/* Header */}
      <div className="px-5 pt-8 pb-2">
        <h1 className="text-3xl font-semibold tracking-tight">Leads</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {newCount} new {newCount === 1 ? "lead" : "leads"}
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-hairline px-5 mt-2">
        {(["inbox", "contacts"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`mr-6 pb-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "inbox" ? "Inbox" : "All contacts"}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "inbox" ? (
        <InboxTab
          leads={allLeads}
          listings={listings ?? []}
          listingMap={listingMap}
          isLoading={isLoading}
          error={error as Error | null}
          onUpdateStatus={onUpdateStatus}
        />
      ) : (
        <ContactsTab
          leads={allLeads}
          listings={listings ?? []}
          listingMap={listingMap}
          isLoading={isLoading}
          onUpdateStatus={onUpdateStatus}
        />
      )}
    </div>
  );
}

// ── Inbox tab ──────────────────────────────────────────────────────────────

const INBOX_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

function InboxTab({
  leads,
  listings,
  listingMap,
  isLoading,
  error,
  onUpdateStatus,
}: {
  leads: Lead[];
  listings: Listing[];
  listingMap: Map<string, string>;
  isLoading: boolean;
  error: Error | null;
  onUpdateStatus: (id: string, status: LeadStatus) => void;
}) {
  // Default to "new" — broker should immediately see unactioned leads
  const [statusFilter, setStatusFilter] = useState<LeadStatus>("new");
  const [listingFilter, setListingFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // Prompt shown after tapping Call/WhatsApp on a "new" lead
  const [pendingContactId, setPendingContactId] = useState<string | null>(null);

  // Counts computed from the full leads array so pills always show total, not filtered
  const statusCounts = useMemo(
    () => ({
      new: leads.filter((l) => l.status === "new").length,
      contacted: leads.filter((l) => l.status === "contacted").length,
      closed: leads.filter((l) => l.status === "closed").length,
    }),
    [leads],
  );

  const filtered = useMemo(() => {
    return leads.filter((l) => {
      if (l.status !== statusFilter) return false;
      if (listingFilter !== "all") {
        if (listingFilter === "none" && l.listing_id) return false;
        if (listingFilter !== "none" && l.listing_id !== listingFilter) return false;
      }
      return true;
    });
  }, [leads, statusFilter, listingFilter]);

  const pendingLead = pendingContactId
    ? (leads.find((l) => l.id === pendingContactId) ?? null)
    : null;

  return (
    <div className="pb-16">
      <div className="px-5 pt-4 pb-4 space-y-2">
        {/* Status pills with live counts — no "All" option */}
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {INBOX_STATUSES.map((s) => {
            const active = statusFilter === s.value;
            return (
              <button
                key={s.value}
                onClick={() => setStatusFilter(s.value)}
                className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? "bg-foreground text-background" : "bg-secondary text-foreground"
                }`}
              >
                {s.label} {statusCounts[s.value]}
              </button>
            );
          })}
        </div>
        {listings.length > 0 && (
          <select
            value={listingFilter}
            onChange={(e) => setListingFilter(e.target.value)}
            className="h-9 w-full rounded-lg border border-hairline bg-background px-3 text-sm"
          >
            <option value="all">All listings</option>
            <option value="none">General enquiry</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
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
        <div className="px-5 text-sm text-destructive">Couldn't load leads. {error.message}</div>
      )}

      {/* "All caught up" when New filter is empty */}
      {!isLoading && filtered.length === 0 && statusFilter === "new" && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">You're all caught up</h2>
          <p className="text-sm text-muted-foreground mt-1">No new leads right now.</p>
        </div>
      )}

      {/* Generic empty for Contacted / Closed */}
      {!isLoading && filtered.length === 0 && statusFilter !== "new" && leads.length > 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium capitalize">No {statusFilter} leads</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
            Try a different filter.
          </p>
        </div>
      )}

      {/* No leads at all */}
      {!isLoading && leads.length === 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">No leads yet</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Share your listings to start receiving enquiries.
          </p>
        </div>
      )}

      {filtered.length > 0 && (
        <ul className="px-5 space-y-3">
          {filtered.map((lead) => {
            const listingTitle = lead.listing_id
              ? (listingMap.get(lead.listing_id) ?? "Listing")
              : "General enquiry";
            const isLong = (lead.message?.length ?? 0) > 140;
            const isExpanded = expanded[lead.id];
            const phoneIntl = phoneForWa(lead.phone);
            const waText = encodeURIComponent(
              lead.listing_id && listingMap.get(lead.listing_id)
                ? `Hi ${lead.name}, thanks for your interest in "${listingMap.get(lead.listing_id)}".`
                : `Hi ${lead.name}, thanks for reaching out.`,
            );

            return (
              <li key={lead.id} className="rounded-xl border border-hairline p-4 bg-background">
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
                  {lead.preferred_window && <span>Prefers: {lead.preferred_window}</span>}
                </div>

                {lead.message && (
                  <div className="mt-3 text-sm leading-relaxed">
                    {isLong && !isExpanded ? `${lead.message.slice(0, 140)}…` : lead.message}
                    {isLong && (
                      <button
                        onClick={() => setExpanded((e) => ({ ...e, [lead.id]: !isExpanded }))}
                        className="ml-1 text-xs text-primary inline-flex items-center"
                      >
                        {isExpanded ? (
                          <>
                            Less <ChevronUp className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            More <ChevronDown className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-4 flex items-center gap-2">
                  {/* Call — fires tel: immediately, then prompts if lead is "new" */}
                  <a
                    href={`tel:${phoneDisplay(lead.phone)}`}
                    onClick={() => {
                      if (lead.status === "new") setPendingContactId(lead.id);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                  {/* WhatsApp — opens wa.me immediately, then prompts if lead is "new" */}
                  <a
                    href={`https://wa.me/${phoneIntl}?text=${waText}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      if (lead.status === "new") setPendingContactId(lead.id);
                    }}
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
                            onClick={() => onUpdateStatus(lead.id, s)}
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

      {/* "Mark as contacted?" prompt — appears AFTER Call/WhatsApp fires on a new lead */}
      {pendingLead && (
        <div className="fixed bottom-0 inset-x-0 z-50 bg-background border-t border-hairline px-5 py-4 safe-bottom">
          <div className="max-w-2xl mx-auto">
            <p className="text-sm font-medium mb-3">
              Mark <span className="font-semibold">{pendingLead.name}</span> as contacted?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  onUpdateStatus(pendingContactId!, "contacted");
                  setPendingContactId(null);
                }}
                className="flex-1 h-11 rounded-xl bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Yes, contacted
              </button>
              <button
                onClick={() => setPendingContactId(null)}
                className="flex-1 h-11 rounded-xl bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
              >
                Not yet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Avatar helpers ─────────────────────────────────────────────────────────

const AVATAR_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: "#F5ECD7", fg: "#5C4A2A" }, // warm sand
  { bg: "#E3EEFF", fg: "#1E3A5F" }, // soft blue
  { bg: "#E4F0E8", fg: "#1F4A30" }, // sage
  { bg: "#FDE8EA", fg: "#7C2D35" }, // rose
  { bg: "#EDE8FE", fg: "#4C2D87" }, // lavender
  { bg: "#FEF0DC", fg: "#7C4A1A" }, // amber
  { bg: "#E2F5EF", fg: "#1A4A38" }, // mint
  { bg: "#FCEAF4", fg: "#7C2D5A" }, // blush
];

function nameColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = name.charCodeAt(i) + ((h << 5) - h);
    h |= 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function nameInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

// ── All contacts tab ────────────────────────────────────────────────────────

type SortBy = "newest" | "oldest" | "name";

function ContactsTab({
  leads,
  listings,
  listingMap,
  isLoading,
  onUpdateStatus,
}: {
  leads: Lead[];
  listings: Listing[];
  listingMap: Map<string, string>;
  isLoading: boolean;
  onUpdateStatus: (id: string, status: LeadStatus) => void;
}) {
  const [search, setSearch] = useState("");
  const [listingFilter, setListingFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    let result = leads;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((l) => l.name.toLowerCase().includes(q) || l.phone.includes(q));
    }
    if (listingFilter === "none") result = result.filter((l) => !l.listing_id);
    else if (listingFilter !== "all") result = result.filter((l) => l.listing_id === listingFilter);

    if (sortBy === "oldest")
      return [...result].sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (sortBy === "newest") return [...result]; // already newest-first from the query
    return [...result].sort((a, b) => a.name.localeCompare(b.name)); // "name" default
  }, [leads, search, listingFilter, sortBy]);

  const selectedContact = useMemo(
    () => leads.find((l) => l.id === selectedId) ?? null,
    [leads, selectedId],
  );

  // Group contacts under sticky letter headers — only when sorted A–Z
  const sections = useMemo(() => {
    if (sortBy !== "name") return null;
    const groups = new Map<string, Lead[]>();
    for (const lead of filtered) {
      const first = lead.name.trim()[0]?.toUpperCase() ?? "#";
      const key = /[A-Z]/i.test(first) ? first.toUpperCase() : "#";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(lead);
    }
    const keys = Array.from(groups.keys()).sort((a, b) => {
      if (a === "#") return 1;
      if (b === "#") return -1;
      return a.localeCompare(b);
    });
    return keys.map((letter) => ({ letter, contacts: groups.get(letter)! }));
  }, [filtered, sortBy]);

  if (selectedContact) {
    return (
      <ContactDetail
        contact={selectedContact}
        listingTitle={
          selectedContact.listing_id
            ? (listingMap.get(selectedContact.listing_id) ?? "Listing")
            : "General enquiry"
        }
        onBack={() => setSelectedId(null)}
        onUpdateStatus={onUpdateStatus}
      />
    );
  }

  return (
    <div className="pb-24">
      {/* Filters */}
      <div className="px-5 pt-4 pb-3 space-y-2.5">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or phone…"
          className="h-9 w-full rounded-lg border border-hairline bg-background px-3 text-sm placeholder:text-muted-foreground"
        />

        {/* Listing filter + sort — status is the Inbox's job, not here */}
        <div className="flex gap-2 items-center">
          {listings.length > 0 && (
            <select
              value={listingFilter}
              onChange={(e) => setListingFilter(e.target.value)}
              className="h-7 flex-1 rounded-lg border border-hairline bg-background px-2 text-xs"
            >
              <option value="all">All listings</option>
              <option value="none">General enquiry</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          )}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="h-7 rounded-lg border border-hairline bg-background px-2 text-xs"
          >
            <option value="name">Name A–Z</option>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
        </div>

        {!isLoading && (
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "contact" : "contacts"}
          </p>
        )}
      </div>

      {/* Loading — thin row skeletons matching the actual layout */}
      {isLoading && (
        <div className="divide-y divide-hairline animate-pulse">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 px-5 h-14">
              <div className="h-9 w-9 rounded-full bg-secondary flex-shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-32 bg-secondary rounded" />
                <div className="h-3 w-24 bg-secondary rounded" />
              </div>
              <div className="h-8 w-8 rounded-full bg-secondary flex-shrink-0" />
              <div className="h-8 w-8 rounded-full bg-secondary flex-shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && filtered.length === 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">
            {leads.length === 0 ? "No contacts yet" : "No contacts match"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {leads.length === 0
              ? "Contacts appear here when leads come in."
              : "Try adjusting the filters."}
          </p>
        </div>
      )}

      {/* Contact list — sectioned under sticky letters (A–Z) or flat */}
      {filtered.length > 0 &&
        (sections ? (
          <div>
            {sections.map(({ letter, contacts }) => (
              <section key={letter}>
                {/* Sticky letter header sits below the fixed app header (top-14 = 56px) */}
                <div className="sticky top-14 z-10 bg-background/90 backdrop-blur-sm px-5 py-1.5 border-b border-hairline">
                  <span className="text-xs font-semibold text-muted-foreground">{letter}</span>
                </div>
                <ul className="divide-y divide-hairline">
                  {contacts.map((lead) => (
                    <ContactRow
                      key={lead.id}
                      lead={lead}
                      listingMap={listingMap}
                      onSelect={setSelectedId}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {filtered.map((lead) => (
              <ContactRow
                key={lead.id}
                lead={lead}
                listingMap={listingMap}
                onSelect={setSelectedId}
              />
            ))}
          </ul>
        ))}

      {/* Outreach affordance — structure only; sending is a future task */}
      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur-sm border-t border-hairline px-5 py-3 safe-bottom">
        <div className="max-w-2xl mx-auto">
          <button
            disabled
            className="w-full h-11 rounded-xl border border-hairline text-sm text-muted-foreground flex items-center justify-center gap-2 cursor-not-allowed opacity-50"
          >
            <Mail className="h-4 w-4" />
            Email {filtered.length} {filtered.length === 1 ? "contact" : "contacts"} — coming soon
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Contact row ─────────────────────────────────────────────────────────────

function ContactRow({
  lead,
  listingMap,
  onSelect,
}: {
  lead: Lead;
  listingMap: Map<string, string>;
  onSelect: (id: string) => void;
}) {
  const digits = phoneForWa(lead.phone);
  const listingTitle = lead.listing_id ? (listingMap.get(lead.listing_id) ?? null) : null;
  const waText = encodeURIComponent(
    listingTitle
      ? `Hi ${lead.name}, thanks for your interest in "${listingTitle}".`
      : `Hi ${lead.name}!`,
  );
  const color = nameColor(lead.name);
  const initials = nameInitials(lead.name);

  return (
    <li className="flex items-center px-5 h-14">
      {/* Colored initials avatar */}
      <div
        className="h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold select-none mr-3"
        style={{ backgroundColor: color.bg, color: color.fg }}
      >
        {initials}
      </div>

      {/* Name + phone — tap opens ContactDetail */}
      <button onClick={() => onSelect(lead.id)} className="flex-1 min-w-0 text-left py-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-sm font-medium truncate">{lead.name}</span>
          {/* Dot shown only for "new" leads — one clear meaning */}
          {lead.status === "new" && (
            <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0" />
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate mt-0.5">{lead.phone}</p>
      </button>

      {/* Inline Call — fires tel: directly, does NOT open detail */}
      <a
        href={`tel:${phoneDisplay(lead.phone)}`}
        className="h-10 w-10 flex items-center justify-center rounded-full hover:bg-secondary transition-colors flex-shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={`Call ${lead.name}`}
      >
        <Phone className="h-4 w-4" />
      </a>

      {/* Inline WhatsApp — fires wa.me directly, does NOT open detail */}
      {digits && (
        <a
          href={`https://wa.me/${digits}?text=${waText}`}
          target="_blank"
          rel="noreferrer"
          className="h-10 w-10 flex items-center justify-center rounded-full hover:bg-secondary transition-colors flex-shrink-0 text-muted-foreground hover:text-foreground"
          aria-label={`WhatsApp ${lead.name}`}
        >
          <MessageCircle className="h-4 w-4" />
        </a>
      )}
    </li>
  );
}

// ── Contact detail ──────────────────────────────────────────────────────────

function ContactDetail({
  contact,
  listingTitle,
  onBack,
  onUpdateStatus,
}: {
  contact: Lead;
  listingTitle: string;
  onBack: () => void;
  onUpdateStatus: (id: string, status: LeadStatus) => void;
}) {
  const waText = encodeURIComponent(
    listingTitle !== "General enquiry"
      ? `Hi ${contact.name}, thanks for your interest in "${listingTitle}".`
      : `Hi ${contact.name}, thanks for reaching out.`,
  );

  return (
    <div className="pb-24">
      {/* Back header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-hairline">
        <button
          onClick={onBack}
          className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-secondary transition-colors flex-shrink-0"
          aria-label="Back to contacts"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h2 className="font-semibold flex-1 truncate">{contact.name}</h2>
        <StatusBadge status={contact.status} />
      </div>

      <div className="px-5 py-5 space-y-6">
        {/* Phone + actions */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Phone</p>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-medium">{phoneDisplay(contact.phone)}</span>
            <a
              href={`tel:${phoneDisplay(contact.phone)}`}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
            >
              <Phone className="h-3.5 w-3.5" /> Call
            </a>
            <a
              href={`https://wa.me/${phoneForWa(contact.phone)}?text=${waText}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-secondary text-sm font-medium hover:bg-secondary/70 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </a>
          </div>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Source</p>
            <p className="text-sm font-medium mt-0.5 capitalize">{contact.source}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Captured</p>
            <p className="text-sm font-medium mt-0.5">
              {new Date(contact.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Listing</p>
            <p className="text-sm font-medium mt-0.5 truncate">{listingTitle}</p>
          </div>
        </div>

        {/* Optional fields */}
        {contact.preferred_window && (
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Preferred time
            </p>
            <p className="text-sm">{contact.preferred_window}</p>
          </div>
        )}

        {contact.message && (
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
              Message
            </p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap bg-secondary rounded-xl p-4">
              {contact.message}
            </p>
          </div>
        )}

        {/* Status update */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Status</p>
          <div className="flex gap-2 flex-wrap">
            {(["new", "contacted", "closed"] as LeadStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => onUpdateStatus(contact.id, s)}
                className={`h-9 px-4 rounded-xl text-sm font-medium capitalize transition-colors ${
                  contact.status === s
                    ? "bg-foreground text-background"
                    : "bg-secondary hover:bg-secondary/70"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
