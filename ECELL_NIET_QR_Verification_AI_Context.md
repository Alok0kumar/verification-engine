# E-Cell NIET QR Ticketing & Participant Verification System

> Project context for AI-assisted development ("vibe coding"). Treat
> this document as the source of truth unless the project owner
> explicitly changes a requirement.

## 1. Project Overview

Build a secure, reliable QR-based participant ticketing and event
check-in system for E-Cell NIET events.

Expected scale: approximately **200--500 registered participants**, with
multiple volunteers scanning tickets simultaneously using smartphones.

The system must support: - Generating a unique QR ticket for every
confirmed participant. - Sending each participant their own ticket by
email. - Fast QR scanning and server-side verification at the event. -
Preventing duplicate check-ins, including simultaneous scans by
different volunteers. - Live attendance visibility for administrators. -
Manual participant lookup when a QR code cannot be scanned. - Attendance
reports and CSV/Excel exports.

Prioritize correctness, security, maintainability, and a simple
mobile-first volunteer experience. Do not over-engineer for millions of
users.

## 2. Exact Product Scope: Three Interfaces

### A. Participant ticket

There is **no participant login, participant dashboard, or
participant-facing application**.

The participant receives a generated PDF ticket by email. The ticket
should include: - Event name and branding. - Event date, time, and venue
(configurable). - Participant name. - Registration ID. - A unique QR
code. - Brief entry instructions and support contact.

Do not encode personal information directly in the QR code. The QR
should contain only an opaque, unguessable ticket token or a URL
containing that token.

### B. Volunteer interface

Mobile-first interface for volunteers: - Individual volunteer login. -
QR scanner using the phone camera. - Clear scan states: valid, already
checked in, invalid, cancelled, wrong event, and network/server error. -
Participant details shown only after successful server-side validation,
with only the fields needed at the gate. - Manual search by registration
ID, name, or email, subject to authorization. - Personal scan history. -
Clear loading and retry states. - Prevent accidental repeated
submissions while a scan request is in progress.

A volunteer must not be able to change participant registration details
or arbitrarily modify attendance records.

### C. Admin dashboard

Admin-only interface: - Live attendance overview: registered, checked
in, remaining, and attendance percentage. - Participant list, search,
filters, and participant status. - Volunteer management and event
assignments. - Attendance history and activity logs. - Email ticket
distribution status: pending, sending, accepted, delivered (when
provider webhook confirms), bounced/failed. - Retry failed or pending
ticket emails without generating a new QR token. - Manual check-in
override with reason and audit log. - CSV/Excel export. - Event settings
and ticket email settings.

Protect destructive and privileged actions with role checks and audit
logging.

## 3. Agreed Technology Stack

### Frontend

-   React
-   TypeScript
-   Tailwind CSS
-   React Router (or the router already used by the repository)
-   `html5-qrcode` for camera-based QR scanning
-   Fetch or Axios for API requests

### Backend

-   Node.js
-   Express
-   TypeScript
-   Zod for request validation
-   Node.js `crypto` for secure token generation and hashing
-   `qrcode` for QR image generation
-   `pdfkit` for PDF ticket generation

### Data and authentication

-   Supabase PostgreSQL as the source of truth.
-   Supabase Auth for volunteer and admin authentication.
-   Supabase Realtime for admin dashboard updates.
-   Use Row Level Security (RLS) and least-privilege database
    permissions.

### Email and deployment

-   Resend for transactional email delivery.
-   Vercel for the frontend.
-   Railway for the Express backend.
-   Dedicated sending domain: `ecellverifies.online` (planned; verify
    ownership and DNS access before configuring).
-   Suggested sender: `E-Cell NIET <tickets@mail.ecellverifies.online>`
    after the sending subdomain is verified in Resend.

Do not assume the domain has already been purchased, configured, or
verified. Do not claim email sending is production-ready until SPF/DKIM
configuration and a test delivery are complete.

## 4. High-Level Architecture

``` text
Volunteer phone / Admin browser
              |
              v
      React + TypeScript UI
              |
        HTTPS API requests
              |
              v
   Node.js + Express (Railway)
       |          |          |
       v          v          v
  Supabase     Resend    PDF/QR generation
 PostgreSQL   Email API   (server-side)
       |
       v
 Supabase Realtime
       |
       v
 Admin live attendance dashboard
```

