// Capture UTM + traffic source attribution from the current browser context.
export type Attribution = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  referrer: string | null;
  landing_path: string | null;
  user_agent: string | null;
};

export function captureAttribution(): Attribution {
  if (typeof window === "undefined") {
    return {
      utm_source: null, utm_medium: null, utm_campaign: null,
      utm_term: null, utm_content: null,
      referrer: null, landing_path: null, user_agent: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const pick = (k: string) => {
    const v = params.get(k);
    return v && v.length > 0 ? v.slice(0, 200) : null;
  };
  return {
    utm_source: pick("utm_source"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
    utm_term: pick("utm_term"),
    utm_content: pick("utm_content"),
    referrer: document.referrer ? document.referrer.slice(0, 500) : null,
    landing_path: (window.location.pathname + window.location.search).slice(0, 500),
    user_agent: navigator.userAgent ? navigator.userAgent.slice(0, 300) : null,
  };
}
