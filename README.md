# OfferTrust – a transparent, verified recruitment offer portal

> **PromptWars 2026 · Codex Monarch Community** – *"Can you build a secure and transparent recruitment platform where every offer is verifiable, every stakeholder is accountable, and trust becomes the foundation of hiring?"*

OfferTrust lets **candidates, HR professionals, companies, placement coordinators and administrators** upload, verify and access recruitment offers. It **detects fake and duplicate offer letters** (AI + deterministic rules + hashing), enables **consent-based, field-level sharing** of verified compensation, and keeps everyone accountable through **fraud reports → investigation → blacklist → appeal**, all recorded in a **tamper-evident, hash-chained audit trail**.

**Stack:** Next.js 16 (App Router, Server Actions) · TypeScript (strict) · Prisma 7 + Neon Postgres · Google Gemini (OCR and fraud analysis) · Tailwind CSS 4 · Zod · jose · Vitest · Playwright + axe-core · GitHub Actions · Vercel

---

## Contents
1. [Requirement traceability](#1-requirement-traceability) – every line of the problem statement mapped to code
2. [How it works](#2-how-it-works)
3. [Architecture](#3-architecture)
4. [Security](#4-security)
5. [Efficiency](#5-efficiency)
6. [Testing](#6-testing)
7. [Accessibility](#7-accessibility)
8. [Running locally](#8-running-locally) and [demo accounts](#demo-accounts)

---

## 1. Requirement traceability

### What the platform should enable

| Problem statement | How OfferTrust delivers it | Where |
|---|---|---|
| Students can view verified offers released by participating companies and HR | Candidate dashboard of their own verified offers, plus a transparency dashboard of verified offers by company and role | `src/app/(app)/candidate`, `src/app/(app)/insights` |
| HR can check whether a candidate holds another offer and see its verified compensation, **subject to candidate consent** | "Candidate offer check": returns only **verified** offers and only the **fields the candidate consented to**; every lookup is audited and shown to the candidate | `consent.service.ts → lookupCandidateOffers`, `domain/consent.ts` |
| Companies maintain authentic records of the offers they issue | HR issues offers that are signed (HMAC-SHA256) with a unique ID, a QR-coded PDF and status tracking | `offer.service.ts → issueOffer`, `offer-letter-pdf.ts` |
| Fake offers and misleading information are identified and prevented | AI forensics (Gemini) + rule engine + claim-vs-document comparison + 3-layer duplicate detection; a human verifies | `submitCandidateOffer`, `domain/fraud-rules.ts`, `domain/duplicate-detection.ts` |
| A blacklist can flag candidates, HR or companies involved in **verified** fraud | Blacklisting is only possible on an **upheld** investigation with a written reason; it blocks uploads and issuing and shows warnings | `fraud.service.ts → decideReport`, `domain/blacklist.ts` |

### Key feature modules

| Module | Requirement | Implementation |
|---|---|---|
| **Candidate portal** | Registration & profile | `/register` (candidate), name, e-mail, college |
| | Upload offer letters | `/candidate/offers/new`: PDF/PNG/JPEG ≤ 4 MB, magic-byte checked, **AES-256-GCM encrypted at rest**, AI pre-fill |
| | View verified offers (company, role, CTC, fixed, variable, status) | `/candidate` table + `/offers/[id]` |
| | Track status (Offered, Accepted, Declined, Withdrawn, Joined) | Lifecycle state machine with per-actor permissions (`domain/offer-status.ts`) |
| | Control what HR can see | `/candidate/consent`: per organization, per field (company/role, status, CTC, fixed, variable), expiry 7/30/90 days or open-ended, revocable, with an access log |
| | Notifications on verification or updates | In-app notifications for verification, status changes, consent requests, investigations and appeals; unread badge in the nav |
| **HR & company portal** | Organization verification | Org registered with e-mail domain + CIN; HR e-mail **must match the org domain**; admin verifies identity before the org can act (`/admin/organizations`) |
| | Issue official offer letters | `/hr/offers/new` → signed offer + downloadable QR PDF |
| | Verify candidate-submitted letters | `/review` queue sorted by fraud risk; verify or reject with a reason |
| | Check if a candidate holds another offer | `/hr/lookup` (consent-gated, audited, rate-limited, resistant to account enumeration) |
| | View authorized compensation details | Redacted view: fields not shared show "Not shared" |
| | Track and update offer status | Withdraw / confirm joining from the offer page |
| **Offer verification system** | Document authenticity | HMAC signature over the offer terms (any edit invalidates it) + public `/verify/[id]` page and `/api/verify/[id]` JSON |
| | HR/company identity verification | Domain-bound HR accounts + admin-verified organizations |
| | Unique offer ID | `OT-2026-XXXXXXXX` (crypto-random, unambiguous alphabet) |
| | Duplicate offer detection | ① exact SHA-256 file hash ② normalized fingerprint (candidate + company + role + CTC + joining month) ③ text similarity of extracted letter text (copied template with the name swapped) |
| | Statuses Verified / Pending Verification / Rejected / Expired | `VerificationStatus` enum; Expired is applied automatically when the response deadline passes |
| | Digital audit trail | Append-only **hash-chained** log; chain integrity re-verified on the admin dashboard |
| **Transparency dashboard** | Verified offers by company and role | `/insights` |
| | Compensation comparison for candidates | Percentile bands (P25/median/P75) + "your offer is within/above/below the range" on the candidate dashboard |
| | Dashboard for placement coordinators and admins | `/coordinator`, `/admin`: placement rate, status funnels, fraud metrics |
| | **No public exposure of confidential data** | k-anonymity (groups < 3 offers are hidden, computed in SQL); the public verify page masks the candidate's name and never shows pay |
| **Blacklist & fraud reporting** | Report fake or misleading offers | `/reports/new` (by offer ID or organization, with category and evidence) |
| | Investigation and review before blacklisting | Open → Under review (notes) → Upheld / Dismissed; blacklisting only possible when upheld |
| | Appeals and explanations | `/appeals` (subject sees reason and evidence, files an explanation) → `/admin/appeals` (grant lifts the blacklist) |
| | Records of decisions and reasons | Reasons are mandatory (≥ 20 chars) and stored on reports, blacklist entries and appeals, plus in the audit chain |

### Innovation opportunities (the PDF lists these as optional)

| Idea | Status |
|---|---|
| AI-based offer-letter fraud detection | ✅ Gemini reads the document and returns a 0-100 risk score + specific signals; combined with rule flags so neither can mask the other |
| OCR extraction of salary and company details | ✅ Choosing a file auto-fills company, role, CTC, fixed, variable, dates; on submit, typed values are **cross-checked against the letter** (catches inflated salary claims) |
| Digital signatures and document verification | ✅ HMAC-SHA256 signed offers, QR code, public verification page and API |
| Blockchain-style immutable verification records | ✅ SHA-256 hash-chained audit log with batch verification (no blockchain dependency) |
| Automated duplicate offer detection | ✅ 3-layer detection (hash, fingerprint, text similarity) |
| Recruitment trends & compensation analytics | ✅ Percentile bands, placement funnel, verification and fraud metrics |

---

## 2. How it works

```
Company HR ──issue──▶ Signed offer (VERIFIED, OT-ID, QR PDF) ──notify──▶ Candidate
Candidate ──upload──▶ validate (magic bytes) ─▶ hash/fingerprint duplicate checks ─▶ Gemini OCR + forensics
                      ─▶ rule engine + claim-vs-letter check ─▶ risk score ─▶ encrypt & store (PENDING)
                      ─▶ issuing company's HR verifies/rejects (human-in-the-loop) ─▶ candidate notified
Candidate ──consent (fields, expiry)──▶ Organization ──lookup──▶ redacted, verified-only view (audited)
Anyone ──report──▶ Admin investigation ──upheld──▶ offer rejected (+ optional blacklist) ──▶ appeal ──▶ decision
Every state change ──▶ hash-chained audit log
```

The AI is advisory: it never approves or rejects anything by itself. If Gemini is slow or unavailable (25 s timeout, automatic model fallback), uploads still work with rule-based checks only.

## 3. Architecture

```
src/
  app/                       Routes only: parse input → authorize → call a service → render
    (public)/                Landing, public verification, login, registration
    (app)/                   Authenticated portals (candidate, hr, review, admin, coordinator, insights, reports, appeals)
    actions/                 Server Actions (thin): Zod validation + rate limits + service calls
    api/                     Document download (authorized) and public verification JSON
  server/
    domain/                  PURE business rules, no I/O, 100% unit-tested:
                             offer-status, consent, duplicate-detection, fraud-rules, audit-chain,
                             analytics, access (object-level authorization), blacklist, public-id
    services/                Orchestration: Prisma transactions + audit + notifications
    security/                Encryption, signatures, upload validation, rate limiting
    auth/                    Session tokens (jose), password hashing, data access layer guards
    ai/                      Provider-agnostic OfferAnalyzer interface + Gemini implementation
  components/                Accessible UI kit (forms, badges, tables) and shared views
  lib/                       Validators (Zod) and formatting shared by client and server
prisma/                      Schema, migrations, seed
tests/unit, tests/e2e        Vitest and Playwright suites
```

Design principles: business rules live in `server/domain` (pure functions), services handle I/O, routes stay thin; one validation schema per input; one error type (`AppError`) whose messages are safe to show users; every mutation is a single DB transaction that also writes its audit entry and notifications.

## 4. Security

| Threat | Mitigation |
|---|---|
| Broken access control / IDOR | Data-access-layer guards on every page/action (`requirePageUser`, `requireActionUser`, `requireVerifiedOrgUser`) **plus** object-level rules (`domain/access.ts`); 404 (not 403) for objects you can't see |
| Confidential pay leakage | Consent redaction in one tested function; verified-only disclosure; k-anonymity on analytics; public page shows no pay and masks the name |
| Injection | Prisma parameterized queries (raw SQL uses tagged templates); Zod validation on every input |
| XSS | React escaping; no `dangerouslySetInnerHTML`; strict CSP, `X-Content-Type-Options: nosniff` |
| CSRF | Server Actions enforce same-origin; `SameSite=Lax` httpOnly cookies |
| Session theft | HS256 JWT in an httpOnly, Secure, SameSite cookie, 8 h expiry; user re-loaded from DB on each request (role/blacklist changes apply immediately) |
| Brute force / enumeration | Rate limits on login, registration, upload, lookup and public verification; constant-work password checks for unknown e-mails; lookup returns identical responses for "no account" and "no consent" |
| Malicious uploads | Magic-byte validation, 4 MB cap, sanitized file names, never served from a public path, `Cache-Control: private, no-store` |
| Sensitive documents at rest | AES-256-GCM with a random IV per file; tampering is detected by the auth tag |
| Forged offers | HMAC-SHA256 signature over offer terms, constant-time comparison |
| Prompt injection via documents | Document passed as data with a fixed system instruction; JSON-schema-constrained output re-validated by Zod; AI output is advisory only |
| Tampering with records | Hash-chained audit log; serialized appends (`pg_advisory_xact_lock`); integrity check on the admin dashboard |
| Secrets | Only in environment variables, validated at startup (`server/env.ts`); `.env*` git-ignored |
| Clickjacking etc. | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS, Referrer-Policy, Permissions-Policy |

## 5. Efficiency

- **Indexed lookups:** duplicate checks hit indexes on `OfferDocument.sha256` and `Offer.fingerprint` (O(log n)); listings use composite indexes such as `(candidateId, createdAt)` and `(organizationId, verificationStatus)`.
- **Aggregation in the database:** percentiles (`percentile_cont`) and k-anonymity filtering (`HAVING COUNT(*) >= 3`) run in Postgres, so rows are never loaded into memory just to be counted.
- **Bounded work:** near-duplicate text comparison uses a window of 200 recent letters from the same company; lists are capped; the audit chain is verified in batches of 1,000.
- **Parallel I/O:** independent queries run with `Promise.all`; per-request memoization of the current user (`React.cache`).
- **Minimal client JS:** Server Components by default; client components only for forms and navigation state; the chart is server-rendered SVG.
- **Serverless-friendly:** a single pooled Prisma client (Neon pooler, `pg` adapter); AI calls have a timeout and fallback.

## 6. Testing

| Suite | Command | What it covers |
|---|---|---|
| Unit (Vitest) | `npm test` / `npm run test:coverage` | 72 tests: lifecycle state machine, expiry, consent redaction, duplicate detection, fraud rules and scoring, claim-vs-letter mismatch, audit chain tamper detection, encryption, signatures, upload validation, rate limiting, session tokens, object-level authorization, validators, AI output parsing |
| End-to-end (Playwright) | `npm run test:e2e` | Access control, public verification, issuing offers, HR rejecting a fraudulent letter, candidate upload with inflated claims and duplicate blocking, consent grant → lookup → revoke, full report → investigation → blacklist → appeal → lift flow |
| Accessibility (axe-core in Playwright) | included in `test:e2e` | WCAG 2.1 A/AA scan of every public, candidate, HR, coordinator and admin page; skip-link keyboard test |
| Static checks | `npm run lint`, `npm run typecheck` | ESLint (Next.js rules) and strict TypeScript |
| CI | `.github/workflows/ci.yml` | lint → typecheck → unit tests with coverage → production build on every push/PR |

Testability is designed in: business rules are pure functions; the AI provider sits behind an `OfferAnalyzer` interface (`nullAnalyzer` for tests); time-dependent functions accept `now`; the rate limiter accepts a clock.

## 7. Accessibility

- Semantic landmarks (`header`, `nav`, `main`), one `h1` per page, skip-to-content link, `aria-current` on the active nav item.
- Every input has a visible `<label>`; hints and errors are linked with `aria-describedby`; invalid fields get `aria-invalid`; checkbox groups use `fieldset`/`legend`.
- Form results are announced through live regions (`role="status"` / `role="alert"`); pending buttons show progress text.
- Status is conveyed by **text + icon**, never colour alone; palette meets 4.5:1 contrast; strong visible focus ring.
- Tables have captions and `scope="col"` headers; the chart has a text alternative and the same data as a table.
- Works **without JavaScript** (progressive-enhancement forms and GET-based verification), responsive down to 320 px, honours `prefers-reduced-motion`, `lang="en-IN"`, Indian number/currency formatting (`₹18,00,000`, "18 LPA").
- The app still works when AI is unavailable (manual entry and rule-based checks).

## 8. Running locally

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env             # fill in DATABASE_URL, DIRECT_DATABASE_URL, GEMINI_API_KEY and generate the secrets
npx prisma migrate deploy        # create the schema
npm run db:seed                  # demo data (re-runnable; wipes existing data)
npm run dev                      # http://localhost:3000
```

Manual walkthrough: [docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md) (sample letters in `docs/sample-letters/`).

Tests: `npm test`, `npm run test:e2e` (first run `npx playwright install chromium`; E2E re-seeds the database).

**Deploying to Vercel:** import the repo, set the same environment variables (with `APP_URL` = your deployment URL), and deploy. `npm run build` runs `prisma generate` automatically; run `npx prisma migrate deploy` against the production database once.

### Demo accounts

All demo accounts use the password **`Demo@12345`**.

| Role | E-mail | Try this |
|---|---|---|
| Platform admin | `admin@offertrust.example.com` | Investigate the open fraud report, uphold and blacklist, decide an appeal, verify QuickHire Global, check the audit chain |
| Placement coordinator | `coordinator@college.example.com` | Placement dashboard and compensation bands |
| Company admin (Acme) | `admin@acme.example.com` | Organization & team, issue offers |
| HR (Acme) | `hr@acme.example.com` | Verification queue → open the high-risk letter → see the AI and rule findings → reject |
| HR (Nimbus) | `hr@nimbus.example.com` | Candidate offer check for `riya@student.example.com` (shared with consent: company, status, CTC only) |
| Candidate | `riya@student.example.com` | Offers, compensation comparison, consent and access log, upload a letter |
| Candidate | `kabir@student.example.com` | Subject of the fraud report; after blacklisting, file an appeal |
| Pending company | `founder@quickhire.example.com` | Shows the restricted state until an admin verifies the organization |

### Suggested 3-minute demo
1. **Public verification:** sign in as Riya, copy an offer ID, sign out and verify it on the home page (genuine, signature valid, no pay shown).
2. **AI fraud detection:** as Acme HR, open the top item in the *Verification queue*: risk 90+/100, payment-request language, Gmail domain, domain mismatch. Reject it.
3. **Upload + OCR:** as a candidate, upload a letter; watch the fields auto-fill; inflate the CTC and see `CLAIM_MISMATCH` flagged to the verifier.
4. **Consent:** as Nimbus HR, check Riya: CTC visible, fixed/variable "Not shared". As Riya, see the lookup in the access log and revoke it.
5. **Accountability:** as admin, investigate the report → uphold → blacklist Kabir; as Kabir, appeal; as admin, grant; then see the audit chain verified.