The frontend and backend are separate deployable applications. Keep them in one Git repository initially, with `frontend/` and `backend/` as separate project roots. Deploy the frontend to Vercel and configure the Railway service root directory as `backend`.

The backend is responsible for all privileged operations: - Creating and
rotating ticket tokens. - Generating QR codes and PDF tickets. - Sending
ticket emails. - Validating QR tokens. - Performing atomic check-in
operations. - Recording audit and scan logs. - Enforcing event
assignments and roles.

Never put Supabase `service_role` keys, Resend API keys, database
passwords, or other secrets in frontend code.

## 5. Core User Flows

### 5.1 Registration import / participant creation

1.  Fetch or import registered participants from the approved
    registration database.
2.  Validate required fields and normalize email addresses.
3.  Associate each participant with the correct event.
4.  Avoid creating duplicate participant records. Use a stable
    registration ID and a database uniqueness constraint scoped
    appropriately to the event.
5.  Only confirmed/eligible participants should receive tickets.
6.  Record import results and errors for admin review.

If an existing registration database is already in use, integrate with
it rather than creating an unnecessary second participant database.
Confirm its schema and ownership before implementation.

### 5.2 Ticket generation

1.  Backend creates a cryptographically random token for each eligible
    participant (for example, 32 random bytes encoded as base64url).
2.  Hash the raw token with SHA-256.
3.  Store the hash, not the raw token, in the database.
4.  Put the raw token in the QR payload. Prefer an opaque URL such as
    `https://<approved-app-domain>/t/<token>` or a compact token
    payload.
5.  Generate a QR image and personalized PDF ticket.
6.  Store ticket generation status and timestamps.
7.  Never include name, email, phone, or other personal data in the QR
    payload.

Token requirements: - Use a cryptographically secure random generator,
never `Math.random()`. - Enforce uniqueness on the stored token hash. -
A token must be scoped to the correct event/participant. - Reissuing a
ticket must revoke the previous token before activating the new token. -
Email retries must reuse the existing token and ticket; they must not
silently create a new QR code.

### 5.3 Email distribution

1.  Admin selects eligible participants or chooses "send pending".
2.  Backend queues email jobs and sends personalized PDF attachments
    using Resend.
3.  Persist status for every participant.
4.  Record provider message ID and timestamps when available.
5.  Retry transient errors with bounded exponential backoff.
6.  Do not retry permanent failures indefinitely.
7.  Do not mark an email as delivered merely because the API accepted
    the request. Use Resend delivery/bounce webhooks where configured.
8.  Provide an admin test-email action.
9.  Escape participant-provided values before inserting them into HTML
    email content.
10. Avoid duplicate email sends through application-level job state and
    provider idempotency where supported.

Suggested participant email fields: - `ticket_email_status` -
`ticket_sent_at` - `ticket_provider_message_id` - `ticket_last_error` -
`ticket_email_attempts`

For PDF attachments, use individual email sends if the chosen Resend
endpoint does not support attachments in batch mode. Verify current
Resend limits and account restrictions before production sending.

### 5.4 Volunteer check-in

1.  Volunteer logs in.
2.  Backend verifies the volunteer's role and assignment to the active
    event.
3.  Volunteer scans a QR code.
4.  Frontend sends the raw token over HTTPS to the backend.
5.  Backend hashes the token and looks up the matching ticket.
6.  Backend checks event status, participant eligibility, token
    revocation, and event assignment.
7.  Backend performs an **atomic check-in**.
8.  Backend records the attempt in the scan/audit log.
9.  Frontend displays the result.
10. Admin dashboard updates from the committed database state, with
    Realtime as a display update mechanism.

Possible responses: - `SUCCESS`: first valid check-in. -
`ALREADY_CHECKED_IN`: participant was checked in earlier; show original
check-in time and, if authorized, volunteer. - `INVALID_TICKET`: token
not found or malformed. - `REVOKED_TICKET`: token has been revoked. -
`CANCELLED_REGISTRATION`: participant is not eligible. - `WRONG_EVENT`:
ticket belongs to another event. - `EVENT_CLOSED`: event is not
accepting check-ins. - `UNAUTHORIZED`: volunteer is not assigned or
session is invalid. - `SERVER_ERROR` / `NETWORK_ERROR`: retry safely.

