# Manual test script – complete OfferTrust flow

Takes about 20 minutes. Each step lists **what to do** and **what you should see**. Steps build on each other, so follow them in order.

## 0. Setup

```bash
npm run db:seed      # reset to clean demo data (repeat any time to start over)
npm run dev          # http://localhost:3000
```

- Every demo account uses the password **`Demo@12345`**.
- Sample letters are in [`docs/sample-letters/`](sample-letters): numbered test documents, with the exact values to type in [`TEST_DATA.md`](sample-letters/TEST_DATA.md).
- Tip: use a normal window plus an incognito/private window to stay signed in as two people at once.

| Short name | E-mail |
|---|---|
| Admin | `admin@offertrust.example.com` |
| Coordinator | `coordinator@college.example.com` |
| Acme HR | `hr@acme.example.com` |
| Acme company admin | `admin@acme.example.com` |
| Nimbus HR | `hr@nimbus.example.com` |
| Riya / Kabir / Aditya / Neha | `riya@…`, `kabir@…`, `aditya@…`, `neha@student.example.com` |

---

## 1. Registration and organization verification

| # | Do | Expect |
|---|---|---|
| 1.1 | Sign out. **Create account → "I am a candidate"**. Register any new candidate. | Lands on **My offers** with empty stats. |
| 1.2 | Sign out. **Create account → "I am HR / a company"**, using an e-mail like `you@gmail.com`. | Error: *"Use your official company e-mail address"* (free mail can't represent a company). |
| 1.3 | Register again with `ceo@newco.example.com`, company **NewCo**, registration no. **U12345KA2026PTC000111**. | Lands on **Organization offers** with a warning *"Organization verification pending"*. **Issue an offer** / **Candidate offer check** are blocked. |
| 1.4 | Register `hr2@acme.example.com` as HR (leave company fields empty). | Joins **Acme Technologies** automatically as HR (same e-mail domain). |
| 1.5 | Sign in as **Admin → Organization verification**. Verify **NewCo** with a note. | NewCo shows **Verified**. Signing in as `ceo@newco…` now lets them issue offers and shows a notification. |

## 2. Company-issued (signed) offer

| # | Do | Expect |
|---|---|---|
| 2.1 | **Acme HR → Issue an offer**: candidate `neha@student.example.com`, role *Product Analyst*, CTC `14,00,000`, fixed `12,00,000`, variable `2,00,000`, respond-by date in the future. | Offer page: **Verified**, *Digital signature: Valid ✔*, offer ID `OT-2026-…`. |
| 2.2 | Try CTC `10,00,000`, fixed `10,00,000`, variable `5,00,000`. | Field error: *"Fixed + variable pay cannot exceed the CTC."* |
| 2.3 | Issue to `nobody@student.example.com`. | Error: *"Ask the candidate to register on OfferTrust first."* |
| 2.4 | On the offer from 2.1, click **Download signed letter (PDF)**. | PDF with company, pay breakdown, offer ID, signature and a **QR code**. |
| 2.5 | Sign in as **Neha**. | Notification badge, plus *"New verified offer from Acme Technologies"*. The offer appears in **My offers**. |

## 3. Public verification (no login)

| # | Do | Expect |
|---|---|---|
| 3.1 | Copy Neha's offer ID, sign out, and paste it on the home page → **Verify** (or scan the QR in the PDF). | Green **"Genuine, verified offer"**, signature valid, candidate name **masked** (`N*** J****`), **no salary shown**. |
| 3.2 | Verify `OT-2026-ZZZZZZZZ`. | Red **"No offer found with this ID"**. |
| 3.3 | Open `http://localhost:3000/api/verify/<offer-id>`. | JSON for integrations, without compensation. |

## 4. Candidate upload, AI OCR and fraud detection

| # | Do | Expect |
|---|---|---|
| 4.1 | **Aditya → Upload offer letter**, choose `1-genuine-nimbus-aditya.pdf`. | After a few seconds: *"Details extracted…"*. Company, role, CTC 10,00,000, fixed, variable and dates **auto-filled** by AI. |
| 4.2 | Change **Total CTC** to `25,00,000` and **Fixed** to `24,00,000`, then submit. | *"Offer submitted"*. Status **Pending verification**. |
| 4.3 | Upload the **same file** again (correct figures this time). | Error: *"You already uploaded this exact file as OT-…"* (duplicate detection). |
| 4.4 | **Kabir → Upload**, choose `3-fake-acme-kabir.pdf`, company *Acme Technologies*, role *Senior Software Engineer*, CTC `45,00,000`, fixed `20,00,000`, variable `25,00,000`, joining date `2027-07-01`. | Submitted as **Pending**. (Leave the joining date empty and you'll instead see the duplicate check fire: the seed already holds an identical offer for Kabir.) |
| 4.5 | Upload `6-disguised-text-file.pdf`. | *"Only PDF, PNG or JPEG files are accepted."* (checked by file content, not extension). |

## 5. HR verification of submitted letters

| # | Do | Expect |
|---|---|---|
| 5.1 | **Nimbus HR → Verification queue**, open Aditya's letter. | **Authenticity & fraud analysis** shows **CLAIM_MISMATCH**: *"Entered compensation differs from the letter (ctc, fixedPay)"*. **Open uploaded letter** shows the original PDF (decrypted on the fly). |
| 5.2 | Decide **Not genuine – reject**, with reason *"Claimed CTC is higher than our letter states."* | Red *Offer rejected* notice with the reason. Aditya receives a notification. |
| 5.3 | **Acme HR → Verification queue**. | Kabir's letters sorted **highest risk first**, risk **High (90+/100)**: payment-request language, free Gmail domain, domain mismatch, CTC mismatch, plus AI signals. |
| 5.4 | Sign in as **Aditya** and open his rejected offer. | Rejection reason shown; **Update offer status** says *"This offer is rejected and can no longer change."* |

## 6. Offer lifecycle (Offered → Accepted → Joined, etc.)

| # | Do | Expect |
|---|---|---|
| 6.1 | **Neha** opens her Acme offer → **Update offer status** → *Accepted*. | Status **Accepted**. Acme HR gets a notification. |
| 6.2 | Neha's choices now. | Only **Declined** is offered (a candidate can't mark themselves *Joined*). |
| 6.3 | **Acme HR** opens the same offer. | Can choose **Joined** or **Withdrawn**. Choose **Joined**. |
| 6.4 | Check the **Audit trail** card on the offer. | Entries: issued → status changed ×2, each with time, actor and hash. |

## 7. Consent-based sharing (HR sees other offers only with permission)

| # | Do | Expect |
|---|---|---|
| 7.1 | **Nimbus HR → Candidate offer check** → `riya@student.example.com`. | Riya's **Acme** offer: company/role, status and **CTC visible**; **Fixed and Variable show "Not shared"** (seeded consent). |
| 7.2 | Look up `neha@student.example.com`. | *"No shared offer information"* (no consent). Click **Ask the candidate to share**. |
| 7.3 | Sign in as **Neha** → **Notifications**. | *"Nimbus Analytics requests access to your offers"*. |
| 7.4 | **Neha → Sharing & consent**: Nimbus, tick *Company and role* + *Fixed pay*, 7 days, **Save**. | Listed as **Active**. |
| 7.5 | Nimbus HR looks up Neha again. | Sees company/role and **fixed pay only**; CTC/variable *Not shared*. |
| 7.6 | **Neha → Sharing & consent**. | **Access log** shows *"Viewed your shared offers"* and *"Requested access"* by Sara Thomas / Nimbus. |
| 7.7 | Click **Revoke access**, then Nimbus HR looks up Neha again. | **Revoked**, and the lookup returns *"No shared offer information"* again. |

## 8. Fraud report → investigation → blacklist → appeal

| # | Do | Expect |
|---|---|---|
| 8.1 | **Acme HR** opens one of Kabir's fake offers → **Report this offer**: category *Fake offer*, description and evidence (≥ 20 / 10 chars) → submit. | *"Report filed"*, and the report is listed as **Open** under **Fraud reports**. |
| 8.2 | **Admin → Fraud investigations** → open a report. | Reporter, subject (Kabir), evidence, linked offer with risk badge. Only **Start investigation** or **Dismiss** are possible: you **cannot blacklist before investigating**. |
| 8.3 | Start the investigation with notes. | Status **Under review**. Now **Upheld / Dismissed** + **Blacklist** checkbox. |
| 8.4 | **Upheld**, reason ≥ 20 chars, tick **Blacklist Kabir Mehta** → Record. | *Decision: Upheld*. The reported offer becomes **Rejected**. **Blacklist register** lists Kabir with the reason and a link to the investigation. |
| 8.5 | Sign in as **Kabir**. | Red **"Account restricted"** banner. **Upload offer letter** is disabled. Acme HR sees *"Candidate is blacklisted"* on his offers. |
| 8.6 | **Kabir → Blacklist & appeals**. | Sees category, decision reason, evidence considered. File an appeal (≥ 30 chars). The appeal shows **Pending**; filing a second one is not possible. |
| 8.7 | **Admin → Appeals** → **Grant** with a reason. | Blacklist **Lifted** (kept on record). Kabir's banner disappears and he gets a notification with the reason. |
| 8.8 | **Reporter (Acme HR) → Fraud reports**. | Report shows **Upheld** with the decision reason. |

## 9. Transparency dashboards (no confidential data)

| # | Do | Expect |
|---|---|---|
| 9.1 | Any user → **Transparency dashboard**. | Verified offers by company and role; chart and table of **P25 / median / P75** CTC per company and role; note that small groups (< 3 offers) are hidden. |
| 9.2 | **Riya → My offers**. | *"How do my offers compare?"*: e.g. *"18 LPA is within the typical range (…), based on 4 verified offers"*. |
| 9.3 | **Coordinator** (`coordinator@college…`). | Placement dashboard: candidates, placement rate, offers by status, verification breakdown, open investigations: **counts only, no individual salaries**. |
| 9.4 | **Admin → Admin overview / Audit trail**. | *"Audit trail intact – N entries verified"*, plus every action from this session with actor, time and hash. |

## 10. Security checks

| # | Do | Expect |
|---|---|---|
| 10.1 | Signed out, open `/candidate` or `/admin`. | Redirected to **Sign in**. |
| 10.2 | As **Riya**, open `/admin`. | Redirected to her own dashboard. |
| 10.3 | As **Riya**, copy an offer URL (`/offers/…`) of Neha's offer (get it while signed in as Neha) and open it. | **Page not found** (you can't see others' offers, even with the link). |
| 10.4 | Signed out, open `/api/offers/<id>/document`. | `Unauthorized` (documents are never public). |
| 10.5 | Enter a wrong password 6 times for the same account. | *"Too many attempts. Try again in … minute(s)."* |
| 10.6 | Browser dev tools → Application → Cookies. | `ot_session` is **HttpOnly** and **SameSite=Lax**. |

## 11. Accessibility spot checks

| # | Do | Expect |
|---|---|---|
| 11.1 | On any page, press **Tab** once. | A **"Skip to main content"** link appears. |
| 11.2 | Navigate a whole form with the keyboard only. | A clear focus ring on every control; errors appear next to fields and are announced. |
| 11.3 | Turn on VoiceOver (⌘ + F5) and submit an empty form. | Errors are read out; status badges are read as e.g. *"Verification: Verified"*. |
| 11.4 | Disable JavaScript and sign in / verify an offer. | Still works (forms submit normally). |
| 11.5 | Narrow the window to phone width. | Layout reflows; tables scroll horizontally. |

To start over at any point: `npm run db:seed`.
