# NetCare Demo Walkthrough

A scene-by-scene product walkthrough that shows the differentiators **inside the
product**, not as slides. Each scene says which role to sign in as, where to
click, and the one-line pitch for the capability being shown.

---

## Pre-demo checklist

1. Backend running: `http://localhost:8000` (health returns `ok`).
2. Frontend running: `http://demo.localhost:3000`.
3. Demo data loaded (`npm run db:demo`). Confirm `admin@demo.example.com` can sign in.
4. Open three browser profiles if possible, one for admin, one for a doctor, one
   for a patient — role-switching mid-demo is slow.

## Demo logins

| Role | Email | Password |
| --- | --- | --- |
| Platform superadmin | `netcruxx@gmail.com` | `password123` |
| Hospital admin | `admin@demo.example.com` | `demo123` |
| Cardiologist | `doctor2@demo.example.com` | `demo123` |
| OB/GYN | `doctor4@demo.example.com` | `demo123` |
| Pediatrician | `doctor5@demo.example.com` | `demo123` |
| Nurse | `nurse@demo.example.com` | `demo123` |
| Lab technician | `lab@demo.example.com` | `demo123` |
| Pharmacist | `pharmacy@demo.example.com` | `demo123` |
| Receptionist | `reception@demo.example.com` | `demo123` |
| Patient | `patient1@demo.example.com` | `demo123` |

Hospital subdomain: `http://demo.localhost:3000`
Platform root (superadmin only): `http://localhost:3000`

---

## Scene 0 — Platform owner: multi-tenancy, roles, vertical onboarding

**Login:** superadmin at `http://localhost:3000`

**Click path:** `/dashboard` → `Hospitals` → `/dashboard/roles` → `Hospital Setup`

**Show:**
- The platform sees every hospital as a tenant; each has its own subdomain,
  brand colours, modules, and legal identity.
- Open a hospital → the 8-step onboarding wizard: category template (maternity /
  multi-specialty / dental / eye / diagnostic), statutory licence catalog, document
  uploads, departments, subscription.

**Differentiators to call out:**
- **Vertical "category" templates** — onboarding seeds modules, theme, departments,
  fees, licences and the first admin in one transaction, from a category preset.
- **Permission-as-data roles** — on `/dashboard/roles`, change a role's grants live
  and it takes effect on the next request; no deploy, no code change.
- **Module masking** — a permission tied to a module the hospital hasn't bought is
  dropped server-side, so UI and API can never disagree about the plan.

---

## Scene 1 — Tenant login + per-tenant branding

**Login:** admin at `http://demo.localhost:3000/login`

**Show:** the login page is already painted in the demo hospital's colours and
name — before anyone signs in.

**Click path:** sign in → `/dashboard`

**Differentiators to call out:**
- **Per-tenant subdomain + live branding** — one codebase, each hospital rebrands it.
- **Sandboxed landing page HTML** — mention that the hospital can publish its own
  HTML landing page on its subdomain; it renders in a hardened iframe, never in the
  app's own origin. (If the demo hospital's landing page is empty, say this is
  configurable under Hospital Settings.)

---

## Scene 2 — Admin overview + ⌘K command palette

**Login:** admin

**Click path:** `/dashboard` → press `⌘K`

**Show:**
- The admin overview with appointment/revenue charts.
- The command palette searches patients and doctors, scoped to what the caller may
  actually see.

**Differentiators to call out:**
- **Permission-driven single-route screens** — `/dashboard/patients` is one route
  that renders per role; there is no per-role folder, and a custom role works
  immediately.
- **⌘K global search** — permissioned, so it can't surface records the caller
  shouldn't see.

---

## Scene 3 — DPDP consent (the compliance headline)

**Login:** patient (or show via a fresh registration)

**Click path (register):** `/register` on the hospital subdomain → complete the
account steps → **Consent step**.

**Show:**
- Consent is itemised per purpose (treatment, billing, communications), each with a
  versioned notice; required purposes are ticked and cannot be skipped.
- For a minor, the form requires a parent/guardian before it will accept.

