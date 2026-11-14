# DPDP compliance: handover

Status on 14 November 2026: the gap audit and the readiness doc are done. No code has been changed yet. Start here when picking the work up again.

## Goal

Make Netcare (this repo, the CarbonHealth codebase) compliant with India's Digital Personal Data Protection Act 2023 and DPDP Rules 2025, plus the rules already in force.

## Decisions already made (do not re-ask)

- **No lawyer reviews this work.** The deliverables are the gap audit, the readiness doc, then the code fixes. The readiness doc recommends a one-time lawyer review of the DPA template before a hospital signs it.
- **No launch date.** Milestones are "before the first hospital goes live" and "by March 2027".
- **Roles:** each hospital is the Data Fiduciary for its patients' data. Netcare is their Data Processor, and a Data Fiduciary only for its own data (hospital staff accounts, hospital contacts, subscription billing, website visitors). Vendors are sub-processors: Railway (hosting, as the code suggests), Cloudflare R2, Resend, Firebase, Razorpay.

## Legal timeline (checked 14 Nov 2026; re-check before relying on it)

- DPDP Rules notified 13 Nov 2025. Main duties (notice, consent, security, breach, rights, children) start **13/14 May 2027**.
- MeitY proposed in Jan 2026 to shorten the window to 12 months. No gazette amendment was found as of 14 Nov 2026.
- In force now: IT Act s.43A and the SPDI Rules 2011 (health data is sensitive), and CERT-In Directions 2022 (report incidents in 6 hours, keep logs in India for 180 days).

## The readiness doc

**Netcare DPDP Readiness:** https://claude.ai/artifact/U6nYKsSMjhkXWnqfX6NimC (a Claude Doc; edit it with the Claude Docs tools, never a web fetch).

It covers roles and laws, what is already in place, the 18 gaps, 7 non-code documents, a 6-step plan and 6 open decisions. Keep it in step with this file when a gap is fixed.

## Audit baseline

- Full audit on `dev` at `1f9d20e`. Gaps 6 and 7 re-checked on `20441d0` (multispeciality release).
- **Before fixing any gap, re-check it against the current `dev`**: the code may have moved since.

## Already in place (keep as is)

| Area | Where |
|---|---|
| Itemised, versioned consent; 7 purposes; withdrawal; reworded-notice detection; under-18 guardian check; per-consultation telemedicine consent | `apps/api/app/consent.py`, migration `a1d4e7b02f95_add_consent.py`, `routers/consents.py`, `apps/web/components/profile/ConsentSettings.tsx`, `apps/web/app/register/steps/ConsentStep.tsx` |
| Access trail for every request, including reads and 403s, no bodies logged | `apps/api/app/audit.py` |
| Tenant isolation and permission checks | `tenancy.py`, `authz.py`, `CLAUDE.md` checklist |
| Lockout (5 per account, 20 per IP, 15 min), revocable sessions, 15-min access tokens | `routers/auth.py`, `sessions.py`, `config.py` |
| Production refuses default JWT secret and superadmin password | `main.py` `check_production_config()` |

## The 18 gaps

### Before the first hospital goes live

| # | Gap | Where | Status |
|---|---|---|---|
| 1 | Hosting probably outside India (Railway has no India region, as far as known); CERT-In wants logs in India | infra | Open; user to confirm region |
| 2 | `DELETE /hospitals/{id}` cascades away all patient data, with no export or waiting period | `routers/hospitals.py` `delete_hospital` | Open |
| 3 | `DELETE /patients/{id}` hard-deletes the patient and login and orphans clinical rows (the `patient_id` columns have no FK) | `routers/patients.py` `delete_patient` | Open |
| 4 | Superadmin can list and edit any hospital's patients | `routers/superadmin.py` (`/patients`, `PUT /patients/{id}`) | Open |
| 5 | Consent notice texts are global; they do not name the hospital or its grievance officer | `consent_purposes` table, ConsentStep | Open |
| 6 | Platform home page footer links Privacy Policy to `#` (custom hospital landing pages are the hospital's own) | `apps/web/app/page.tsx:235` | Open on `20441d0` |
| 7 | `RegisterRequest` and `UserCreate` skip `_validate_password` (min 8); only the browser form checks it | `apps/api/app/schemas.py` (~1190, ~1228, ~3346) | Open on `20441d0` |
| 8 | With `R2_PUBLIC_URL` set, hospital documents get permanent public links | `apps/api/app/storage.py` `save_upload` | Open |
| 9 | Resend (US) and Firebase (Google) process data abroad; keep health details out of email and push text, and disclose them | `email.py`, `notify.py` | Open |

### By March 2027

| # | Gap | Status |
|---|---|---|
| 10 | No patient rights requests (access/download, correction, erasure, nominee, request queue) | Open |
| 11 | No retention schedule; nothing is deleted on schedule (`audit.purge_older_than()` exists, unused) | Open |
| 12 | No breach notification to hospitals or patients | Open |
| 13 | No two-step sign-in (admins and superadmins first) | Open |
| 14 | `abdm.linking` consent purpose is offered, but ABDM is not built; hide it until it is | Open |
| 15 | Guardian identity is a typed name only; the Rules want verifiable consent | Open |
| 16 | A blank date of birth is treated as adult, so guardian consent is skipped (`consent._age_on`) | Open |
| 17 | No HSTS or CSP headers; no external penetration test | Open |
| 18 | Encryption at rest and backups not confirmed with the provider | Open |

## Plan (order agreed in the readiness doc)

1. Stop data loss: gaps 2, 3.
2. Where the data lives: gaps 1, 8, 18.
3. Platform access and sign-in: gaps 4, 7, 13.
4. Notice and contracts: gaps 5, 6, 9, 14, plus the DPA template, sub-processor list, Netcare privacy policy and patient notice template.
5. Patient rights: gaps 10, 15, 16.
6. Retention and incidents: gaps 11, 12, 17, plus the incident plan, staff access policy and retention schedule.

## Open decisions for Netcare (suggested answers in the readiness doc)

1. Production hosting region (suggested: an India region such as AWS Mumbai).
2. Named owner for data protection and incidents.
3. Default medical-record retention (suggested: at least 3 years after the last visit).
4. Deletion delay after a hospital leaves (suggested: 90 days after export).
5. When Netcare staff may access patient data (suggested: only on the hospital's written request, reason logged).
6. Lawyer review of the DPA template once (suggested: yes).

## Repo state at handover

- `dev` = `origin/dev` at `20441d0`, `main` = `origin/main` at `c5939d2` (fast-forwarded 14 Nov 2026).
- `stash@{0}`: "WIP: configurable vitals per department…" (25 files, unrelated to DPDP). It touches the same vitals files as the new commits and will likely conflict, including a second Alembic head next to `f4a5b6c7d8e9_vitals_pain_glucose_head`.
- `stash@{1}`: an older WIP stash on `dev`, not inspected.

## How to resume

1. Read this file and the readiness doc.
2. Work on `feature/dpdp-compliance` (local only, no upstream, branched from `dev` at `20441d0`; do not push unless asked). Ask the user which gap or step to start.
3. Re-check the chosen gap against the current code.
4. Follow the multi-tenancy checklist in `CLAUDE.md` for every change, and add tests (`npm test` runs the backend suite).
5. After each fix, update the gap's status in this file and in the readiness doc.
