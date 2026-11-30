# NetCare Demo — Spoken Script

Verbatim narration with stage directions. Each scene maps to a screen in
`docs/demo-walkthrough.md` and lands one differentiator per click.

---

## Quick reference

**Hospital:** `http://demo.localhost:3000`
**Platform (superadmin):** `http://localhost:3000`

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

---

## Scene 0 — Platform owner: multi-tenancy, roles, vertical onboarding

**[Login: superadmin → `http://localhost:3000` → `/dashboard`]**

> "Let me start one level above the hospital, at the platform. Everything you
> see here is a tenant — a hospital with its own subdomain, its own branding,
> its own legal identity, and its own purchased modules."

**[Click `Hospitals`]**

> "When we onboard a hospital, we don't start from a blank form. We pick a
> vertical — maternity, multi-specialty, dental, eye, or diagnostic. That
> template seeds the right modules, departments, statutory licences, and fee
> schedule in one all-or-nothing transaction. The hospital either onboards
> completely, or not at all."

**[Click `Roles`]**

> "Roles here are data, not code. I can change what any role is allowed to do,
> live, and it takes effect on the very next request. And every permission is
> tied to a purchased module — so if a hospital hasn't bought the lab module,
> no role can accidentally get lab access. The UI and the API can never
> disagree about what a hospital is allowed to do."

---

## Scene 1 — Tenant login + per-tenant branding

**[Open `http://demo.localhost:3000/login`]**

> "Now I'll walk through the hospital's own front door. Notice the login page is
> already branded with this hospital's name and colours — before anyone has
> signed in. That's because each hospital is its own tenant with its own theme."

**[Sign in as `admin@demo.example.com` / `demo123`]**

> "And here's the hospital dashboard. Same product, rebranded."

---

## Scene 2 — Admin overview + ⌘K command palette

**[Landed on `/dashboard`]**

> "Right now you're looking at the hospital admin dashboard. Before I click
> anything, notice the numbers aren't flat — General Medicine and Ob/Gyn are
> busy, Radiology and Emergency are quieter, and there's a cancelled visit and
> some money still sitting in pending. That's real operating data, not demo
> filler."

**[Press `⌘K`]**

> "I can jump to any patient or doctor instantly. But watch — the search only
> surfaces records my role is allowed to see. That's not just good UX; the exact
> same permission model is enforced again on the backend. Forcing a URL still
> shows nothing I shouldn't see."

> "And here's the part most hospital systems miss: this single route —
> `/dashboard/appointments` — renders differently for an admin, a doctor, a
> nurse, and a receptionist. Access is decided by permissions, not by hardcoded
> role names. I can invent a brand-new role, tick a few grants, and it works
> immediately — no deploy, no code change."

---

## Scene 3 — DPDP consent + Aadhaar validation

**[Open `/register` on the hospital subdomain, walk to the Consent step]**

> "This is the compliance story, and it's built into the data model, not bolted
> on. When a patient registers, consent is itemised per purpose — treatment,
> billing, communications — each with its own versioned notice. Required
> purposes can't be skipped. If the person is under eighteen, the system refuses
> to proceed until a parent or guardian is recorded."

**[Point at the Aadhaar field]**

> "And identity is validated, not just stored. The Aadhaar number is checked with
> the real Verhoeff checksum, and we only show the last four digits where the
> full number doesn't belong — which is what the Aadhaar Act asks for."

---

## Scene 4 — Template-driven specialty forms + field-level enforcement

**[Login: cardiologist `doctor2@demo.example.com` → open a completed Cardiology visit]**

> "Now I'm signing in as a cardiologist. Open a completed cardiology visit and
> look at the clinical form — it's not a generic free-text note. It's a
> structured, typed cardiology encounter: symptoms, NYHA class, ECG rhythm,
> ejection fraction, each field validated."

**[Switch to an OB/GYN visit]**

> "Now switch to an OB/GYN visit and the form is completely different — obstetric
> history, fundal height, fetal heart rate. These are versioned templates, so
> adding a new specialty is a data change, not a new table, route, or
> permission."

> "And the field set is enforced at the API. A menstrual-history field literally
> cannot be written onto a cardiology visit, even by calling the endpoint
> directly. Which fields a department records is a server-enforced rule."

---

## Scene 5 — Smart booking rules

**[Login: receptionist `reception@demo.example.com` → `/dashboard/book`]**

> "Booking has real-world rules most systems leave out. Watch the slots — the
> lunch break is blocked out. A patient booking themselves is restricted to the
> hospital's configured self-booking window, but staff aren't restricted the
> same way. And the system refuses two appointments for the same patient in the
> same department on the same day, whoever the doctor is."