Do not reveal unnecessary personal data for invalid or unauthorized
scans.

### 5.5 Manual lookup

-   Require volunteer authentication and event assignment.
-   Search only within the volunteer's assigned event.
-   Return the minimum details needed to identify the participant.
-   Manual check-in must use the same atomic check-in service as QR
    scans.
-   Record who performed the manual action and why.
-   Avoid exposing full participant lists to every volunteer unless
    operationally required.



## 5A. Confirmed Ticket Distribution Workflow (Source of Truth)

The admin supplies participant details. The system must then generate and email each participant's individual ticket automatically. Admins should not need to generate QR codes manually or send emails one by one.

### Participant data input

Support these input methods:
- CSV upload as the initial implementation.
- Excel upload (`.xlsx`) if practical for the project.
- Import from the existing registration database/API when its schema and access method are confirmed.

Typical participant fields:
- `registration_id` (required and unique within the event)
- `name` (required)
- `email` (required)
- `phone` (optional)
- `college` (optional)
- `registration_status` (required or mapped from the source)

Before processing, show an admin preview with:
- Total rows found.
- Valid rows.
- Invalid rows and the reason for each validation failure.
- Duplicate registration IDs within the upload.
- Participants already present in the event database.
- Rows that will be skipped or updated, with the chosen import policy clearly shown.

Do not silently create duplicate participant records. Use a stable registration ID and database uniqueness constraints. Do not overwrite existing participant or attendance data during a routine import.

### Bulk ticket generation and email pipeline

After the admin confirms the preview:

1. Create or reconcile eligible participant records for the selected event.
2. Select only participants eligible to receive a ticket (for example, confirmed registrations).
3. For each participant without an active ticket, generate a cryptographically secure random token.
4. Store only the SHA-256 hash of the token in the database; never store the raw token in plaintext.
5. Generate that participant's QR image from the raw token or opaque ticket URL.
6. Generate a personalized PDF ticket containing event information, participant name, registration ID, and QR code.
7. Queue an email job for that participant with the PDF attached.
8. Send the email through Resend from the verified sender domain.
9. Persist the email attempt, provider message ID, and current delivery state.
10. Show progress and final results in the admin ticket distribution screen.

Every participant must receive a distinct, unguessable token. Do not put participant name, email, phone, or other personal information inside the QR payload.

### Queue and retry requirements

Bulk distribution must run as background work, not as one long-running HTTP request. The admin API should enqueue the job and return a job/batch identifier. The UI should poll or subscribe to job progress.

- Use bounded concurrency and respect the current Resend account limits.
- Persist job and per-recipient states so processing can resume after a server restart.
- Use bounded retries with backoff for transient errors.
- Do not repeatedly retry permanent errors such as invalid recipient addresses.
- Email retries must reuse the same active QR token and ticket; they must not generate a new QR code.
- Use provider idempotency where supported, plus application-level send state, to reduce accidental duplicate sends.
- Do not claim an email was delivered just because the Resend API accepted the send request. Update delivery status from Resend webhooks where configured.
- Make webhook handling idempotent because providers may retry webhook events.
- Provide an admin action to retry only eligible failed/pending recipients, with a confirmation and an audit record.

Suggested batch and recipient tracking:
- `ticket_batches`: event, initiated_by, status, total_count, processed_count, success_count, failure_count, created_at, completed_at.
- `ticket_email_jobs` (or equivalent): participant, batch, status, attempts, next_attempt_at, provider_message_id, last_error, created_at, updated_at.
- Keep the participant's active token/ticket state separate from email delivery state.

Suggested email states:
- `pending`
- `queued`
- `sending`
- `accepted` (provider accepted the request)
- `delivered` (confirmed by provider webhook)
- `bounced`
- `failed`

Do not conflate ticket generation status with email delivery status. A participant can have a successfully generated ticket while their email is pending or failed.

