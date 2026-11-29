import { LinkButton } from "@/components/ui/primitives";
import { VerifyLookupForm } from "@/components/verify-lookup-form";

const PILLARS = [
  {
    title: "Verify every offer",
    body: "Companies issue digitally signed offers with a unique ID and QR code. Candidate-uploaded letters are verified by the issuing company.",
  },
  {
    title: "Catch fakes and duplicates",
    body: "AI reads each letter (OCR), checks it for scam patterns and compares it with the amounts claimed. File hashes and fingerprints catch duplicates.",
  },
  {
    title: "Share only with consent",
    body: "Candidates decide which organizations see which details – company, status, CTC, fixed or variable pay – and can revoke access any time.",
  },
  {
    title: "Accountable by design",
    body: "Fraud reports are investigated before anyone is blacklisted, decisions are recorded with reasons, and appeals are always possible.",
  },
];

const ROLES = [
  { title: "Candidates & students", body: "Upload offers, track status, compare verified compensation, control what HR sees." },
  { title: "HR & companies", body: "Issue official offers, verify submitted letters, check a candidate's other offers with consent." },
  { title: "Placement coordinators", body: "Monitor placement outcomes and offer verification across companies – aggregates only." },
  { title: "Administrators", body: "Verify organizations, investigate fraud, manage the blacklist and appeals, audit every action." },
];

export default function HomePage() {
  return (
    <div className="space-y-12">
      <section aria-labelledby="hero-heading" className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h1 id="hero-heading" className="text-4xl font-bold tracking-tight text-slate-900">
            Trust every job offer.
          </h1>
          <p className="mt-4 text-lg text-slate-700">
            OfferTrust is a verified recruitment offer portal. Candidates, HR professionals and companies upload, verify and share
            offer information – while fake and duplicate offer letters are detected and fraud is handled transparently.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href="/register">Get started</LinkButton>
            <LinkButton href="/login" variant="secondary">
              Sign in
            </LinkButton>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Received an offer letter? Check it.</h2>
          <p className="mt-1 text-sm text-slate-700">
            Enter the offer ID printed on the letter (for example <span className="font-mono">OT-2026-7K3F9QWX</span>). No account needed.
          </p>
          <div className="mt-4">
            <VerifyLookupForm />
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-2xl font-bold">
          How OfferTrust works
        </h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((p) => (
            <li key={p.title} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">{p.title}</h3>
              <p className="mt-2 text-sm text-slate-700">{p.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="roles-heading">
        <h2 id="roles-heading" className="text-2xl font-bold">
          Built for every stakeholder
        </h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {ROLES.map((r) => (
            <li key={r.title} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">{r.title}</h3>
              <p className="mt-2 text-sm text-slate-700">{r.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