---

## Scene 6 — IPD: admission → ward round → discharge

**[Login: admin → `/dashboard/wards` → `/dashboard/admit` → `/dashboard/admissions` → open a stay]**

> "Inpatient is where a lot of HMS products stop. Here we have a live ward and
> bed board. Admit a patient, and the bed flips to occupied automatically."

**[Inside the stay: `/dashboard/ipd/[id]`]**

> "Inside the stay, two separate narratives run in parallel. Doctors write
> progress notes; nurses write nursing notes. They're separate because they're
> different accountability."

**[Transfer the bed, then discharge]**

> "Watch the bed transfer — the movement is an append-only ledger, so the full
> history of where this patient has been is preserved. And discharge is atomic:
> writing the discharge summary closes the stay and releases the bed together.
> Room charges are computed as nights times bed rate — never stored, never
> allowed to drift."

---

## Scene 7 — Pharmacy + inventory safety

**[Login: pharmacist `pharmacy@demo.example.com` → `/dashboard/medication-orders` → `/dashboard/inventory`]**

> "Now the pharmacy. A prescription becomes a medication order. When the
> pharmacist dispenses it, stock moves by the real quantity on the order — not by
> a guess. And dispensing refuses short or expired stock before it flips the
> order status, so a failed dispense can be retried safely."

**[Open Inventory]**

> "Stock is an append-only ledger — every restock, dispense, and expiry is a
> movement row tied back to its order. And low-stock alerts fire only on the
> transition into low, not on every subsequent move while it's already low."

---

## Scene 8 — Lab: order → result → auto-billing

**[Login: lab `lab@demo.example.com` → `/dashboard/lab-orders` → `/dashboard/reports`]**

> "The lab completes an order, and the moment it's completed, a pending bill is
> raised automatically for the front desk to collect. The lab never handles
> money — collection is a separate, accountable step."

> "And the GST rate is snapshotted at billing time. If the hospital changes its
> lab GST rate later, a reprint still shows the rate that was actually charged."

---

## Scene 9 — Billing + exact-reprint invoices

**[Login: admin or receptionist → `/dashboard/billing` → open an invoice → Print]**

> "Here's the money story. Price is per visit type — new, follow-up, emergency —
> never per doctor. And the server refuses a zero or unconfigured price instead
> of silently giving away consultations."

**[Print an invoice]**

> "The invoice renders on the hospital's own A4 letterhead, with CGST/SGST split
> where the hospital wants it. And because the breakdown is snapshotted at
> billing time, a reprint always matches what was actually charged — even after
> settings change."

---

## Scene 10 — Maternity → ANC → newborn continuity

**[Login: OB/GYN `doctor4@demo.example.com` → `/dashboard/pregnancies` → open a pregnancy]**

> "This is a differentiator most generic hospital systems don't have at all: a
> longitudinal maternity chain. One pregnancy record links to repeatable
> antenatal visits — weight, blood pressure, fundal height, fetal heart rate."

**[Switch to pediatrician `doctor5@demo.example.com` → `/dashboard/babies`]**

> "That pregnancy then links to the newborn record, growth measurements, and
> immunizations. And notice who sees what: the pediatrician sees newborns, but a
> cardiologist's menu doesn't even show pregnancies — because permissions are
> gated by clinical specialty, not just role."

---

## Scene 11 — Security close: revocable sessions + audit

**[Login: admin → bottom of the sidebar, under Logout → "Sign out everywhere"]**

> "Finally, security. Sessions here are revocable. An access token is short-lived
> and tied to a server-side session, and refresh tokens rotate on every use. If
> a stolen refresh token is replayed, the system detects it and revokes the
> whole session family — the attacker is cut off, not quietly tolerated."

> "And every request lands in an append-only audit trail that records who touched
> whose record, under what permission and scope — including denied attempts. So
> when an auditor asks 'who opened this patient's chart, and by what authority?'
> we can answer it."

---

## Close — Roadmap teasers

> "Before I wrap up, here's where this is going. A public patient marketplace
> with OTP guest booking. Real video transport on top of the telemedicine slots
> we already have. An OPD queue with token numbers and wait times. Vertical
> modules for dental, eye, and diagnostics. Authoritative Aadhaar and NMC
> identity verification. ABDM and NABH readiness — ABHA and HFR identifiers,
> ICD-10 and LOINC coding, patient-record export. And a notification scheduler
> for licence-expiry and appointment reminders."

> "Everything I've shown today is built and live. The rest is the next chapter."