### Admin ticket distribution screen

Provide an admin-only screen with:
- Upload CSV/Excel or select/import registered participants.
- Select the target event.
- Preview and validate participant rows before import.
- Generate tickets for eligible participants.
- Send tickets or send only pending tickets.
- Show batch progress and per-participant email state.
- Filter by pending, accepted, delivered, bounced, and failed.
- Retry eligible failed emails without rotating QR tokens.
- Reissue a ticket only as a separate, explicit action that revokes the old token and records who reissued it.
- Download an individual PDF ticket when authorized.
- Export a distribution report.

The interface must clearly distinguish:
- **Ticket generated**: QR token and PDF are ready.
- **Email accepted**: Resend accepted the send request.
- **Email delivered**: Resend webhook confirmed delivery.
- **Email failed/bounced**: delivery did not complete successfully.

### Confirmed operational responsibility split

- **Admin:** supplies participant details, reviews the import preview, chooses the event, and starts distribution.
- **Express backend on Railway:** validates/imports participant data, generates unique tokens, QR images and PDFs, queues email jobs, calls Resend, handles retries/webhooks, and records statuses.
- **Supabase PostgreSQL:** stores participant records, token hashes, ticket state, distribution batches/jobs, attendance, and audit logs.
- **Resend:** transports ticket emails and reports provider delivery events.
- **Volunteer frontend:** scans QR codes using the device camera.
- **Express backend:** validates scanned tokens and performs atomic attendance check-in.

### Required distribution tests

1. Upload with duplicate registration IDs is detected before import.
2. Invalid email addresses are reported and excluded from sending.
3. Re-uploading the same participant list does not create duplicate participants or tickets.
4. Each eligible participant receives a different QR token.
5. A failed email retry uses the existing token and same ticket.
6. A server restart does not lose queued distribution work.
7. Repeated webhook delivery does not corrupt email status.
8. Provider acceptance is not incorrectly displayed as confirmed delivery.
9. Reissuing a ticket revokes the old token.
10. A bulk send can be resumed without unintentionally resending completed recipients.


## 6. Suggested Database Model

Adapt names and types to the existing repository/database conventions.
Do not blindly create duplicate tables if equivalent tables already
exist.

### `events`

-   `id` (UUID, primary key)
-   `name`
-   `event_date`
-   `venue`
-   `is_active`
-   `checkin_opens_at`
-   `checkin_closes_at`
-   `created_at`

### `participants`

-   `id` (UUID, primary key)
-   `event_id` (foreign key)
-   `registration_id`
-   `name`
-   `email`
-   `phone` (optional; restrict access)
-   `college` (optional)
-   `registration_status`
-   `qr_token_hash` (unique; nullable until ticket generation)
-   `qr_token_issued_at`
-   `qr_token_revoked_at` (or a dedicated token table for token history)
-   `checked_in_at` (nullable)
-   `checked_in_by` (nullable volunteer user ID)
-   `ticket_email_status`
-   `ticket_sent_at`
-   `ticket_provider_message_id`
-   `ticket_last_error`
-   `created_at`
-   `updated_at`

### `event_staff`

-   `id`
-   `event_id`
-   `user_id` (Supabase Auth user ID)
-   `role` (`admin` or `volunteer`)
-   `is_active`
-   `created_at`

### `checkin_logs`

-   `id`
-   `event_id`
-   `participant_id` (nullable for invalid token attempts)
-   `volunteer_id`
-   `result`
-   `method` (`qr` or `manual`)
-   `scanned_at`
-   `reason` (nullable; required for manual override where applicable)
-   `metadata` (minimal, non-sensitive diagnostic details)

Consider a separate `ticket_tokens` table if token reissue history and
revocation auditability are important.

### Constraints and indexes

-   Unique registration ID per event:
    `UNIQUE(event_id, registration_id)`.
-   Unique QR token hash.
-   Index participant lookup by `(event_id, registration_id)`.
-   Index participant lookup by `(event_id, email)` if email search is
    needed.
-   Index attendance by `(event_id, checked_in_at)`.
-   Index logs by `(event_id, scanned_at DESC)`.
-   Add foreign keys and check constraints for valid statuses.
-   Use database migrations; do not make undocumented manual production
    schema edits.

