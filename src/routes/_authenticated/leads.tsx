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
  marketing_consent: boolean;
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
        .select(
          "id,name,phone,message,preferred_window,status,source,listing_id,created_at,marketing_consent",
        )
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

// ── Inbox tab (existing behaviour, unchanged) ──────────────────────────────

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
  const [statusFilter, setStatusFilter] = useState<"all" | LeadStatus>("all");
  const [listingFilter, setListingFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    return leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (listingFilter !== "all") {
        if (listingFilter === "none" && l.listing_id) return false;
        if (listingFilter !== "none" && l.listing_id !== listingFilter) return false;
      }
      return true;
    });
  }, [leads, statusFilter, listingFilter]);

  return (
    <div className="pb-16">
      <div className="px-5 pt-4 pb-4 space-y-2">
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {STATUSES.map((s) => {
            const active = statusFilter === s.value;
            return (
              <button
                key={s.value}
                onClick={() => setStatusFilter(s.value)}
                className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? "bg-foreground text-background" : "bg-secondary text-foreground"
                }`}
              >
                {s.label}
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

      {!isLoading && leads.length > 0 && filtered.length === 0 && (
        <div className="px-5 py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-medium">No leads match these filters</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
            Try a different status or listing.
          </p>
        </div>
      )}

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
                  <a
                    href={`tel:${phoneDisplay(lead.phone)}`}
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
    </div>
  );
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
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | LeadStatus>("all");
  const [listingFilter, setListingFilter] = useState("all");
  const [consentFilter, setConsentFilter] = useState<"all" | "opted-in">("all");
  const [sortBy, setSortBy] = useState<SortBy>("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Derive unique sources from current data
  const sources = useMemo(() => {
    const set = new Set(leads.map((l) => l.source));
    return Array.from(set).sort();
  }, [leads]);

  const filtered = useMemo(() => {
    let result = leads;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((l) => l.name.toLowerCase().includes(q) || l.phone.includes(q));
    }
    if (sourceFilter !== "all") result = result.filter((l) => l.source === sourceFilter);
    if (statusFilter !== "all") result = result.filter((l) => l.status === statusFilter);
    if (listingFilter === "none") result = result.filter((l) => !l.listing_id);
    else if (listingFilter !== "all") result = result.filter((l) => l.listing_id === listingFilter);
    if (consentFilter === "opted-in") result = result.filter((l) => l.marketing_consent);

    if (sortBy === "oldest")
      return [...result].sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (sortBy === "name") return [...result].sort((a, b) => a.name.localeCompare(b.name));
    return result; // "newest" is already ordered by the query
  }, [leads, search, sourceFilter, statusFilter, listingFilter, consentFilter, sortBy]);

  const filteredOptedIn = useMemo(
    () => filtered.filter((l) => l.marketing_consent).length,
    [filtered],
  );

  // Show contact detail when a row is tapped
  const selectedContact = useMemo(
    () => leads.find((l) => l.id === selectedId) ?? null,
    [leads, selectedId],
  );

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
      {/* Search */}
      <div className="px-5 pt-4 pb-3 space-y-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or phone…"
          className="h-9 w-full rounded-lg border border-hairline bg-background px-3 text-sm placeholder:text-muted-foreground"
        />

        {/* Source filter pills */}
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {["all", ...sources].map((s) => (
            <button
              key={s}
              onClick={() => setSourceFilter(s)}
              className={`h-7 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors capitalize ${
                sourceFilter === s
                  ? "bg-foreground text-background"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {s === "all" ? "All sources" : s}
            </button>
          ))}
        </div>

        {/* Status + consent + sort row */}
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                onClick={() => setStatusFilter(s.value)}
                className={`h-7 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  statusFilter === s.value
                    ? "bg-foreground text-background"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setConsentFilter((c) => (c === "all" ? "opted-in" : "all"))}
            className={`h-7 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              consentFilter === "opted-in"
                ? "bg-foreground text-background"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            Opted-in only
          </button>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="ml-auto h-7 rounded-lg border border-hairline bg-background px-2 text-xs"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>

        {/* Listing filter */}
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

        {/* Count */}
        {!isLoading && (
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "contact" : "contacts"}
            {filteredOptedIn > 0 && ` · ${filteredOptedIn} opted-in`}
          </p>
        )}
      </div>

      {/* Loading skeletons */}
      {isLoading && (
        <div className="px-5 space-y-2 animate-pulse">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-secondary" />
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

      {/* Contact rows */}
      {filtered.length > 0 && (
        <ul className="px-5 space-y-1.5">
          {filtered.map((lead) => {
            const listingTitle = lead.listing_id
              ? (listingMap.get(lead.listing_id) ?? "Listing")
              : "General enquiry";
            return (
              <li key={lead.id}>
                <button
                  onClick={() => setSelectedId(lead.id)}
                  className="w-full text-left rounded-xl border border-hairline p-3.5 hover:bg-secondary/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium truncate">{lead.name}</span>
                      <StatusBadge status={lead.status} />
                      {lead.marketing_consent && (
                        <span className="text-[10px] text-success font-medium">✓</span>
                      )}
                    </div>
                    <time className="text-xs text-muted-foreground flex-shrink-0">
                      {relTime(lead.created_at)}
                    </time>
                  </div>
                  <div className="flex gap-x-2.5 gap-y-0.5 flex-wrap mt-1 text-xs text-muted-foreground">
                    <span>{lead.phone}</span>
                    <span className="uppercase tracking-wider">{lead.source}</span>
                    <span className="truncate">{listingTitle}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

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
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Marketing consent
            </p>
            <p className="text-sm font-medium mt-0.5">{contact.marketing_consent ? "Yes" : "No"}</p>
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
