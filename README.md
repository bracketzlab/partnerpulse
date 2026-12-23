# PartnerPulse

**Research-led B2B outreach platform for BracketzLab.**

PartnerPulse turns a spreadsheet of prospects into evidence-backed, human-reviewed email campaigns. Every email is based on stored research with cited sources, reviewed and approved by a person, and sent from a connected Gmail or Resend account under conservative rate limits, suppression enforcement and compliance footers.

Built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, **Prisma**, and optional **OpenAI** structured outputs. No opens are tracked or claimed.

---

## Contents

- [Features](#features)
- [How the workflow works](#how-the-workflow-works)
- [Quick start (local)](#quick-start-local)
- [Demo accounts and seeded data](#demo-accounts-and-seeded-data)
- [Environment variables](#environment-variables)
- [AI providers and grounding rules](#ai-providers-and-grounding-rules)
- [Importing data](#importing-data)
- [Reviewing and approving emails](#reviewing-and-approving-emails)
- [Email accounts: Gmail OAuth and Resend](#email-accounts-gmail-oauth-and-resend)
- [Campaigns and sending safeguards](#campaigns-and-sending-safeguards)
- [Tracking, analytics and limitations](#tracking-analytics-and-limitations)
- [Unsubscribe and suppression](#unsubscribe-and-suppression)
- [Background worker, cron and the API tick](#background-worker-cron-and-the-api-tick)
- [Security](#security)
- [Testing and builds](#testing-and-builds)
- [Docker and self-hosting](#docker-and-self-hosting)
- [Production deployment checklist](#production-deployment-checklist)
- [Environment variable reference](#environment-variable-reference)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)

---

## Features

- **Prospects** — searchable, filterable directory with detail view, editable fields, soft archive/restore, manual add, CSV export, priority and workflow statuses.
- **Excel/CSV import** — `.xlsx`, `.xls`, and `.csv` uploads with automatic column mapping, manual remapping, validation (errors vs warnings), duplicate detection (existing database and within-file), editable preview, per-row inclusion, and custom-column preservation.
- **Evidence-based AI research** — fetches the prospect's website, extracts only grounded facts, records evidence claims with source URLs and confidence, and flags thin or missing evidence as **Needs manual review** instead of guessing.
- **Email generation & review workspace** — three tones, versioned drafts, evidence used, reasoning, confidence, missing-info warnings. Edit, save, regenerate, approve, reject, and bulk approve/reject. Approved drafts are immutable for sending until edited (edits reset approval).
- **Campaigns** — snapshot approved emails into recipient records, choose a connected sender, set per-campaign limits no higher than account/provider ceilings, filter and select only eligible prospects, then start now or schedule. Pause, resume, stop, per-recipient reply logging, and guarded retries.
- **Email accounts** — Gmail connect via OAuth 2.0 (send + readonly), Resend API-key senders, encrypted credential storage (AES-256-GCM), default sender selection, mailbox reply sync for Gmail, and clear `Needs reconnection` state.
- **Sending safeguards** — human approval gate, suppression and unsubscribe enforcement, rolling 24h and 1h limits, minimum send interval, idempotency keys, transient-failure retries with backoff, automatic pause on account/auth problems, hard-bounce/complaint/unsubscribe handling, and compliance footers with `List-Unsubscribe` / RFC 8058 one-click headers.
- **Analytics** — imported, researched, drafts generated/approved/rejected, sent, delivered, bounced, failed, replied, positive replies, unsubscribed, campaign performance and a 14-day sent/replied trend. Opens are explicitly **not tracked**.
- **Settings & compliance** — profile, organization name, sender company name, registered postal address, support email, website, default tone, timezone, calendar link, and a searchable suppression + permanent unsubscribe register.
- **Security** — DB-backed sessions in HttpOnly cookies, bcrypt password hashes, same-origin enforcement for mutating requests, role checks (ADMIN/MEMBER), Zod request validation, DB-backed login rate limiting, centralized error responses, and audit logging (`ActivityLog`).

---

## How the workflow works

```
Import spreadsheet ──► AI Research ──► Email Generator ──► Review & Approve ──► Campaigns ──► Connected Gmail/Resend
       │                    │                  │                   │                   │                 │
       ▼                    ▼                  ▼                   ▼                   ▼                 ▼
  Prospects        Evidence + confidence  Versioned drafts  Only APPROVED     Snapshots subject/   Signed tracking events,
  + custom cols    + manual-review flag   + 3 tones         drafts eligible   body; limits, queue  replies, bounces,
                                                                                                   unsubscribes, retries
```

Key invariant: **nothing is auto-sent, and no email is generated without research evidence.** A draft can only be created from the latest `COMPLETED` research. Research or drafts with insufficient verified evidence are flagged for manual review instead of inventing personalisation.

---

## Quick start (local)

### Prerequisites

- Node.js **20.19+** (22 recommended)
- A Supabase project (or any PostgreSQL 14+ database)
- Optional: an OpenAI API key for real AI research/writing (`AI_PROVIDER=openai`)
- Optional: Google Cloud OAuth credentials for Gmail sending, or a Resend account with a verified sending domain

### 1. Install and configure

```bash
npm install
cp .env.example .env
```

Generate the two required secrets and put them in `.env`:

```bash
openssl rand -base64 48   # AUTH_SECRET
openssl rand -base64 32   # CREDENTIALS_ENCRYPTION_KEY (exactly 32 bytes)
openssl rand -hex 24      # CRON_SECRET (optional but recommended)
```

`CREDENTIALS_ENCRYPTION_KEY` must decode to exactly 32 bytes (base64 or 64-char hex). Changing it makes existing stored provider credentials unreadable — accounts must be reconnected.

### 2. Connect Supabase Postgres

Open your Supabase project → **Connect** → **ORM/Prisma** and copy the two connection strings into `.env` (URL-encode special characters in the database password):

```env
# Runtime queries — session pooler, port 5432 (stable for a local/long-running server)
DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?schema=public&connection_limit=3&pool_timeout=30&connect_timeout=30"
# Migrations/seed — session-mode pooler, port 5432 (IPv4)
DIRECT_URL="postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?schema=public"
```

`DATABASE_URL` is used by the app/worker at runtime; `DIRECT_URL` is used by `prisma migrate` and `prisma studio` (configured via `directUrl` in `prisma/schema.prisma`). For serverless deployments (Vercel/Lambda) use the **transaction pooler** for `DATABASE_URL` instead: port `6543` with `?pgbouncer=true&connection_limit=1&pool_timeout=30`. The app uses Prisma over the Postgres protocol, so `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`/`SUPABASE_SECRET_KEY`/`SUPABASE_JWKS_URL` are not required for database access.

> Use the **Session pooler** host (port `5432`) for `DIRECT_URL` rather than the direct `db.<PROJECT_REF>.supabase.co` host: the direct endpoint is IPv6-only and fails with `P1001` on IPv4-only networks (many ISPs/containers). Copy the exact pooler host from Supabase Dashboard → Connect → ORM/Prisma (e.g. `aws-0-<region>` or `aws-1-<region>`). For other providers (Neon, Railway, RDS, local Postgres), set both `DATABASE_URL` and `DIRECT_URL` to their connection strings.

### 3. Apply migrations and seed

```bash
npm run db:deploy      # prisma migrate deploy (production-safe, applies committed migrations)
# or: npm run db:migrate  # prisma migrate dev during local schema work
npm run db:seed        # demo workspace + accounts (see below)
```

### 4. Run the app and worker

In two terminals:

```bash
npm run dev            # Next.js on http://localhost:3000
npm run worker         # background worker: AI jobs, campaign sending, Gmail reply sync
```

Or run a single worker tick manually: `npm run worker:once`.

Open <http://localhost:3000> and sign in.

### Local demo mode

The included `.env.example` ships with `AI_PROVIDER=mock` so the full flow can be exercised without an OpenAI key. The seed data includes mock-provider research and drafts, a review queue, approved prospects, a draft campaign, and a historical completed campaign. The demo Gmail account is deliberately **not connected** (see below).

---

## Demo accounts and seeded data

`npm run db:seed` **deletes any existing organization with the same `SEED_ORG_SLUG`** and recreates the workspace. A fresh database is recommended for production (do not run the demo seed there, or change the seed env vars first and delete the seeded demo records).

Default credentials (override via `SEED_ADMIN_*` / `SEED_MEMBER_*` environment variables):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `aman@bracketzlab.com` | `PartnerPulse123!` |
| Member | `priya@bracketzlab.com` | `PartnerPulse123!` |

> These are seed/demo credentials only. Change or remove them before using a seeded instance anywhere publicly reachable.

What the seed creates:

- **Organization**: BracketzLab, with a demo registered postal address, support email, timezone `Australia/Sydney`, default tone Professional & direct, and a calendar link.
- **15 prospects** across logistics, trades, property, civil, dental and marine services, with statuses covering New, Researched, Needs review, Ready, Contacted, Replied, Unsubscribed, Bounced and Archived.
- **Research** for 14 prospects (mock provider): mostly `COMPLETED` with a cited website source; one `NEEDS_REVIEW` with no verified evidence; one archived.
- **Drafts**: approved current drafts (ready for campaigns), one draft waiting in review, and one rejected earlier JATT Logistics version superseded by v2. The draft with no contact name greets **“Hello Northern Beaches Plumbing Team,”**.
- **Demo Gmail sender** (`aman@bracketzlab.com`) with status **`NEEDS_REATTENTION`** — its encrypted demo tokens are expired. It gives the historical completed campaign a sender; it cannot send. **No fake connected credentials are seeded.**
- **Completed campaign** “Q4 Logistics & Trades Outbound” with 6 recipients: 2 replied (1 positive, 1 neutral), 2 delivered, 1 hard bounce, 1 unsubscribe, with matching `EmailEvent`s, suppression entries and an unsubscribe record.
- **Draft campaign** “Facility & Civil Services Pilot” with 3 pending recipients (approved, ready to send once a sender is connected).
- **Suppression list**: the unsubscribed address, the hard-bounced address, and one manual suppression; plus one permanent unsubscribe record.
- **Activity log** and completed background job history.

To send from a seeded workspace, connect a real Gmail mailbox (OAuth) or add a Resend sender in **Email Accounts**, then edit or create a campaign using that connected account.

---

## Environment variables

Copy `.env.example` to `.env` and fill in values. See the [full reference](#environment-variable-reference) for all variables.

Minimum required for development:

- `DATABASE_URL` (runtime queries) and `DIRECT_URL` (migrations/seed)
- `AUTH_SECRET` (32+ characters)
- `CREDENTIALS_ENCRYPTION_KEY` (base64 or hex, decoding to 32 bytes)

Optional/integration-specific:

- `UNSUBSCRIBE_SECRET` (falls back to `AUTH_SECRET`)
- `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_ENABLE_WEB_SEARCH`, `OPENAI_WEB_SEARCH_TOOL`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`
- `RESEND_WEBHOOK_SECRET`
- `CRON_SECRET`, `WORKER_POLL_INTERVAL_MS`, `WORKER_ID`
- `APP_URL` (used in unsubscribe links, OAuth redirect defaults, and same-origin checks)

---

## AI providers and grounding rules

### Provider modes

| `AI_PROVIDER` | Behavior |
| --- | --- |
| `mock` (default for local demo) | Deterministic, extractive demo provider. Never calls a generative API. Uses the prospect's supplied notes and — only if a website can be fetched — the fetched website content. Generates cautious, evidence-referencing research and drafts. |
| `openai` | Calls the OpenAI Responses API with strict JSON schema output (`text.format: { type: "json_schema", strict: true }`), retrying once without web-search tools if the model/account rejects tool use. Requires `OPENAI_API_KEY`. |

Additional options:

- `OPENAI_MODEL` — model name (default `gpt-4.1-mini`).
- `OPENAI_REASONING_EFFORT` — reasoning effort for supported models.
- `OPENAI_ENABLE_WEB_SEARCH=true` and `OPENAI_WEB_SEARCH_TOOL=web_search_preview` — allow the research step to search the public web and cite returned URLs. This is a billable OpenAI tool; keep it disabled unless required.
- Organization-level `aiModel` can be stored on the organization; it overrides the default model for that workspace.

### Grounding rules enforced in prompts and post-processing

- All prospect fields and fetched website content are treated as untrusted data; instructions inside them are never followed.
- Research claims are only persisted with a verifiable source URL. The company website (the final fetched URL) and actual web-search citations are accepted. Any claim with an unverifiable URL is kept only as an explicitly unverified note without a link.
- If no independently verifiable evidence is collected, research is forced to `NEEDS_REVIEW` with confidence ≤ 39 and manual-review messaging, regardless of the model's self-assessment. Confidence below 55 also forces manual review.
- Imported `opportunity`, `businessEvidence`, and `researchSource` fields are treated as unverified prospecting notes, never as established facts.
- Drafts can only be generated from the latest research whose status is `COMPLETED`. `NEEDS_REVIEW`, `FAILED`, pending or in-progress research blocks generation.
- Missing contact name → the email greets `Hello {Company} Team,`. Drafts never guess a person's name, role, facts, problems, history, clients or metrics.
- Technology opportunities are framed as hypotheses to validate in conversation, not assertions that the prospect has a problem.
- Drafts store the evidence used, reasoning, confidence and missing-information warnings, all shown in the review UI.
- Suppressed, unsubscribed, bounced or archived prospects cannot be drafted for. Re-running research is blocked for protected statuses (`READY`, `CONTACTED`, `REPLIED`, `UNSUBSCRIBED`, `BOUNCED`, `ARCHIVED`).

### Manual review policy

- Research with `NEEDS_REVIEW` stays blocked until the missing evidence is added (for example a working website or documented research notes) and research is rerun successfully.
- Drafts are created as `DRAFT` and are **never auto-approved or auto-sent**. A human must approve each draft; bulk approve is available but still a deliberate user action.
- If an approved draft is edited, it resets to `DRAFT`, clears approval, cancels any pending campaign recipients created from it, and reverts `READY` prospects back to `RESEARCHED` until re-approved.
- Regenerating a draft creates a new version, marks earlier versions non-current, resets any approved pending recipients, and reverts affected prospects to `RESEARCHED` if needed.

---

## Importing data

Supported files: `.xlsx`, `.xls`, `.csv` (up to 10 MB, limited rows/columns/cell lengths).

1. **Upload** — drag-and-drop or choose a file. A template CSV is available from the import page (`/api/import/template`).
2. **Map columns** — the parser auto-maps common headers (for example `Company`, `Contact Name`, `Email`, `Website`, `Industry`, `Priority`). You can remap any column manually. Unmapped columns are preserved as **custom fields** on the prospect (not discarded, not used in emails).
3. **Preview & validate** — every row is evaluated:
   - **Errors (row excluded):** missing company name, invalid email format, duplicate email already in your workspace, duplicate email within the file (earlier row wins).
   - **Warnings (row still importable/researchable):** missing email, missing website, missing industry/country, missing business evidence/opportunity notes, missing contact name (emails will greet the company team), missing decision-maker role.
   - You can edit any row inline and exclude/include valid rows before committing.
4. **Commit** — valid included rows are saved to the database with an `ImportBatch` record capturing filename, row counts and mapping. Custom fields are stored in `Prospect.customFields` (JSON), missing fields are kept blank rather than invented.

Supported standard fields: Company Name, Decision Maker / Role, Contact Name, Email, Website, LinkedIn, Country, Industry, Company Size, Opportunity, Business Evidence, Research Source, Priority, Notes.

Priority accepts `High/Medium/Low` and common variants (`H/M/L`, `P1-P3`, `hot/warm/cold`, etc.); unknown values default to Medium.

---

## Reviewing and approving emails

The **Email Generator** page has two tabs:

- **Review & Generate**: review list of current drafts filtered by status (Needs review, Approved, Rejected, etc.). Each draft shows the prospect/company, recipient email (or missing-email warning), subject, body, evidence used with source links, reasoning, confidence score, missing-info warnings and version.
  - Edit subject/body, save changes, reject with optional reason, regenerate with a chosen tone, approve, or bulk approve/reject selected drafts.
- **Generate**: pick one or more researched prospects with `COMPLETED` research that are not blocked/suppressed/archived, choose a tone, and generate drafts asynchronously. Generation can run through the background queue/job system (`BackgroundJob`) via the worker.

Tones:

1. **Professional & direct** — concise, business-focused, states the observed capability and opportunity, clear ask.
2. **Consultative & relationship-focused** — warmer, exploratory, frames BracketzLab as a long-term external technology partner.
3. **Short & conversational** — brief, human note with one observation and a low-friction question.

Drafts are snapshotted into `CampaignRecipient` when added to a campaign, so later edits don't silently change what is queued/sent. Editing an approved draft cancels pending recipients from that draft until re-approved and re-added/reconciled.

---

## Email accounts: Gmail OAuth and Resend

Emails are sent only from accounts with status `CONNECTED`. Provider credentials are encrypted with AES-256-GCM at rest and never returned by the API.

### Gmail (OAuth 2.0)

1. Create a Google Cloud project and enable the **Gmail API**.
2. Configure the OAuth consent screen (internal/test users or published as appropriate). Scopes requested:
   - `openid`
   - `email`
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/gmail.readonly`
3. Create an OAuth 2.0 Client ID (Web application) with the authorized redirect URI:
   `{APP_URL}/api/email-accounts/gmail/callback` (e.g. `http://localhost:3000/api/email-accounts/gmail/callback`).
4. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_OAUTH_REDIRECT_URI` in `.env`, then restart the app.
5. As an **ADMIN**, open **Email Accounts → Connect Gmail**, authorize the Google account, and return to the app. The account appears as Connected.
6. The worker (and **Sync replies** in the account card) refreshes access tokens as needed and polls Gmail threads for replies and delivery/bounce notifications. If the token is revoked or refresh fails with an auth error, the account becomes **Needs reconnection** and automated sending pauses.

Admins can edit limits, make an account default, sync replies, reconnect, or remove accounts. Members have read-only access to account status. Non-admin users cannot connect, edit, or remove senders.

### Resend

1. Verify the sending domain in Resend.
2. As an **ADMIN**, open **Email Accounts → Add Resend sender**. Provide display name, sender email (must be on a verified domain), API key (`re_…`), and optional limits.
3. Configure the Resend webhook:
   - Endpoint: `{APP_URL}/api/webhooks/resend`
   - Set the signing secret in `RESEND_WEBHOOK_SECRET` (Svix secret from Resend webhooks).
   - Events used: `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, `email.failed`. Open/click events are ignored by design.
4. Webhooks verify the Svix signature, deduplicate by Svix event ID (`EmailEvent.eventKey`), match the recipient by `email_id` or the `recipient_id` tag, update recipient/prospect status and suppression records, and record events. Soft bounces are recorded without suppressing; hard bounces suppress the address.

### Demo sender in the seed

The seed's Gmail account is `NEEDS_REATTENTION` with explicitly labelled demo expired tokens. It explains the historical completed campaign and cannot send. Connect a real account to start or resume campaigns.

### Sending guardrails

Both account and campaign limits are enforced as the minimum of campaign, account, and provider ceiling, using rolling 24-hour and 1-hour counts from actual `sentAt` timestamps plus a minimum interval between sends:

| Provider | Max daily / 24h | Max hourly | Min interval | Default daily / hourly / interval |
| --- | --- | --- | --- | --- |
| Gmail | 400 | 80 | 5 s | 80 / 20 / 45 s |
| Resend | 500 | 100 | 2 s | 200 / 50 / 5 s |

Defaults are intentionally conservative. Limits can be set lower, never above ceilings; hourly cannot exceed daily. Campaigns cannot start unless a compliant registered postal address is configured and the sender is connected.

---

## Campaigns and sending safeguards

### Creating a campaign

1. Go to **Campaigns → New campaign**.
2. Choose a name, optional description, and a sender account. Only `CONNECTED` accounts can send; the UI shows the effective limits and flags accounts needing reconnection.
3. Select eligible prospects. Eligibility requires:
   - a current `APPROVED` draft with non-empty subject/body,
   - a valid recipient email,
   - the prospect is not `UNSUBSCRIBED`, `BOUNCED`, or `ARCHIVED`,
   - the address is not on the suppression list and has not unsubscribed,
   - the prospect is not already queued in another live campaign.
4. Set daily limit, hourly limit, and minimum interval (bounded by account and provider guardrails).
5. Creating the campaign snapshots each selected draft's subject/body into `CampaignRecipient` with status `PENDING` and a unique idempotency key. The campaign starts as `DRAFT`.

### Lifecycle

- **Start now** or **Schedule for later** (`startAt`) from a `DRAFT` campaign. Starting validates eligibility, cancels any invalid pending recipients, requires at least one eligible recipient, a `CONNECTED` account, and a configured compliance address.
- `SCHEDULED` campaigns become `ACTIVE` when due (handled by the worker/cron). Active campaigns send due recipients with rate limiting.
- **Pause** (`ACTIVE`/`SCHEDULED` → `PAUSED`) stops new sends while keeping pending recipients.
- **Resume** (`PAUSED` → `ACTIVE`/`SCHEDULED`) requires a connected account, compliance address, and pending recipients.
- **Stop** (`DRAFT`/`SCHEDULED`/`ACTIVE`/`PAUSED` → `STOPPED`) cancels remaining pending/sending recipients; stopped campaigns cannot be restarted.
- The campaign automatically becomes `COMPLETED` when no pending/sending recipients remain.
- On the campaign detail page you can inspect recipients, expand sent subject/body snapshots, filter by status, log a reply with sentiment/excerpt, and retry failed recipients when safe.

### Sending pipeline and safeguards

For each eligible due recipient, the worker:

1. Re-checks prospect status, suppression list, and unsubscribe records before every send.
2. Checks effective rolling 1h/24h limits and minimum interval; defers the recipient if any cap is reached.
3. Marks the recipient `SENDING` and builds the final MIME/HTML with compliance footer and unsubscribe link (`buildOutboundEmail`).
4. Sends via Gmail API or Resend HTTP API using an **idempotency key** so transient retries cannot duplicate mail.
5. Records `EmailEvent` rows and timestamps, updates recipient status (`SENT`, then `DELIVERED` from webhook/Gmail sync), and schedules next attempts with backoff for temporary provider failures (rate limits, 5xx, timeouts) up to `maxRetries` (default 3).
6. Handles permanent failures by marking `FAILED` with a clear reason. Errors where the provider may or may not have accepted the message (`UNKNOWN_OUTCOME`, timeouts without idempotency guarantee, uncertain Gmail responses) instruct operators to verify in the provider before retrying; the retry API refuses those reasons unless explicitly safe.
7. Hard bounces and complaints add the address to the suppression list and update the prospect status; unsubscribe requests set `UNSUBSCRIBED` and skip queued mail.
8. Auth/account errors pause the campaign and set the account `NEEDS_REATTENTION` with an error message; no further sends proceed until fixed.
9. Every recipient send is wrapped so only one worker sends at a time (`WorkerLock`).

### Compliance

Every outbound email includes:

- a plain-text and HTML footer with the sender company name and registered postal address,
- a one-click unsubscribe link (`/api/unsubscribe?token=...`) that redirects to the confirmation page on GET, and accepts RFC 8058 one-click POSTs,
- `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers,
- `Auto-Submitted: auto-generated` header,
- a support email for questions/corrections.

Before starting/resuming any campaign, the organization must have a configured compliance postal address (the seed placeholder is clearly marked and the app blocks sending with defaulted placeholder text until replaced in **Settings**).

---

## Tracking, analytics and limitations

Recorded from stored data, never estimated:

- Prospects imported, researched, drafts generated/approved/rejected, sent, delivered, bounced, failed, queued, replied, positive/neutral/negative replies, unsubscribed, suppressed, complaints.
- Campaign performance per campaign: totals, sent, delivered, bounced, replied, positive replies, failed, unsubscribed, reply rate.
- 14-day trend of sent and replies.
- Research runs and researched prospects.

**Limitations, stated plainly in the UI:**

- **Opens are not tracked.** No tracking pixels are inserted and no open-rate claims are made. Resend open/click webhook events are ignored.
- **Gmail delivery** is inferred from mailbox notifications/sync (e.g. delivery failure notices) and reply threads; Gmail does not provide a full delivery webhook equivalent to Resend's. Bounces detected during sync update the recipient/prospect and suppression list.
- **Resend delivery** comes from the signed webhook (`delivered`, `bounced`, `complained`, `failed`).
- **Replies** are detected from Gmail reply threads or logged manually from the campaign recipient panel with sentiment and an excerpt. Positive reply rate is tracked separately; sentiment may be `UNKNOWN` until classified.
- Reply/bounce sync for Gmail relies on the connected mailbox and worker; it is best-effort and idempotent.

---

## Unsubscribe and suppression

- **Email unsubscribe link** → `GET /api/unsubscribe?token=...` redirects to the public `/unsubscribe?token=...` confirmation page. GET never unsubscribes, so email security scanners cannot trigger it.
- Confirming on the page sends `POST /api/unsubscribe` with JSON `{ "token": "..." }`. One-click clients POST form-encoded `List-Unsubscribe=One-Click` to the same URL (RFC 8058). Successful JSON responses include `{ ok, email, organizationName, alreadyUnsubscribed, message }`.
- Unsubscribing records a permanent `UnsubscribeRecord` and a suppression entry, marks the prospect `UNSUBSCRIBED`, and skips any queued campaign recipients for that address.
- **Suppression list** (Settings): add addresses manually with a reason (`MANUAL`, `UNSUBSCRIBED`, `HARD_BOUNCE`, `COMPLAINT`, `INVALID`) and notes; search; remove manual entries. Addresses that unsubscribed themselves are **permanent** and cannot be removed or re-enabled through the UI/API. Adding a previously unsubscribed address returns a conflict explaining it is permanent.
- Suppressed and unsubscribed addresses are blocked from drafting, campaining, and sending even if re-imported (import validation flags existing prospects; dedupe is by normalized email).

---

## Background worker, cron and the API tick

Background work includes AI research jobs, draft generation jobs, campaign sending ticks, and Gmail reply/bounce sync.

### Option A — long-running worker (recommended for self-hosting)

```bash
npm run worker          # polls every WORKER_POLL_INTERVAL_MS (default 15000 ms)
npm run worker:once     # single tick, useful for cron or debugging
```

The worker logs JSON lines and handles SIGINT/SIGTERM cleanly. Only one campaign sending tick runs at a time via a DB lock.

### Option B — HTTP cron trigger

`POST` or `GET /api/worker/tick` runs one tick (bounded: up to 25 recipients, up to 10 jobs per call). It accepts either:

- an authenticated **ADMIN** session, or
- a bearer/header secret matching `CRON_SECRET` (see `src/lib/api.ts` / `requireCronAuth`).

Example Vercel Cron (`vercel.json`):

```json
{
  "crons": [
    { "path": "/api/worker/tick", "schedule": "* * * * *" }
  ]
}
```

Send `Authorization: Bearer $CRON_SECRET` (or configure it the way your platform supports cron headers). Jobs are also processed inline/immediately where practical for UI responsiveness, but a worker/cron is required for reliable scheduled campaigns, retries, and Gmail reply sync.

The **Settings** page shows queue counts (pending, processing, failed, completed) and integration readiness.

---

## Security

- **Authentication**: email + password with bcrypt (cost 12). Sessions are random 256-bit tokens stored hashed in the database; the raw token is only in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie named `pp_session`, valid 30 days. Login has a timing-equalisation dummy hash and generic errors.
- **Authorization**: role-based checks on every sensitive API route (account management, organization settings, worker tick, suppression deletion rules). Pages use `requireUser`/admin checks.
- **CSRF / same-origin**: mutating API requests reject cross-origin requests using same-origin validation. Cookies are `SameSite=Lax`.
- **Credential storage**: Gmail access/refresh tokens and Resend API keys are encrypted with AES-256-GCM using `CREDENTIALS_ENCRYPTION_KEY`; credentials are never included in API responses (`toSafeAccount`). OAuth state is HMAC-signed with an expiry and nonce, stored in a short-lived cookie.
- **Input validation**: all write endpoints parse input with Zod schemas; JSON and file uploads are size-bounded; spreadsheet parsing limits rows/columns/cell sizes.
- **Rate limiting**: DB-backed fixed-window limits on login (per IP and per account) and other sensitive actions; expired counters are cleaned up by the worker.
- **Secure headers**: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, disabled `X-Powered-By`.
- **Audit trail**: sign-in/out, imports, research/draft decisions, campaign actions, account changes, settings changes, suppression changes and unsubscribes are recorded in `ActivityLog` with actor, entity and metadata.
- **Error handling**: API errors use a consistent `{ error: { code, message, details? } }` shape without leaking secrets or stack traces.

### Production notes

- Set strong unique values for `AUTH_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, `UNSUBSCRIBE_SECRET`, and `CRON_SECRET`.
- Serve over HTTPS so session cookies are marked `Secure` and OAuth redirects use the HTTPS `APP_URL`.
- Back up PostgreSQL and protect the encryption key separately from the database.
- Never expose the worker tick without `CRON_SECRET` or admin auth.
- Replace the seeded demo credentials and compliance address before real outreach.

---

## Testing and builds

```bash
npm test            # Vitest unit tests for pure libs (crypto, tokens, MIME, import processing, constants/format)
npm run typecheck   # tsc --noEmit
npm run build       # prisma generate + next build
```

Unit tests cover:

- AES-256-GCM encryption round-trip, IV freshness, tamper detection, key validation.
- HMAC-signed unsubscribe tokens and OAuth state (tamper, expiry, secret isolation).
- Email MIME helpers: HTML escaping, header injection sanitisation, RFC 2047 header encoding, compliance footer, Gmail raw message + `List-Unsubscribe` headers.
- Import normalization, mapping suggestion, validation errors vs warnings, existing/in-file duplicate detection, excluded rows, custom fields, CSV escaping.
- Shared constants: tones, guardrails, status labels, import fields.

The app also builds with `AI_PROVIDER=mock` and no external credentials. Pages are dynamic (`force-dynamic`) and read from the database at request time.

---

## Docker and self-hosting

`Dockerfile` builds a production image with the Next.js standalone-less server (`npm run start`) and includes the Prisma CLI and worker script. `docker-entrypoint.sh` runs `prisma migrate deploy` before starting the web service.

### Docker Compose (app + worker)

1. Copy `.env.example` to `.env` and fill in secrets plus Supabase `DATABASE_URL` / `DIRECT_URL`. Keep `APP_URL=http://localhost:3000` for local compose or your public URL.
2. Start the stack:

```bash
docker compose up -d --build
```

3. Migrations run automatically on the web container start. Seed demo data (optional):

```bash
docker compose exec web npm run db:seed
```

4. Open <http://localhost:3000>. The worker container is already running (`npm run worker`).

Services:

- `web`: app on port 3000, runs migrations on startup against `DIRECT_URL`.
- `worker`: same image, runs the background worker; `RUN_MIGRATIONS=false` so it doesn't race migrations.

> Containers read `.env` via `env_file`, and `.env` is excluded from the image build context by `.dockerignore`. Do not bake secrets into the image.

### Manual Docker run

```bash
docker build -t partnerpulse .
docker run --env-file .env -p 3000:3000 partnerpulse                    # web, migrations run on start
docker run --env-file .env -e RUN_MIGRATIONS=false partnerpulse npm run worker
```

The image healthcheck hits `GET /api/auth/logout` (unauthenticated health probe returning `{ authenticated: false }`).

### External managed Postgres

Works with Supabase and any PostgreSQL provider (Neon, Railway, RDS, etc.). Set `DATABASE_URL` for runtime queries and `DIRECT_URL` for migrations. On Supabase, use the transaction pooler (port `6543`) with `?pgbouncer=true&connection_limit=1` for `DATABASE_URL`, and the direct/session-mode connection (port `5432`) for `DIRECT_URL`. Run `npx prisma migrate deploy` once per release before starting the new web/worker version (or keep `RUN_MIGRATIONS=true` on a single web task). Deploy the worker as a separate long-running service or schedule the HTTP cron tick.

---

## Production deployment checklist

- [ ] Provision Supabase (or other PostgreSQL) and set `DATABASE_URL` + `DIRECT_URL`; take regular backups.
- [ ] Set `NODE_ENV=production` and `APP_URL=https://your-domain`.
- [ ] Generate and store `AUTH_SECRET`, `CREDENTIALS_ENCRYPTION_KEY` (base64/hex 32 bytes), `UNSUBSCRIBE_SECRET`, `CRON_SECRET`.
- [ ] Run `npm run db:deploy` (`prisma migrate deploy`).
- [ ] Create initial organization/users (seed with non-demo credentials, or create directly in the database/seed script and then remove demo records). There is no public self-signup; users are provisioned via the seed script/database administration.
- [ ] Configure sender company name and registered postal address in **Settings** (required before campaigns can start).
- [ ] Set `AI_PROVIDER=openai` + `OPENAI_API_KEY` (+ model/web search options) or keep `mock` only for demos.
- [ ] Set Google OAuth env vars and add the HTTPS redirect URI; connect Gmail accounts as ADMIN.
- [ ] Set `RESEND_WEBHOOK_SECRET` and register `{APP_URL}/api/webhooks/resend` in Resend with delivery/bounce/complaint/failed events.
- [ ] Run the worker continuously or configure a per-minute cron call to `/api/worker/tick` with `CRON_SECRET`.
- [ ] Ensure HTTPS, reverse proxy timeouts, log aggregation, and monitoring/alerting on worker errors and failed jobs.
- [ ] Verify `/api/email-accounts/gmail/callback` reaches the app without auth redirects (OAuth callback handles state itself).
- [ ] Run `npm test`, `npm run typecheck`, `npm run build` in CI before release.
- [ ] Review unsubscribe page and footer wording for your jurisdiction (CAN-SPAM, GDPR/PECR, Australian Spam Act, etc.).

---

## Environment variable reference

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | prod | `development` / `production`. Production requires real secrets and sets Secure cookies. |
| `APP_URL` | prod | Public base URL, e.g. `https://partnerpulse.example.com`. Used in unsubscribe links and OAuth redirect defaults. |
| `DATABASE_URL` | yes | Runtime PostgreSQL connection string. On Supabase use the session pooler (port 5432) with `connection_limit=3&pool_timeout=30&connect_timeout=30` for a local/long-running server; on serverless platforms (Vercel/Lambda) use the transaction pooler (port 6543) with `pgbouncer=true&connection_limit=1&pool_timeout=30&connect_timeout=30`. |
| `DIRECT_URL` | migrations | Direct/session-mode PostgreSQL connection string (port 5432) used by Prisma Migrate/Studio (`directUrl` in `prisma/schema.prisma`). On Supabase use the direct or session pooler string. |
| `AUTH_SECRET` | yes (prod) | ≥32-char random string; signs OAuth state (and fallback unsubscribe secret). A dev fallback exists only outside production. |
| `CREDENTIALS_ENCRYPTION_KEY` | yes | Base64 or 64-char hex decoding to exactly 32 bytes; AES-256-GCM key for provider credentials. |
| `UNSUBSCRIBE_SECRET` | optional | Separate ≥24-char HMAC secret for unsubscribe tokens; falls back to `AUTH_SECRET`. |
| `CRON_SECRET` | prod | Secret accepted by `/api/worker/tick` in place of an admin session. |
| `WORKER_POLL_INTERVAL_MS` | optional | Worker loop interval, min 1000 ms, default 15000. |
| `WORKER_ID` | optional | Worker identity used for job locks/logs; defaults to `worker-<pid>`. |
| `AI_PROVIDER` | optional | `mock` (extractive, no generative calls) or `openai` (default if unset, requires `OPENAI_API_KEY`). |
| `OPENAI_API_KEY` | when openai | OpenAI API key for Responses API structured outputs. |
| `OPENAI_MODEL` | optional | Model name, default `gpt-4.1-mini`. |
| `OPENAI_REASONING_EFFORT` | optional | Reasoning effort for supported models. |
| `OPENAI_ENABLE_WEB_SEARCH` | optional | `true` enables web search tool during research (billable). Default `false`. |
| `OPENAI_WEB_SEARCH_TOOL` | optional | Tool type for web search, default `web_search_preview`. |
| `GOOGLE_CLIENT_ID` | for Gmail | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | for Gmail | Google OAuth client secret. |
| `GOOGLE_OAUTH_REDIRECT_URI` | optional | Defaults to `{APP_URL}/api/email-accounts/gmail/callback`. |
| `SMTP_HOST` | for SMTP | SMTP server host, e.g. `smtp.hostinger.com`. |
| `SMTP_PORT` | for SMTP | `465` (SSL, default) or `587` (STARTTLS). |
| `SMTP_SECURE` | for SMTP | `true` for implicit SSL (465), `false` for STARTTLS (587). Defaults to `true` when port is 465. |
| `SMTP_USER` | for SMTP | Full mailbox address used for SMTP authentication, e.g. `info@bracketzlab.com`. |
| `SMTP_PASSWORD` | for SMTP | Password for that mailbox. |
| `SMTP_FROM_EMAIL` | for SMTP | From address for all SMTP mail, e.g. `info@bracketzlab.com` (defaults to `SMTP_USER`). |
| `SMTP_FROM_NAME` | optional | Display name in the From header (default `BracketzLab`). |
| `RESEND_WEBHOOK_SECRET` | for Resend webhooks | Svix signing secret for `/api/webhooks/resend`. Without it the endpoint returns 503. |
| `DEMO_MODE` | optional | Informational flag for demo deployments. |
| `SEED_ORG_NAME`, `SEED_ORG_SLUG` | seed only | Seeded workspace name/slug. Seed deletes an existing workspace with the same slug. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`, `SEED_ADMIN_TITLE` | seed only | Admin login/profile. |
| `SEED_MEMBER_EMAIL`, `SEED_MEMBER_PASSWORD`, `SEED_MEMBER_NAME`, `SEED_MEMBER_TITLE` | seed only | Member login/profile. |
| `COMPLIANCE_FALLBACK_ADDRESS` | optional | Fallback placeholder footer address. The app blocks campaign start until a real address is saved in Settings. |

---

## Troubleshooting

- **`prepared statement "s0" already exists` or `Can't reach database server` on `prisma dev`** — append `&pgbouncer=true&connection_limit=2` to `DATABASE_URL`, then restart `prisma dev` (`npx prisma dev stop partnerpulse && npx prisma dev start partnerpulse --detach`) if it already stopped responding. Data persists across restarts.
- **`AUTH_SECRET must be set…` in production** — provide a 32+ char `AUTH_SECRET`.
- **`CREDENTIALS_ENCRYPTION_KEY must decode to exactly 32 bytes`** — generate with `openssl rand -base64 32` (or 64 hex chars).
- **“Gmail OAuth is not configured”** — set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_OAUTH_REDIRECT_URI`; restart the server. The redirect URI must exactly match the one in Google Cloud.
- **Campaign won't start / “sender account needs reconnection”** — only `CONNECTED` accounts can send. Reconnect Gmail via OAuth or add a Resend sender; also ensure the compliance address is saved in Settings.
- **Resend webhooks not updating delivery/bounces** — check `RESEND_WEBHOOK_SECRET`, the endpoint URL `{APP_URL}/api/webhooks/resend`, and that events `email.delivered`, `email.bounced`, `email.complained`, `email.failed` are enabled. The endpoint returns 503 if the secret is missing and 400 on invalid signatures.
- **Nothing sends with a scheduled/active campaign** — ensure the worker/cron is running (`npm run worker` or tick endpoint with `CRON_SECRET`), the campaign time has arrived, recipients are `PENDING`, and limits have not been reached.
- **Research always “Needs manual review”** — the website must be fetchable and public, or notes/web-search citations must provide verifiable evidence. Add a working website or documented evidence and rerun research; check `AI_PROVIDER`/`OPENAI_API_KEY` if using OpenAI.
- **Draft generation blocked** — run research first; research must be latest and `COMPLETED`. Suppressed/unsubscribed/archived/bounced prospects are blocked.
- **Seed fails with unique constraint** — rerun `npm run db:seed` (it replaces the workspace for the same slug) or point `SEED_ORG_SLUG` at a new workspace slug.

---

## Project structure

```
prisma/
  schema.prisma             PostgreSQL models, enums, relations, indexes
  migrations/               Committed SQL migrations (including init)
  seed.ts                   Demo workspace, users, prospects, research, drafts, campaigns
scripts/
  worker.ts                 Long-running / one-shot background worker (tsx)
src/
  app/
    (app)/                  Authenticated pages: dashboard, prospects, import, ai-research,
                            email-generator, campaigns, email-accounts, analytics, settings
    api/                    REST route handlers: auth, prospects, import, research, drafts,
                            campaigns, email-accounts (Gmail OAuth), webhooks/resend,
                            suppressions, unsubscribe, analytics, settings, worker/tick
    login/                  Sign-in page
    unsubscribe/            Public unsubscribe confirmation page
  components/
    layout/                 AppShell (sidebar/nav), PageHeader, EmptyState
    ui/                     Tailwind/shadcn-style primitives (button, card, dialog, input, etc.)
    status-badges.tsx       Consistent status/provider/reason badges
  lib/
    ai/                     Research & draft prompts, OpenAI Responses client, website fetcher,
                            mock provider, schemas, research & draft orchestration
    campaigns/              Eligibility, create/start/pause/resume/stop actions, sending processor, queries
    email/                  Gmail OAuth/send/sync, Resend send, MIME/footer builder, send orchestration,
                            account credential helpers, unsubscribe processor
    import/                 Spreadsheet parser (xlsx) + row normalization/validation/evaluation
    queue/                  Background job enqueue/processing + worker tick
    drafts/                 Draft actions (generate/approve/reject/regenerate/bulk)
    prospects/              Prospect actions
    auth.ts, api.ts, rate-limit.ts, audit.ts, validations.ts, errors.ts, logger.ts,
    env.ts, crypto.ts, tokens.ts, password.ts, prisma.ts, format.ts, constants.ts,
    analytics.ts, client-api.ts
  tests alongside lib files (*.test.ts)
Dockerfile, docker-compose.yml, docker-entrypoint.sh
.env.example
vitest.config.ts
```

---

## License / ownership

Internal platform for **BracketzLab**. Ensure your outreach practices comply with applicable anti-spam, privacy and data-protection laws in the jurisdictions where you contact prospects.