**Differentiators to call out:**
- **DPDP 2023 consent engine** — stores *what notice version was agreed to*, not a
  boolean; withdrawal is append-only ("withdrawn" ≠ "never consented"); telemedicine
  consent is per-consultation.
- **Aadhaar validation + masking** — the patient form validates the 12-digit
  Verhoeff check digit and shows only `XXXX XXXX 9012` where appropriate.

---

## Scene 4 — Template-driven specialty forms + field-level enforcement

**Login:** cardiologist (`doctor2`)

**Click path:** `/dashboard/appointments` → open a completed Cardiology visit →
**Specialty Visit** section (or `/dashboard/consult/[id]`).

**Show:**
- The Cardiology encounter is a typed, sectioned form (symptoms, NYHA class, ECG,
  ejection fraction), not a generic free-text note.
- Switch to an OB/GYN visit to show a completely different form (obstetric history,
  fundal height, fetal heart rate).

**Differentiators to call out:**
- **Specialty encounter templates** — forms are versioned data; adding a specialty
  is a data change, not a new table or route.
- **Department-level clinical-field overrides** — which vitals/notes a visit records
  depends on the department and is enforced at the API; a menstrual-history field
  cannot land on a cardiology visit.

---

## Scene 5 — Smart booking rules

**Login:** receptionist (or patient self-booking)

**Click path:** `/dashboard/book` (or patient `/dashboard/book`)

**Show:**
- Slots in the lunch break are blocked.
- A patient booking themselves is restricted to the hospital's configured
  self-booking window; staff booking is not.
- Try booking the same patient into the same department twice on one day — it's
  refused.

**Differentiators to call out:**
- **Role-dependent booking window** — the policy differs by *who* is booking, and is
  enforced server-side.
- **Lunch-break slot blocking** — first-class operational config, not ad-hoc blocks.
- **One-booking-per-department-per-day** — a cross-doctor rule most systems don't
  model.

---

## Scene 6 — IPD: admission → ward round → discharge

**Login:** admin (admit) then doctor/nurse (notes)

**Click path:** `/dashboard/wards` → `/dashboard/admit` → `/dashboard/admissions` →
open the stay (`/dashboard/ipd/[id]`).

**Show:**
- Ward + bed board with occupancy.
- Inside a stay: doctor **Progress Notes** vs nurse **Nursing Notes**, vitals, and a
  running IPD bill.
- Transfer the bed, then discharge — the discharge summary is written and the stay
  closes in one atomic step.

**Differentiators to call out:**
- **Append-only bed-assignment ledger** — transfers keep history; the current bed is
  always the open row.
- **Atomic discharge** — summary + status + bed release happen together, so a stay
  can't end half-closed.
- **Hotel-folio room-night billing** — room charge is computed as nights × current
  bed rate, never stored.

---

## Scene 7 — Pharmacy + inventory safety

**Login:** pharmacist

**Click path:** `/dashboard/medication-orders` (Dispense Queue) → `/dashboard/inventory`

**Show:**
- A prescription becomes a medication order; dispensing moves stock by the real
  quantity.
- Inventory shows catalogue + stock movements (append-only ledger).

**Differentiators to call out:**
- **Append-only signed stock ledger** — stock changes are immutable movement rows,
  each tied back to the order.
- **Safety at the point of care** — dispensing refuses short or expired stock before
  flipping the order status.
- **Edge-triggered low-stock alert** — fires only on the transition into low stock,
  not on every move while low.

---

## Scene 8 — Lab: order → result → print

**Login:** lab technician

**Click path:** `/dashboard/lab-orders` → complete an order → `/dashboard/reports`

**Show:**
- Test order with itemised parameters; completing it auto-raises a pending bill for
  the front desk to collect.

**Differentiators to call out:**
- **Auto pending billing on clinical completion** — the lab/nurse never handles
  money; collection is a separate front-desk step.
- **GST snapshotted at billing time** — reprints show the rate actually charged,
  not the hospital's current setting.

---

## Scene 9 — Billing + exact-reprint invoices

**Login:** admin or receptionist

**Click path:** `/dashboard/billing` → open an invoice → `Print`