## 7. Atomic Check-in: Non-Negotiable

Two volunteers may scan the same QR code at nearly the same time. The
system must guarantee that only one request performs the first check-in.

Use a database transaction, row lock, or a single conditional update
such as:

``` sql
UPDATE participants
SET
  checked_in_at = NOW(),
  checked_in_by = $volunteer_id
WHERE
  id = $participant_id
  AND event_id = $event_id
  AND checked_in_at IS NULL
  AND registration_status = 'confirmed'
RETURNING id, name, registration_id, checked_in_at, checked_in_by;
```

If no row is returned, fetch the existing attendance state and return
the correct result. Record every attempt in `checkin_logs`.

The participant update and corresponding log insert should be
transactionally consistent. Prefer a carefully designed PostgreSQL
function/RPC or backend transaction. If using `SECURITY DEFINER`, set a
fixed safe `search_path`, restrict execute grants, use a least-privilege
owner, and validate the authenticated user and event assignment inside
the function.

Never implement duplicate prevention only in React state. Frontend
disabling is a usability improvement, not a security or concurrency
guarantee.

## 8. Security Requirements

-   HTTPS for all production traffic. Browser camera access generally
    requires a secure context.
-   Supabase Auth for staff identity.
-   Enforce role and event assignment on every privileged backend
    operation.
-   Never trust a `user_id`, `role`, `event_id`, or participant status
    supplied by the browser without server-side verification.
-   Keep all secrets in Vercel/Railway environment variables as
    appropriate.
-   Never expose the Supabase service-role key in the frontend.
-   Use RLS and least-privilege database grants.
-   Validate all request bodies and parameters with Zod or equivalent.
-   Rate-limit login, QR validation, manual search, and sensitive
    endpoints.
-   Use secure CORS allowlists, security headers, and safe error
    responses.
-   Do not log raw QR tokens, passwords, API keys, or unnecessary
    personal data.
-   Protect CSV exports and admin routes.
-   Log manual overrides, token reissues, volunteer changes, and ticket
    distribution actions.
-   Use short, clear session handling and revoke access for removed
    staff.
-   Do not rely on an unguessable QR token as the only authorization
    control for admin APIs.

## 9. Suggested API Design

Use consistent response shapes and status codes. Adapt paths to the
existing codebase.

### Authentication / staff

-   `GET /api/me`
-   `GET /api/events/:eventId/staff`

### Participants

-   `GET /api/events/:eventId/participants`
-   `GET /api/events/:eventId/participants/search?q=...`
-   `POST /api/events/:eventId/participants/import`

### Tickets

-   `POST /api/events/:eventId/tickets/generate`
-   `POST /api/events/:eventId/tickets/send`
-   `POST /api/events/:eventId/tickets/:participantId/resend`
-   `POST /api/events/:eventId/tickets/:participantId/reissue`
-   `POST /api/webhooks/resend`

### Check-in

-   `POST /api/events/:eventId/check-ins/qr`
-   `POST /api/events/:eventId/check-ins/manual`
-   `GET /api/events/:eventId/check-ins/history`

### Admin

-   `GET /api/events/:eventId/attendance/summary`
-   `GET /api/events/:eventId/reports/attendance`
-   `GET /api/events/:eventId/audit-logs`
-   `GET /api/events/:eventId/volunteers`
-   `POST /api/events/:eventId/volunteers`
-   `PATCH /api/events/:eventId/volunteers/:staffId`

Every endpoint must authenticate the caller and enforce the correct role
and event assignment.

## 10. UI/UX Requirements

### Volunteer scanner

-   Designed for smartphone screens first.
-   Large scan area and clear scan instructions.
-   High-contrast result states and readable text in bright outdoor
    conditions.
-   Success state should be obvious and quick to dismiss.
-   Duplicate state must be visually distinct from success.
-   Show a minimal participant identity summary after a valid scan.
-   Provide flashlight control if supported by the scanning
    library/device.
-   Provide manual lookup fallback.
-   Show network state and safe retry action.
-   Do not automatically treat a network timeout as a successful
    check-in.

