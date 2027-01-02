import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { Brand } from '@/components/layout/Brand';
import { ThemeControl } from '@/components/layout/ThemeControl';
import { PageEnter } from '@/components/motion/primitives';

function LegalShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="foundation-shell">
      <a className="skip-link" href="#legal-main">
        Skip to content
      </a>
      <header className="layout-container flex items-center justify-between gap-4 py-4">
        <Brand />
        <ThemeControl id="legal-theme-pill" />
      </header>
      <main id="legal-main" className="layout-container pb-16 pt-4 max-w-3xl" tabIndex={-1}>
        <PageEnter>
          <Link className="auth-back mb-4 inline-flex" to="/">
            <ArrowLeft size={16} aria-hidden="true" /> Back to Kinspace
          </Link>
          <h1 className="font-[var(--font-heading)] text-3xl sm:text-4xl font-extrabold tracking-tight">
            {title}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            Last updated: {updated}
          </p>
          <article className="mt-8 grid gap-6 text-[var(--color-foreground)] leading-relaxed">
            {children}
          </article>
        </PageEnter>
      </main>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalShell title="Privacy Policy" updated="28 December 2026">
      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">1. Who we are</h2>
        <p>
          Kinspace is an early-access web application for shared living, group travel planning, and
          private one-to-one IOUs. This policy describes only what the live application actually
          collects, stores, and enforces today.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          2. Authentication & data minimization
        </h2>
        <p>
          Sign-in uses Google OAuth (PKCE) or email and password through Supabase Auth when enabled.
          Email addresses and password hashes are managed by Supabase Auth; passwords are not stored
          in Kinspace profiles or sent to the Kinspace Worker. Kinspace strips Google provider
          tokens from browser storage and does not access Gmail, Contacts, Drive, or other Google
          APIs.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">3. Information stored</h2>
        <ul className="list-disc pl-5 grid gap-1.5">
          <li>
            Profile display name, preferred timezone, private bio, avatar color, optional private
            profile photo, and account creation/deactivation timestamps.
          </li>
          <li>
            Workspace memberships, roles, hashed invitation tokens/codes, and guest participant
            labels (no guest emails or phone numbers), workspace accent colors and optional shared
            cover photos, and optional trip gallery photos.
          </li>
          <li>
            Shared expenses (integer INR paise), immutable revisions, approvals, disputes, and
            manually recorded external settlements.
          </li>
          <li>
            Shared Living records (bills, chores, groceries, maintenance) and Group Travel plans
            (destinations, votes, itineraries, checklists).
          </li>
          <li>
            Workspace chat messages, announcements, polls, votes, and per-user read timestamps.
          </li>
          <li>
            Strictly private records: owner-only personal travel expenses, personal packing items,
            and two-participant-only private IOUs.
          </li>
          <li>
            Optional offline device storage: if you explicitly tap <strong>Save offline</strong> on
            a trip itinerary, only the route, dates, days, and stops are stored read-only on your
            device (scoped by your account ID and cleared on sign-out, account switch, deletion, or
            access denial). Kinspace’s service worker caches only static app shell assets and never
            caches API responses, Supabase requests, auth callbacks, tokens, chat messages, personal
            expenses, or private IOUs.
          </li>
        </ul>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          4. Isolation & Realtime privacy
        </h2>
        <p>
          Access is enforced server-side in PostgreSQL Row-Level Security (RLS) on all tables.
          Workspace owners and administrators cannot read another member’s personal travel expenses,
          personal checklists, or private 1-to-1 IOUs. Workspace Realtime channels are private,
          versioned, and broadcast invalidation pings only — never message text, personal expenses,
          or IOU data. Removing or departing a member rotates the workspace channel version.
          Workspace cover photos are available to current members only; owners and administrators
          can replace or remove them. Covers belong to the workspace and are not automatically
          removed when the uploader deactivates their account. Trip gallery photos are also shared
          with current trip members; their uploader and workspace administrators can remove them
          while the workspace is active. Shared photos may remain after a member leaves or
          deactivates. Copies already downloaded by other members cannot be recalled.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          5. Infrastructure & third parties
        </h2>
        <p>
          Kinspace runs on Cloudflare Workers and Supabase PostgreSQL (separate free-tier
          development and early-access preview databases). We do not run ad trackers, paid analytics
          SDKs, SMS/WhatsApp messaging APIs, payment gateways, or live banking integrations.
          External reminder links (such as WhatsApp click-to-chat) open only when you explicitly tap
          them.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          6. Your rights: export & deletion
        </h2>
        <p>
          From <strong>Account &amp; privacy</strong> you can download your own data as JSON or
          formula-safe CSV at any time. You may also deactivate and anonymize your account after
          transferring or archiving workspaces you own and resolving open IOUs, pending settlements,
          and pending revision approvals, and removing your profile photo. Deactivation clears your
          private bio and avatar color, deletes your personal travel expenses, personal checklist
          items, and read timestamps, removes you from active workspaces, and replaces your display
          name snapshots with “Former Member” / “Deleted User” so shared financial ledgers remain
          mathematically intact. Full removal of the underlying Supabase Auth login row currently
          requires owner-side administrator cleanup.
        </p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Service" updated="28 December 2026">
      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">1. Early-access preview</h2>
        <p>
          Kinspace is provided as an early-access portfolio and preview product on an “as is” basis
          without warranties of uninterrupted availability or permanent storage. Do not store
          government IDs, bank credentials, or sensitive legal documents inside Kinspace.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          2. No payment custody or banking
        </h2>
        <p>
          Kinspace never moves money, holds balances, initiates UPI/bank transfers, offers credit,
          or charges interest. All expenses, repayments, and private IOUs are record-keeping entries
          reflecting real-world external payments confirmed by participants.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          3. Shared accuracy & conduct
        </h2>
        <p>
          Participants are responsible for verifying recorded expenses, revision approvals, guest
          settlements (which are explicitly labelled as manually recorded), and group decisions. You
          agree not to abuse invitation codes, attempt unauthorized access, harass other members, or
          bypass rate limits.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          4. Reminders & external links
        </h2>
        <p>
          Reminder messages are strictly user-initiated and sent through your own device or WhatsApp
          app. External destination or accommodation links are user-submitted and not endorsed,
          verified, or monitored by Kinspace.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-[var(--font-heading)] text-xl font-bold">
          5. Account closure & history
        </h2>
        <p>
          Closing your account requires fresh Google verification and clearing active ownership or
          open financial obligations. Anonymized financial ledger entries remain preserved inside
          shared workspaces so other members’ balances do not become corrupted.
        </p>
      </section>
    </LegalShell>
  );
}
