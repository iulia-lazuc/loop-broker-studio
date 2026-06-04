import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from "recharts";
import { User, Building2, Inbox, Mail, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/home")({
  component: HomePage,
});

// ── Timeframe ──────────────────────────────────────────────────────────────

type Timeframe = "1D" | "1W" | "1M" | "3M";

const TF_DAYS: Record<Timeframe, number> = { "1D": 1, "1W": 7, "1M": 30, "3M": 90 };

function getStartDate(tf: Timeframe): Date {
  return new Date(Date.now() - TF_DAYS[tf] * 24 * 60 * 60 * 1000);
}

// ── Chart ──────────────────────────────────────────────────────────────────

function buildDailyTrend(
  leads: { created_at: string }[],
  tf: Timeframe,
): Array<{ day: string; count: number }> {
  // Dates are compared in UTC (Supabase stores UTC timestamps).
  // For a metrics dashboard this is acceptable; a future improvement
  // could localise to the broker's timezone.
  const start = getStartDate(tf);
  start.setUTCHours(0, 0, 0, 0);

  const map = new Map<string, number>();
  const cursor = new Date(start);
  const endIso = new Date().toISOString().slice(0, 10);

  while (cursor.toISOString().slice(0, 10) <= endIso) {
    map.set(cursor.toISOString().slice(0, 10), 0);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  for (const lead of leads) {
    const key = lead.created_at.slice(0, 10);
    if (map.has(key)) map.set(key, (map.get(key) ?? 0) + 1);
  }

  return Array.from(map.entries()).map(([iso, count]) => {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const label =
      tf === "1W"
        ? date.toLocaleDateString("en-GB", { weekday: "short" })
        : date.toLocaleDateString("en-GB", { month: "short", day: "numeric" });
    return { day: label, count };
  });
}

// ── Metric helpers ─────────────────────────────────────────────────────────

function pct(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)}%`;
}

// ── Page ───────────────────────────────────────────────────────────────────

function HomePage() {
  const { user } = useAuth();
  const [tf, setTf] = useState<Timeframe>("1M");

  // Leads in selected window (time-based)
  const { data: leads = [], isLoading: leadsLoading } = useQuery({
    queryKey: ["home-leads", user?.id, tf],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("status, created_at")
        .eq("broker_id", user!.id)
        .gte("created_at", getStartDate(tf).toISOString())
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as { status: string; created_at: string }[];
    },
  });

  // Listings — intentionally all-time: a listing's existence is not a time-series
  // event the way a lead submission is, so windowing by created_at would mislead
  // (e.g. showing "0 listings" for a broker who created them 3 months ago).
  const { data: listings = [], isLoading: listingsLoading } = useQuery({
    queryKey: ["home-listings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("status")
        .eq("broker_id", user!.id);
      if (error) throw error;
      return data as { status: string }[];
    },
  });

  // Computed metrics
  const metrics = useMemo(() => {
    const total = leads.length;
    const contacted = leads.filter((l) => l.status === "contacted").length;
    const closed = leads.filter((l) => l.status === "closed").length;
    const contactedOrClosed = contacted + closed;

    // Conversion rate: % of captured leads that were followed up (contacted or closed).
    const conversionRate = total === 0 ? null : (contactedOrClosed / total) * 100;

    // Success rate: % of engaged leads that reached 'closed'.
    // NOTE: 'closed' is not yet split into won vs lost. This metric therefore measures
    // "contacted leads that reached any closed outcome." When a closed-won / closed-lost
    // distinction is introduced, this should become closed-won / (contacted + closed-won + closed-lost)
    // to produce a true win rate.
    const successRate = contactedOrClosed === 0 ? null : (closed / contactedOrClosed) * 100;

    const activeListings = listings.filter((l) => l.status === "active").length;
    const totalListings = listings.length;

    return { total, conversionRate, successRate, activeListings, totalListings };
  }, [leads, listings]);

  const chartData = useMemo(() => (tf !== "1D" ? buildDailyTrend(leads, tf) : []), [leads, tf]);

  const isLoading = leadsLoading || listingsLoading;
  const TIMEFRAMES: Timeframe[] = ["1D", "1W", "1M", "3M"];

  return (
    <div className="px-5 pt-8 pb-32 space-y-8">
      {/* Title */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
        <p className="text-sm text-muted-foreground mt-1">Your business at a glance</p>
      </div>

      {/* Timeframe pills */}
      <div className="flex gap-1.5">
        {TIMEFRAMES.map((t) => (
          <button
            key={t}
            onClick={() => setTf(t)}
            className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors ${
              t === tf
                ? "bg-foreground text-background"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Metrics grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-secondary" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <MetricCard
            label="Total Leads"
            value={metrics.total.toString()}
            sub="captured this period"
          />
          {/* Listings shown all-time — see query comment above */}
          <MetricCard
            label="Listings"
            value={metrics.activeListings.toString()}
            sub={
              metrics.totalListings !== metrics.activeListings
                ? `active of ${metrics.totalListings} total`
                : "active listings"
            }
          />
          <MetricCard
            label="Conversion"
            value={pct(metrics.conversionRate)}
            sub="leads followed up"
          />
          <MetricCard label="Success" value={pct(metrics.successRate)} sub="engaged → closed" />
        </div>
      )}

      {/* Trend chart — only for 1W / 1M / 3M */}
      {tf !== "1D" && !isLoading && (
        <div>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
            Leads over time
          </p>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="leadFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d1d1f" stopOpacity={0.07} />
                    <stop offset="95%" stopColor="#1d1d1f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: "#6e6e73" }}
                  interval="preserveStartEnd"
                />
                <Tooltip
                  cursor={{ stroke: "#1d1d1f", strokeWidth: 1, strokeOpacity: 0.12 }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const v = payload[0].value as number;
                    return (
                      <div className="bg-background border border-hairline rounded-xl px-3 py-2 shadow-sm">
                        <p className="text-[10px] text-muted-foreground">{label}</p>
                        <p className="text-xs font-semibold mt-0.5">
                          {v} {v === 1 ? "lead" : "leads"}
                        </p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#1d1d1f"
                  strokeWidth={1.5}
                  fill="url(#leadFill)"
                  dot={false}
                  activeDot={{ r: 3, fill: "#1d1d1f", strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Section navigation */}
      <div>
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">Manage</p>
        <div className="grid grid-cols-2 gap-3">
          <NavTile
            icon={<User className="h-4 w-4" />}
            label="Brand"
            sub="Profile & settings"
            to="/profile"
          />
          <NavTile
            icon={<Building2 className="h-4 w-4" />}
            label="Listings"
            sub="Your properties"
            to="/dashboard"
          />
          {/* Leads route exists at /_authenticated/leads — inbox + all contacts tabs */}
          <NavTile
            icon={<Inbox className="h-4 w-4" />}
            label="Leads"
            sub="Inbox & contacts"
            to="/leads"
          />
          <NavTile
            icon={<Mail className="h-4 w-4" />}
            label="Outreach"
            sub="Coming soon"
            comingSoon
          />
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

function MetricCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-hairline p-4 space-y-1.5">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
        {label}
      </p>
      <p className="text-3xl font-semibold tracking-tight leading-none">{value}</p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function NavTile({
  icon,
  label,
  sub,
  to,
  comingSoon = false,
}: {
  icon: ReactNode;
  label: string;
  sub: string;
  to?: string;
  comingSoon?: boolean;
}) {
  const inner = (
    <div
      className={`rounded-2xl border border-hairline p-4 space-y-3 transition-colors ${
        comingSoon ? "opacity-40 cursor-not-allowed select-none" : "hover:bg-secondary/60"
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="h-8 w-8 rounded-xl bg-secondary flex items-center justify-center">
          {icon}
        </div>
        {!comingSoon && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground mt-0.5" />}
      </div>
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
    </div>
  );

  if (comingSoon) return <div aria-disabled="true">{inner}</div>;
  return <Link to={to!}>{inner}</Link>;
}