### Admin dashboard

-   Clear attendance totals and percentage.
-   Live updates, but always reconcile with the database.
-   Searchable/filterable participant table.
-   Separate ticket email status from attendance status.
-   Confirm before bulk sends, token reissues, or manual overrides.
-   Export should respect selected event and filters.
-   Show useful empty, loading, error, and partial-failure states.

### Accessibility

-   Keyboard-accessible admin controls.
-   Labels for inputs and buttons.
-   Do not communicate status through color alone.
-   Adequate contrast and touch target sizes.

## 11. Performance and Reliability

For 200--500 participants, keep the implementation simple and
measurable.

-   Keep Railway backend and Supabase database in the same or nearby
    region where possible.
-   Reuse database connections/pooling appropriately.
-   Add indexes for all frequent lookups.
-   Keep API responses small.
-   Do not fetch the full participant list for every scan.
-   Use pagination for admin tables and scan history.
-   Use a background job/queue for bulk email sending.
-   Start with a conservative email concurrency and respect current
    Resend account limits.
-   Use bounded retries and record failures.
-   Make check-in requests safe to retry.
-   Realtime is for dashboard updates; the backend/database response is
    the authority for scan success.
-   Measure actual latency in production; do not promise fixed
    millisecond guarantees.

## 12. Environment Variables

Use placeholders only in documentation. Never commit real secrets.

### Backend (`.env` / Railway)

``` env
NODE_ENV=production
PORT=4000
FRONTEND_URL=https://your-frontend-domain.example
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-public-anon-key
SUPABASE_SERVICE_ROLE_KEY=server-only-secret
RESEND_API_KEY=re_your_secret
EMAIL_FROM=E-Cell NIET <tickets@mail.ecellverifies.online>
```

Only include `SUPABASE_SERVICE_ROLE_KEY` on the server if it is
genuinely required. Prefer user-scoped access and least privilege
wherever practical. Never expose it to browser bundles.

### Frontend (Vercel)

``` env
VITE_API_BASE_URL=https://your-railway-api-domain.example
```

Use the correct environment variable prefix for the framework/build tool
already in the repository. Do not assume Vite if the project uses
another setup.

## 13. Suggested Repository Structure

Adapt to the existing repository rather than forcing a rewrite.

``` text
project/
├── frontend/                 # React app; deploy independently to Vercel
│   └── src/
│   │       ├── app/
│   │       ├── components/
│   │       ├── features/
│   │       │   ├── auth/
│   │       │   ├── scanner/
│   │       │   ├── participants/
│   │       │   ├── attendance/
│   │       │   └── admin/
│   │       ├── layouts/
│   │       ├── routes/
│   │       └── lib/
├── backend/                  # Independent Express API; deploy from this root on Railway
│   └── src/
│           ├── config/
│           ├── middleware/
│           ├── modules/
│           │   ├── auth/
│           │   ├── participants/
│           │   ├── tickets/
│           │   ├── checkin/
│           │   ├── volunteers/
│           │   └── reports/
│           ├── services/
│           ├── utils/
│           └── server.ts
├── supabase/
│   └── migrations/
├── docs/
└── README.md
```

## 14. Routes

Suggested frontend routes:

``` text
/login
/volunteer/scanner
/volunteer/history
/admin/dashboard
/admin/participants
/admin/volunteers
/admin/attendance
/admin/tickets
/admin/settings
```

The participant ticket is a generated PDF, not a participant application
route. Add a public ticket download/verification route only if there is
a clear requirement and it is designed to avoid exposing personal data.

## 15. Development Plan

Implement in small, testable phases. Do not generate the entire
application in one pass.

### Phase 1: Inspect and plan

-   Inspect the existing repository, package manager, conventions,
    database schema, and deployment setup.
-   Identify whether the registration database is already Supabase or
    another database.
-   Write down assumptions and unresolved decisions.
-   Do not overwrite existing code or create duplicate tables without
    checking.

### Phase 2: Foundation

-   Set up frontend and backend structure.
-   Configure environment validation.
-   Configure Supabase client/server access.
-   Add authentication and role/event-assignment middleware.
-   Add database migrations and RLS policies.