**Show:**
- The invoice renders on the hospital's uploaded A4 letterhead with CGST/SGST split.
- Reprints match what was charged, because the breakdown is snapshotted.

**Differentiators to call out:**
- **Visit-type pricing** — price is per visit type (New / Follow-up / Emergency),
  never per doctor; the server refuses zero/unpriced consultations.
- **Bill snapshots for exact reprints** — configurable bill fields + GST, frozen at
  billing time.
- **Razorpay replay guard** (mention) — a double-clicked payment can't mint a second
  appointment.

---

## Scene 10 — Maternity → ANC → newborn continuity

**Login:** OB/GYN (`doctor4`) then pediatrician (`doctor5`)

**Click path:** `/dashboard/pregnancies` → open a pregnancy → ANC visits →
`/dashboard/babies` → growth + immunizations.

**Show:**
- One pregnancy record chains to repeatable ANC visits, then to the baby record,
  growth measurements and immunizations.

**Differentiators to call out:**
- **Longitudinal maternity chain** — pregnancy/antenatal/newborn are linked records,
  not bolted onto generic visits.
- **Specialty-gated permissions** — a cardiologist's session simply does not contain
  `pregnancies.read`; the sidebar entry disappears because the permission is gated
  to OB/GYN.

---

## Scene 11 — Security close: revocable sessions (30 seconds)

**Login:** admin

**Click path:** bottom of the sidebar, under Logout → **Sign out everywhere**. It
asks for confirmation, then ends every session this account holds — this one
included — so you land back on the login page.

**Say:**
- Sessions are revocable: an access token is short-lived and tied to a server-side
  session row; refresh tokens rotate, and a replayed refresh revokes the whole
  session family.
- Every request lands in an append-only **audit trail** that records *who touched
  whose record, under what permission and scope* — including denied attempts.

**Differentiators to call out:**
- **Revocable sessions + replay detection**
- **"By-what-authority" audit trail**

---

## Differentiator cheat sheet

| Differentiator | Where to show it | Login |
| --- | --- | --- |
| Vertical category templates | Hospital Setup wizard | superadmin |
| Permission-as-data roles / module masking | `/dashboard/roles` | superadmin |
| Per-tenant subdomain + branding | Login page | any |
| Sandboxed landing page HTML | Hospital Settings (config mention) | admin |
| DPDP consent + Aadhaar validation | `/register` consent step | new patient |
| Specialty encounter templates | Cardiology / OB-GYN visit | doctor |
| Department field overrides | Same visit, note field set | doctor |
| Smart booking rules | `/dashboard/book` | receptionist/patient |
| IPD ledger + atomic discharge + room billing | Wards → IPD workspace | admin/doctor/nurse |
| Pharmacy stock ledger + low-stock | Dispense Queue + Inventory | pharmacist |
| Lab auto-billing + GST snapshot | Lab Orders → Reports | lab |
| Visit-type pricing + exact reprints | Billing → Print | admin/receptionist |
| Maternity → ANC → newborn | Pregnancies → Babies | doctor |
| ⌘K command palette | Any dashboard, press `⌘K` | any |
| Revocable sessions + audit | Sidebar → Sign out everywhere | admin |

---

## Roadmap teasers (for the "what's next" moment)

Use these only after the built demo, framed as direction:

- **Public patient marketplace** — unauthenticated hospital/doctor directory with
  phone-OTP guest booking and slot holds.
- **Telemedicine video transport** — slots, billing and consent are built; real video
  rooms are the planned half.
- **OPD queue & token management** — waiting-room tokens and wait-time estimates.
- **Vertical-specific modules** — dental odontogram, eye refraction/optical inventory,
  diagnostic home sample collection and test packages.
- **Identity verification** — Aadhaar UIDAI / NMC / nurse-council verification
  (today is validation; authoritative verification is planned).
- **ABDM/NABH readiness** — ABHA/HFR identifiers, ICD-10/LOINC coding, retention and
  patient-record export.
- **Notification scheduler** — the push engine is built; time-based triggers are the
  planned piece.
- **WhatsApp notifications + native mobile app**.
