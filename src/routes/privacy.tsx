import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-6 py-14 md:py-20">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-12"
        >
          ← Back
        </Link>

        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mb-2">
          Privacy Policy
        </h1>
        <p className="text-sm text-muted-foreground mb-12">Last updated: June 2026</p>

        <div className="space-y-10 text-[15px] leading-relaxed text-foreground/80">
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">What this page is</h2>
            <p>
              This privacy policy applies to broker landing pages hosted on Loop Studio. Each
              landing page belongs to an independent real estate agent. When you submit your
              contact details via the form on a broker's page, those details are stored and
              processed as described below.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">What we collect</h2>
            <p>
              When you use the contact form, we collect your <strong>name</strong> and{" "}
              <strong>phone number</strong>. You may also optionally provide a preferred callback
              time window and a short message. We do not collect any other personal data
              automatically.
            </p>
            <p>
              We also record basic technical metadata at the time of submission — the page URL,
              your browser's user-agent string, and standard UTM attribution parameters from the
              URL — to help the broker understand how leads arrive.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Why we collect it</h2>
            <p>
              The sole purpose of collecting your name and phone number is to allow the broker to
              contact you in response to your enquiry. This is the basis of the processing:{" "}
              <em>you have asked to be contacted</em>.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Who sees your data</h2>
            <p>
              Your enquiry is visible only to the broker whose page you contacted. It is stored
              securely in a European Supabase project (PostgreSQL database hosted within the EU).
              We do not sell, share, or use your data for advertising or any purpose other than
              connecting you with the broker.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">How long we keep it</h2>
            <p>
              Enquiry records are kept until the broker deletes them or closes their account.
              There is no automated deletion schedule at this time. If you would like your data
              removed, please contact the broker directly using the email or phone shown on their
              page.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Your rights (GDPR)</h2>
            <p>
              If you are in the European Economic Area, you have the right to access, correct, or
              delete the personal data we hold about you, and to object to or restrict its
              processing. To exercise any of these rights, contact the broker whose page you used
              — their email address appears on their landing page or in the footer.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Cookies</h2>
            <p>
              Broker landing pages do not use cookies for tracking or advertising. Session state
              is not persisted between visits.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Contact</h2>
            <p>
              For any privacy-related question or deletion request, please reach out to the broker
              directly via the contact details on their landing page.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