### Phase 3: Participant and ticket pipeline

-   Import/fetch participants.
-   Add unique registration constraints.
-   Generate secure QR tokens and store hashes.
-   Generate PDF tickets.
-   Add Resend email delivery, statuses, retry handling, and webhooks.
-   Test duplicate imports and email retries.

### Phase 4: Volunteer check-in

-   Build mobile scanner.
-   Implement server-side token validation.
-   Implement atomic check-in and logs.
-   Add manual lookup and personal history.
-   Test two volunteers scanning the same ticket simultaneously.

### Phase 5: Admin dashboard

-   Build attendance summary.
-   Add participant and volunteer management.
-   Add email distribution status and retry controls.
-   Add audit logs and exports.
-   Add Realtime updates.

### Phase 6: Security and deployment

-   Test RLS and role boundaries.
-   Test invalid, revoked, cancelled, and wrong-event tickets.
-   Test concurrency and network failure behavior.
-   Configure production DNS, HTTPS, Resend SPF/DKIM, and webhooks.
-   Deploy frontend to Vercel and backend to Railway.
-   Run end-to-end tests with test participants before the event.

## 16. Required Test Cases

Do not consider the system ready until these cases pass:

1.  A valid participant QR is accepted once.
2.  Scanning the same QR again returns `ALREADY_CHECKED_IN`.
3.  Two volunteers scanning the same QR simultaneously produce exactly
    one successful first check-in.
4.  Invalid token is rejected.
5.  Revoked old token is rejected after reissue.
6.  Cancelled registration is rejected.
7.  Ticket from another event is rejected.
8.  Unassigned volunteer cannot check in participants.
9.  Logged-out user cannot access protected endpoints.
10. Volunteer cannot access admin endpoints or export all participant
    data.
11. Manual check-in is logged with volunteer and reason.
12. Failed email can be retried without changing the QR token.
13. Repeated send action does not create unintended duplicate emails.
14. Resend bounce webhook updates the appropriate email status.
15. Network timeout does not display a false success.
16. Admin dashboard totals match database attendance records.
17. CSV export respects event scope and authorization.

## 17. Rules for AI Coding Agents

When working on this repository:

1.  **Inspect before editing.** Read the existing code, package files,
    routes, database schema, and current conventions first.
2.  Do not replace the stack or introduce another database without
    explicit approval.
3.  Do not invent existing environment variables, tables, columns, API
    routes, or deployment settings. Inspect them first.
4.  Preserve working code and the existing design system. Make focused
    changes.
5.  Use TypeScript types and validate untrusted input.
6.  Keep business logic in backend services, not React components.
7.  Keep secrets out of frontend code and Git.
8.  Never trust frontend role checks as authorization.
9.  Make database changes through versioned migrations.
10. Add loading, empty, success, and error states.
11. Add tests for security-sensitive and concurrency-sensitive logic.
12. Explain which files will change before large refactors.
13. After changes, run relevant linting, type checking, and tests;
    report what passed and what remains.
14. Do not claim a feature is complete if it is only mocked or uses
    placeholder data.
15. Do not silently remove requirements or weaken security to make a
    demo work.
16. Ask one focused question when a missing decision blocks safe
    implementation; otherwise state reasonable assumptions and proceed.
17. Never put raw QR tokens or sensitive participant information in
    application logs.

## 18. Decisions Still to Confirm

These are intentionally not assumed: - Is the existing registration
database Supabase PostgreSQL or another database? - What is the exact
participant table/schema and registration status field? - What is the
final event name, date, venue, and branding? - Which domain will host
the frontend and public ticket links? - Is `ecellverifies.online`
purchased and controlled by the organization? - Who can approve DNS
changes for the sending domain? - Which email address should receive
replies/support requests? - What are the final admin and volunteer
role-assignment rules? - Is there one event or multiple events in the
same system?

------------------------------------------------------------------------

## Project success criteria

The system is successful when each eligible participant receives one
valid, unique ticket; volunteers can verify tickets quickly on phones;
duplicate or concurrent scans cannot create multiple check-ins;
administrators can see accurate attendance and email status; and every
privileged action is authorized and auditable.
