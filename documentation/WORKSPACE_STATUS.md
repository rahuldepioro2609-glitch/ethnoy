# Institute Workspace: development status

**Updated:** 2026-11-28 (every Workspace write route audited; the last 8 added, not yet committed).

- **Location:** committed on `institute-workspace` (`b7efeda`, on `1dd6145`) and integrated with `audit-log` on the local branch `eltnoy-integration` (merge commits `72e0db9` and `7b14e50`). Nothing is pushed, merged into `vps-deploy`/`main`, or deployed.
- **D-01 Option B:** the Workspace stays held until it is complete and isolated on its own branch. Nothing has been committed, branched, merged, pushed or deployed.

## Final status (2026-11-28)

**Institute-side Workspace: implementation complete for the approved scope; integrated with `audit-log` on `eltnoy-integration`; not deployed.** Every Workspace section has a screen backed by real API routes, or an explicit "not available" notice (CBT centre). Nothing is committed: under D-01 the work stays held until it is moved to its own branch and integrated with `audit-log`.

| Module | State |
|---|---|
| Exam management, applications, admit cards (drafts), results (drafts), attendance, question bank and papers, reports (on screen), interviews (schedule, scorecards, cancel, reschedule), training (records) | **Done**: real APIs, server-side validation, tenant isolation, tests |
| Super Admin review (D-02): exam approve, request changes, publish; results approve (reviewed versions), publish, return; admit cards release, revoke | **Done** |
| CBT centre | **Honest notice only**: no online delivery exists |
| Candidate-visible effect of publication, online CBT, training progress and certificates, payments, report export, paper tender, notifications | **Deferred or awaiting a decision** (below) |
| Audit events for Workspace actions (A-11) | **Done** on `eltnoy-integration` for **every** Institute and Super Admin write route (see "Workspace audit events") |

**Routes reachable through the API that have no screen** (each is either honest, refused, or waiting for a decision; none is used by a screen):
- `GET /api/center/overview`, `GET/POST/PATCH /api/center/branches`: real records;
- `GET /api/center/staff/audit` was **removed at integration** (2026-11-28): it let an Institute read staff audit events, but A-12 keeps audit reads with the Super Admin and C-03 is open. `audit-log`'s policy test caught it; no screen or test used it;
- `GET /api/center/settings`: real integration status and existing tickets;
- `POST /api/center/admit-cards/templates`: stores a template, but nothing renders admit cards from it yet;
- `GET/POST/PATCH /api/center/app-forms`: waits for D-11; "published" has no candidate-visible effect;
- `GET /api/center/payments*`, `POST /api/center/payments/refunds`: always empty (no fee transactions); decisions refused;
- `GET /api/center/reports/saved`, `POST /api/center/reports/saved`: no file is generated (PERM-05);
- `GET /api/center/cbt-sessions`, `POST /api/center/cbt-incidents/:id/review`: always empty;
- refused outright: broadcasts (409), support tickets (409/403), certificates (403), admit-card release by an Institute (403).

## Decisions applied

| Decision | Where |
|---|---|
| **D-02 Option B:** Institutes prepare drafts; the ELTNOY Super Admin reviews and officially publishes. A-04 and A-06 are preserved. | Institute routes (`server/instituteWorkspace.ts`) refuse approval and publication (403 `PUBLICATION_REQUIRES_SUPER_ADMIN`). Super Admin routes are in `server/instituteWorkspaceAdmin.ts`. |

## Done

| Area | Status | Evidence |
|---|---|---|
| Attendance regression (P0-1) | Fixed. The real server check-in time is shown again. | `src/utils/instituteDashboard.test.ts` |
| Sample and fake data (P0-2, P0-3) | Removed. The mock screen was replaced by the real-data version. The mock is backed up **outside the repository** at `../eltnoy-workspace-backup-2026-11-27/`. | Regression test: no section renders sample data |
| D-02 on Institute routes (P0-4) | No exam approval, review or publication; no result approval or publication; no admit-card release or revocation; approved or published results can't be overwritten. Exam status changes are compare-and-set. | `server/instituteWorkspace.test.ts` |
| Tenant isolation (P0-5) | 8 routes now check that referenced exams, forms and courses belong to the session's Institute (9 references in total). Routes that take an ID in the URL were already scoped. | Same test file (strict, 404 with nothing written) |
| Exam Management, Results, Admit Cards screens | Connected to the real API, with loading, error and success states | `src/components/workspace/*`; checked in a stubbed preview |
| Admit-card generation | Transactional with a per-exam lock. Only inserted rows are counted. Seats continue from the existing count. A unique (exam, application) index prevents duplicates. | Test, migration |
| Super Admin review routes (D-02) | Review queue; exam approve, request changes, publish; results view, approve, publish, return; admit cards release, revoke. All compare-and-set, Super Admin only, Admin host only. | `server/instituteWorkspaceAdmin.test.ts`, route matrix |
| PostgreSQL grants test (P1-7) | Done. `server/databaseGrants.postgres.integration.test.ts` lists the 25 Workspace tables explicitly, so the catalog test checks every grant against the manifest. Three real-database Workspace tests check:<br>- a second admit card for the same application is refused;<br>- attendance marks can't be updated or deleted;<br>- `institute_settings` doesn't exist;<br>- the 5 Super Admin columns are granted;<br>- results can't be deleted;<br>- one Training enrolment per learner per course, including 8 concurrent requests;<br>- interview cancel and reschedule through the real routes as `eltnoy_app` (see Interviews). | Disposable PostgreSQL 17: 36 of 37 passed. The 1 failure is the stale `AUTH C1.8 factors` test, already fixed on `audit-log` and not duplicated here. |
| Attendance marking | Connected, below the existing exam-day check-in register (unchanged). Institutes mark attendance for their own exams; every mark is a permanent new record with a required reason. The current status is the latest mark, and the history shows all of them. **Manual only:** the server now refuses `qr_scan` and `import` from a browser, because no scanner or import exists (that would be false provenance). | `server/instituteWorkspace.test.ts`; checked in a stubbed preview |
| Settings cleanup (P1-9) | Done. The `institute_settings` table, `PUT /api/center/settings` and its route policy entry are removed. All six stored settings changed nothing in the system (staff MFA, candidate alerts, payment webhook verification, bulk export restriction, academic year), and audit retention contradicted A-13. `GET /api/center/settings` now returns only the real integration status (from the provider configuration) and any existing support tickets (creating tickets is refused, see review fixes). No screen used these settings. | `server/instituteWorkspace.test.ts` (settings test) |
| Applications section | Connected: list with status filter and counts, recording a received application, review (verify, request correction, flag, reject; a reason is required to refuse), and review history. Fee is **unpaid** or **waived** only; the server refuses `paid` from an Institute because no payment is verified (F-6 deferred). The existing public listings block is kept. | `server/instituteWorkspace.test.ts`; checked in a stubbed preview |
| Question Bank | Connected. The Institute writes questions (single choice, multiple choice, true or false, descriptive), sends them for review, approves or rejects them, and builds papers from approved questions only; a paper can be locked (permanent).<br>Server hardening:<br>- unknown fields are refused;<br>- the answer key must fit the question type (2–10 options, the answer names real options; true/false answers only; no options on descriptive);<br>- negative marks can't exceed marks;<br>- moderation follows a state machine (draft → in review → approved or rejected; anything not archived → archived; nothing leaves archived), compare-and-set, 409 `INVALID_TRANSITION` / `QUESTION_CHANGED`;<br>- a question can appear once per paper; ids are validated.<br>The shape rule is shared by the form and the server (`src/utils/workspaceQuestions.ts`). Archiving and locking ask for confirmation. **Not included:** sending papers to ELTNOY (paper tender, S-14/S-15), which waits for F-5. | `server/instituteWorkspace.test.ts` (4 tests); checked in a stubbed preview |
| CBT centre (server only) | **No screen added, deliberately.** Nothing writes CBT sessions or incidents: there is no online delivery of Institute exams (candidate attempt, heartbeat, incident reporting), so a monitoring screen would always be empty. The section keeps the real check-in link and its "not connected" notice. The two existing routes were hardened:<br>- the made-up `deliveryHealth.apiLatencyMs` (the database read time) is removed;<br>- the incident list joins sessions of the same Institute only;<br>- an incident is reviewed **once, from open**, so a later review can't overwrite the decision and its reason; unknown fields and bad ids are refused. | `server/instituteWorkspace.test.ts` (2 tests) |
| Reports | Connected: a "Workspace records" panel below the existing listings and check-in figures shows applications, examinations, attendance marks and results, with counts by status. At most 200 rows; when there are more, the server says so (`truncated`) and the screen warns that the counts are incomplete.<br>Server: the queries are a fixed exported list, each scoped to the session Institute, and joined exams must belong to the same Institute; unknown fields are refused. The **fees** dataset is removed (nothing records fee transactions; F-6). **No export or download:** A-07 keeps full exports with the Super Admin and PERM-05 (may Institutes export applicant data?) is open, so the saved-report routes (which store an output format) have no screen. | `server/instituteWorkspace.test.ts` (2 tests); checked in a stubbed preview |
| Interviews (R-11: scheduling, scorecards, cancel and reschedule) | Connected: schedule an interview (candidate, optional application number, panel, panelists, date, IST times, video or in person), lists for today/upcoming and past, and panelist scorecards (four scores out of 10, remarks, average).<br>Server fixes:<br>- the made-up `meeting_ref` (e.g. `INT-2026-AB12C`) is no longer generated, and `consentRecorded` is no longer accepted: ELTNOY hosts no video and records nothing (BACKLOG: "never fake it");<br>- the overlap check and insert run in one transaction under a per-panel, per-day lock, so two bookings sent together can't double-book; panel names match case-insensitively (409 `PANEL_CONFLICT`);<br>- times must be real 24-hour times; no past dates (Indian calendar);<br>- dates are returned as `YYYY-MM-DD`, not as timestamps that could shift a day;<br>- a scorecard needs this Institute's interview, on or after its date, not cancelled, and one per panelist (409 `INTERVIEW_NOT_HELD` / `INTERVIEW_CANCELLED` / `SCORECARD_EXISTS`);<br>- unknown fields and bad ids are refused.<br>**Cancel and reschedule (client-approved, 2026-11-28):** `POST /api/center/interviews/:id/cancel` and `/:id/reschedule`, Institute only, own interviews only (404 otherwise).<br>- a reason of 5–500 characters is required for both;<br>- only an interview that is `scheduled` and has **no scorecard** can change; a scored (held) or `completed` one answers 409 `INTERVIEW_HELD`, a cancelled one 409 `INTERVIEW_CANCELLED` (rebook instead);<br>- reschedule validates date (not past, real calendar date), 24-hour times, end after start, panel, and an optional `timezone` (must be a real zone; only `Asia/Kolkata` is supported); an unchanged slot answers 409 `NO_CHANGE`;<br>- conflicts now cover the same panel **or any shared panelist** (names compared case-insensitively), for new bookings and moves; the interview being moved is excluded; cancelled interviews never block, so their slots are free again (409 `PANEL_CONFLICT` names the panelist or panel);<br>- concurrency: one advisory lock per Institute and day for every booking or move into that day, plus the interview's own lock (shared with scorecards), and the row is read `FOR UPDATE`;<br>- history: every change writes `institute_interview_changes` (action, reason, earlier details, new details, actor) in the same transaction; the API role can only read and add rows, so history can't be rewritten or deleted;<br>- the screen offers Reschedule and Cancel on scheduled, unscored interviews, each with a reason and a confirmation step, shows the server's answer, labels scored interviews "Held", and lists each interview's history. | `server/instituteWorkspace.test.ts` (7 interview tests); disposable PostgreSQL (real routes, 7 concurrent claims on one panelist's slot → 1 wins); stubbed preview |
| Training (R-12) | Connected as **records only**: add courses (title, category, number of modules), enrol learners (name, optional email), schedule sessions (optional course, date, IST time), with today/upcoming and past lists.<br>Removed because they did nothing or faked something:<br>- `status`/`visibility: published` (there is no learner-facing page);<br>- `completedModules` (typed once at enrolment, never updatable, no upper limit);<br>- **certificates**: `POST /api/center/training/enrollments/:id/certificate` now always answers 403 `CERTIFICATES_NOT_AVAILABLE`, because R-13 requires verifiable certificate IDs and nothing can verify the `CERT-…` codes.<br>Also: unknown fields refused; real 24-hour session times; no past session dates; dates returned as `YYYY-MM-DD`; emails stored lower-case. The generic "unavailable" card in `InstituteAdvancedSection.tsx` is removed: every section now has its own screen. | `server/instituteWorkspace.test.ts` (2 tests); checked in a stubbed preview; disposable PostgreSQL |
| Super Admin review screen | New "Institute reviews" tab (Super Admin only), backed by `src/components/admin/InstituteWorkspaceReviewPanel.tsx`. Publishing and releasing ask for confirmation with exact counts; requesting changes needs a reason; it shows the server's answer. | `adminPermissions.test.ts`; checked in a stubbed preview |

## Review fixes (2026-11-28)

| Finding | Fix | Evidence |
|---|---|---|
| Results approved or published and admit cards released for exams ELTNOY never approved, or that were cancelled or archived | Approve, publish and release need the exam in `approved`, `published`, `registration_open` or `closed` (`OFFICIAL_EXAM_STATES`, shared by screen and server), checked before and again inside the same `UPDATE` (409 `EXAM_NOT_APPROVED`). Revoke and return work in any state. Institutes can't generate cards or write results for cancelled or archived exams (409 `EXAM_CLOSED`). | Admin and Workspace tests |
| Bulk approval could approve results changed after review | Approval now takes the results the Super Admin opened, with their versions, all or nothing in one transaction (409 `RESULTS_CHANGED`, nothing approved). The screen approves from the opened list ("Approve the N shown") and, on a change, reloads the list to review again. | Admin tests; stubbed preview of the change and re-approval |
| A rejected application kept a releasable admit card | Release takes only drafts of still-verified applications; the queue shows held drafts. A review is a compare-and-set on the status read (`FOR UPDATE`), refuses a no-op, refuses un-verifying an application whose card ELTNOY already released (409 `ADMIT_CARD_RELEASED`), and refuses unknown fields. | Workspace and admin tests |
| Broadcasts stored as "recorded" though nothing sends them | `POST /api/center/exams/:id/broadcasts` refuses (409 `BROADCASTS_NOT_AVAILABLE`): no candidate notice page, email or SMS exists for Institute exams. | Workspace test |
| Support tickets nobody at ELTNOY reads; Institutes resolved their own | Creating is refused (409 `SUPPORT_TICKETS_NOT_AVAILABLE`); status changes are refused (403). Grant row: UPDATE removed. | Workspace test; disposable PostgreSQL |
| A corrected candidate name was dropped while reporting success | The correction saves the name (grant row: `candidate_name` added) and answers 200 with `corrected: true`; a new result answers 201. The screen says a correction is a draft again. | Workspace test |
| Also fixed | The admit-card queue keeps exams that only have released cards, so revoke stays reachable. The review screen ignores a slow results answer for another exam. | Admin tests; preview |
| Refund decisions | An Institute may only withdraw its own refund request; approving or marking it processed is refused (403 `REFUND_DECISION_NOT_AVAILABLE`), because no payment system returns money and nobody independent approves (F-6). | Workspace test |
| Exam time and time zone | The start time must be a real 24-hour time (admit cards copy it) and the time zone a real IANA zone. | Workspace test |
| Duplicate Training enrolment (backlog verification) | Was not prevented at all. Now two partial unique indexes allow one enrolment per learner per course: by lower-cased email when given, otherwise by trimmed, lower-cased name. The insert is `ON CONFLICT DO NOTHING`, so concurrent requests are decided by the database; a duplicate answers 409 `ENROLLMENT_EXISTS`. Two people with the same name need an email. | Workspace test; disposable PostgreSQL (8 concurrent requests → 1 row) |

## Not done yet

| Item | Note |
|---|---|
| Candidate access to published Institute results and admit cards | There is no candidate route for Workspace results or admit cards. Publishing currently has no candidate-visible effect. This needs a product decision on where candidates see them. |
| Sections still on the honest "not available" view | CBT centre only (see below) |
| Training: progress, attendance, certificates, live sessions | R-12 lists attendance and R-13 verifiable certificates; neither exists. Progress needs an update route (and grant). Live sessions need video infrastructure ("never fake it"). |
| Interviews: limitations | No route marks an interview `completed`; "held" is inferred from a scorecard. A past interview without a scorecard (e.g. a no-show) can still be cancelled or moved to a future date. Times are India time only. Panelists are free-text names (no panelist accounts), so two spellings of one person are not matched. Scorecards are typed in by the Institute account on the panelist's behalf. The application number is a free-text reference, not checked against applications. No notification is sent to candidates or panelists on a change (none exists for Institute interviews). |
| Report export | PERM-05 is open; A-07 keeps full exports with the Super Admin. `GET/POST /api/center/reports/saved` exist but have no screen, and nothing generates a file from them. |
| Support tickets | Creating and status changes are refused: no ELTNOY queue reads `institute_support_tickets`. The existing helpdesk (`POST /api/feedback`) already accepts Institute accounts and is read by the Super Admin (A-14). Needs a decision: use that channel, or build a Workspace ticket queue. |
| Payments routes (`/api/center/payments*`) | No screen, and nothing records fee transactions, so they only ever return empty lists. Refund approval and processing are refused until payments (F-6) exist; an Institute can only withdraw its own request. |
| Online CBT delivery for Institute exams | Needs a product decision: whether candidates take Institute exams online on ELTNOY, how they reach them (the same open question as candidate access to results and admit cards), and which proctoring data may be recorded. Until then the CBT tables stay empty. |
| Paper tender (S-14/S-15) | Sending papers to ELTNOY for review and upload. Blocked by F-5 (who at ELTNOY reviews papers and who may read them before the exam). The screen says it isn't available yet. |
| Question Bank: single account | The same Institute account writes and approves its questions; there is no separate reviewer role (staff roles wait for Q117–Q119). A rejection has no stored reason because the table has no column for one. |
| Custom application form builder (`/api/center/app-forms`) | No screen. The Create Examination wizard (below) now configures each examination's application form in `institute_exams.exam_config_json` instead; these older routes are unchanged. No candidate page uses either yet. |
| `InstituteZonePage.tsx` | **Resolved 2026-11-28 (integration step 1):** moved out of the repository. It was unused, never committed, made no API calls and promised unapproved fees (₹150–₹250 per slot, ₹180/candidate, wallet credit in 72 hours). A byte-identical copy is in `../eltnoy-workspace-backup-2026-11-27/`. |
| `.claude/launch.json` | Created on 2026-11-27 by another process. Not part of the Workspace. Now ignored locally (`.git/info/exclude`, never committed) next to `.claude/worktrees/`, so it can't be staged by mistake. |

## Create Examination wizard (2026-11-29, committed `647bdf8` on `eltnoy-integration`, backed up on GitHub)

Built on the Product Owner's brief and reference designs (2026-11-28): the Institute configures a notice and the application form applicants will fill in later. It replaces the single "New examination" form in Exam Management.

| Part | What it does |
|---|---|
| Steps | 1 Exam details (9 types, 6 modes, dates, description, instructions) · 2 Form configuration (sections: add, hide, reorder; fields: show, required, label, placeholder, help text, options, length or value limits; custom fields; Aadhaar off by default, alternative IDs; live applicant preview) · 3 Eligibility & academic (age with date and category relaxation, gender, category, nationality, domicile, states, districts, percentage, CGPA, subjects, qualification, PwD, ex-serviceman, experience, medical fitness, employment type; qualifications Class 10 to professional with the details asked; hospital posts with qualifications and council registration) · 4 Application setup (late deadline, correction window, admit card and result dates; category-wise fee and late fee, correction fee, exemption notes; documents with formats and size; declaration) · 5 Preview & submit (summary with Edit links, examination notice preview, applicant form preview) |
| Presets | One per type, including Hospital Recruitment (Staff Nurse and Medical Officer posts, registration certificate) and B.Sc Nursing-style entrance (Class 12 PCB, minimum 45%). A preset only pre-fills; everything is editable and validated like any other configuration. |
| Storage | One additive column, `institute_exams.exam_config_json` (jsonb, default `{}`, CHECK: a JSON object of at most 65,536 bytes). Settings only, never applicant data. Versioned (`version: 1`), validated by one strict shared schema (`src/utils/examConfig.ts`) on the server: unknown properties are refused at every level. The exact type and mode stay in the configuration; the existing `category` and `mode` columns get the nearest existing value (database lists unchanged), and `fee_paise` the General / UR fee. |
| Routes | `POST /api/center/exams` accepts `config` (strict body). New `GET /api/center/exams/:id` and `PATCH /api/center/exams/:id` (Institute only, tenant-scoped): edit only while `draft` or `needs_changes`; compare-and-set on status and the loaded version (`EXAM_CHANGED`); the exam code is fixed; submitting moves to `pending_approval` only, through the D-02 transition rule. New `GET /api/admin/institute-workspace/exams/:id` (Super Admin, read-only) shows the full notice and form in the review panel. |
| Audit | `workspace_exam.created` gains `exam_type`; new `workspace_exam.updated` records the names of changed columns (`exam_config` for the configuration), previous and new status, never values. |
| Grants | `institute_exams` UPDATE columns now also cover the edited columns; `exam_code`, `institute_id`, `created_by`, `created_at` stay unchangeable by the API (PostgreSQL test). |
| Drafts | Saved to the server (first save creates the draft). Unsaved changes are also kept in the browser tab (sessionStorage) and offered for restore. |
| Not available (stated on screen) | No applicant can apply, upload or pay through ELTNOY for Institute examinations yet (candidate access, document storage and payments F-6 are open decisions). Fees are configuration only; no payment method is offered. Eligibility is shown to applicants, never decided automatically. |
| Policy note | The brief asks for custom fields and sections, which goes beyond the earlier "D-11 pending" note on form limits and validation formats. The Product Owner should record this in the policy register; no register entry was written here. |

## Applicants & Verification (2026-11-29, on `eltnoy-integration`)

**State:** uncommitted on `eltnoy-integration` on top of `647bdf8` (the Create Examination wizard, also on GitHub). By Product Owner decision it stays uncommitted while more Workspace sections are upgraded; a consolidated review and commit follow at a later checkpoint. Verified 2026-11-29: `npm test` 1,364 tests (1,317 passed, 0 failed, 47 skipped), Workspace and Applicants tests 73/73, disposable PostgreSQL 40/40, `tsc`, production build and `git diff --check` clean. Needs `migrate` when deployed (one additive index).

Uncommitted files: `server/instituteWorkspace.ts`, `server/instituteWorkspaceMigration.sql`, `server/surface.ts`, `server/instituteWorkspace.test.ts`, `server/databaseGrants.postgres.integration.test.ts`, `src/components/workspace/ApplicationsPanel.tsx`, `src/components/workspace/applicants/` (new: `ApplicantDrawer.tsx`, `applicants.test.tsx`), `src/utils/applicantsView.ts` and its test (new), `src/components/InstituteAdvancedSection.tsx`, `src/components/RolePortal.tsx`, `src/utils/instituteDashboardTranslations.ts`, `package.json` (test list), this file.

Known issue noted, not changed: the "Create Examination" menu item still opens the older public-listing form; the wizard is reached through Exam Management → Create examination.

The applications screen was redesigned to the Product Owner's reference image and renamed in the menu: "Online Applications" is now **Applicants & Verification**; the old "Applicants & verification" item (exam-day candidate check-in, unchanged) is now **Exam-day check-in**.

| Part | What it does |
|---|---|
| Server | New `GET /api/center/applications/search` (strict query: examination or all / none, status, fee status, search, page, page size 10/25/50): one page plus the total and the status counts for the chosen examination, all in the database and scoped to the session Institute; the joined examination must belong to the same Institute. Search matches name, application number, email and mobile digits; `%` and `_` are matched literally. New `GET /api/center/applications/:id` (tenant-scoped, read-only). New index `institute_candidate_applications_exam_idx` (additive). The older `GET /api/center/applications` is unchanged. |
| Screen | Examination selector with its status, summary cards, tabs with counts, debounced search, filters, server paging, loading, empty and error states, refresh. Details panel: profile, Details, Documents and Verification log tabs; Approve / Verify, Return for correction (what to correct and a reason), Reject (reason), Flag, each confirmed and sent to the existing review route (transactional, audited, refuses once ELTNOY released an admit card). Dates DD/MM/YYYY (India time), mobiles +91. |
| Honest limits | Applications are recorded by the Institute; no category, personal, academic or document data exists, and the screen says so instead of showing empty values as data. No category filter until category data exists. Fee status is what the Institute recorded (unpaid or waived); no payment is confirmed. No bulk actions (the server reviews one application at a time). The history shows "your institute account" because the Institute owner is the only reviewer (staff roles wait for Q117–Q119). |

## Payments & Fees (2026-11-29, on `eltnoy-integration`)

Redesigned to the Product Owner's reference (Overview, Exam-wise fees, Transactions, Wallet, Withdrawal requests, Reports & reconciliation), replacing the small wallet card. Uncommitted with the Applicants & Verification work, for a consolidated review and commit later. No migration.

| Part | What it does |
|---|---|
| Server | Three read-only routes, each Institute-scoped (every statement filters `institute_id = $1`) with strict query checks: `GET /api/center/finance/overview` (period in India dates, default last 30 days, at most 366 days: wallet position, credits in the period, a zero-filled daily trend, fee-transaction counts, application fee status, exam-wise fee structure), `GET /api/center/finance/ledger` (paged, credit / debit filter) and `GET /api/center/finance/withdrawals` (paged, status filter; the reviewing Super Admin is not exposed). Nothing new writes money. |
| Reused | `POST /api/center/withdrawals` (row lock, available-balance check, audit `withdrawal.requested`), the Super Admin credit and maker-checker withdrawal routes (unchanged), `GET /api/center/payments`. |
| Screen | KPI cards, period selector, running-total credit chart, fee-status donut, wallet card, exam-wise fee table with category and late fees from the examination configuration, fee transactions table (masked candidate names; at most the latest 200, filtered on screen), wallet ledger with explanations of each balance, withdrawal request with confirmation and a stored-states-only status (Requested, Approved, Completed, Rejected), on-screen reports including a reconciliation check (credits − paid withdrawals = balance). |
| Not available, stated on screen | Fee collection is not connected (F-6): fees collected, verified payments and refunds are the real zero. No manual payment verification (no routes or proof storage). No "Under review" / "Processing" withdrawal states, Super Admin remarks or rejection reason (not stored; Product Owner chose not to add them now). No bank account in the workspace. No report download (PERM-05). Fee structures change only through the examination (draft or returned for changes). |
| Tests | Server: scoping of every finance statement, read-only routes, strict parameters, period rules. PostgreSQL (as `eltnoy_app`): wallet position with paid, pending, approved and rejected withdrawals, India-day boundaries, zero-filled trend, isolation from another Institute, the API cannot update or delete wallet entries or withdrawals. Helpers and screens: currency, exact rupee input, masking, no money actions or export controls. |

## Admit Cards (2026-11-29, on `eltnoy-integration`)

Redesigned to the Product Owner's reference, per examination. Uncommitted with Applicants & Verification and Payments & Fees, for a consolidated review and commit later. No migration.

| Part | What it does |
|---|---|
| Server | New read-only `GET /api/center/admit-cards/search` (strict query: examination required, tab, search, page, page size 10/25/50). The examination must belong to the session Institute (404 otherwise); applications are joined to their card only within the same Institute and examination. Tabs and counts follow stored states: all, eligible for generation (verified, no card), draft (generated, application verified), held draft (generated, application no longer verified, which the Super Admin release skips), released, revoked, not yet verified, not eligible (rejected). Search: name, application number, roll number. Existing routes unchanged: generation (`POST /api/center/admit-cards/generate`, per-exam lock, verified applications without a card only, audited), release (always refused for an Institute). |
| Screen | Exam selector with status and date, D-02 note that adapts to the exam's state, five counts, "Generate drafts for N" with a confirmation that asks for the centre code and name, workflow tabs, debounced search, server paging, side panel (Details, Admit card, History) and an admit card preview with only stored values: ELTNOY branding, institute, examination, candidate, application and roll number, seat, date and time (IST), duration, centre, instructions (template or examination), and a "Draft · not valid" watermark. |
| Not available, stated on screen | No separate "submitted for review" state: drafts enter ELTNOY's release queue automatically, and ELTNOY can release only after it approves the examination. No ELTNOY remarks (not stored). No regenerate (generation skips applications that already have a card). No QR code (only a hash is stored; nothing verifies it), no photograph, no reporting time or centre address (not recorded). No draft download or print. No per-applicant generation or bulk selection (generation is per examination). |
| Tests | Server: ownership and scoping, a condition for every tab, strict parameters, the admit-card route list (release still refused). PostgreSQL (as `eltnoy_app`): every tab, held drafts, roll-number search, counts, another Institute's examination and cards excluded. Screens: stored-only preview (no QR, photo or reporting time), no release, submit, regenerate, download or print controls. |

## Tender to Question Paper (2026-11-29, on `eltnoy-integration`)

A new tab in Question Bank (next to the existing bank and blueprints). Product Owner decisions for this build: questions are entered by the Institute account (paper-setter accounts and invitations wait for Q117 / D-08 / C-18 and Q115), and papers are generated and finalized inside the Institute with no "submit to ELTNOY" until F-5. Uncommitted with the earlier sections.

| Part | What it does |
|---|---|
| Migration (additive, in `instituteWorkspaceMigration.sql`; needs `migrate`) | New `institute_tenders` (specification; status draft, open, closed, cancelled; difficulty counts must add up), `institute_tender_events` (append-only history), `institute_paper_versions` (immutable snapshots: a trigger allows only one draft → final change and refuses deletes for every role; answer keys in their own column; one final version per tender). `institute_questions` gains nullable `tender_id`, `language` and `moderation_reason`, plus a unique index that refuses the same question text (case and spacing aside) twice in one tender. Grants: the API cannot change a tender's code, exam or owner, history, or a paper snapshot (82 tables in the manifest). |
| Routes (Institute only, strict bodies and queries, tenant-scoped, audited writes) | `GET/POST /api/center/tenders`, `GET/PATCH /api/center/tenders/:id` (edit drafts only, compare-and-set), `POST /:id/transition` (draft → open → closed, any → cancelled with a reason; opening needs a future deadline), `GET/POST /:id/questions` (only while open and before the deadline; type, subject and marks come from the tender; language and difficulty must be in the specification; cap of three times the required number; status re-read under a per-tender lock), `POST /:id/questions/review` (batch approve or reject with a reason, all or nothing), `POST /:id/papers` (sections by difficulty and topic, saved seed, approved questions only, no duplicates, total marks checked, next version under a lock), `GET /:id/papers/:paperId` (no answers), `GET /:id/papers/:paperId/answer-key` (separate, every read audited), `POST /:id/papers/:paperId/finalize`. |
| Screen | Counts, filters, paged list, create and edit form, detail panel with a workflow tracker (ELTNOY review shown as locked), questions (submit, review in batches), paper (generate, versions, preview, answer key on request, finalize with confirmation) and history. |
| Not available, stated on screen | Paper-setter invitations, accounts and their own submissions; "Question Sets" and "Import / Export" tabs (no such features); submitting a paper to ELTNOY and ELTNOY review (F-5); request-for-correction on a question (no such moderation state; reject with a reason instead); image attachments (no storage); paper download or print. Review is by the Institute account (no separate reviewer role). |
| Tests | Server: specification rules, ownership, code sequence, edit and transition rules, deadline, language, difficulty, answer-key shape, cap, duplicates, re-read under the lock, all-or-nothing review, paper selection, marks, finalized, snapshot without answers, reproducible seed, audited answer-key read, finalize conflicts. PostgreSQL (as `eltnoy_app`): difficulty CHECK, duplicate index including concurrent inserts, paper immutability and single final, no deletes, column grants, compare-and-set transitions, isolation. Screens: workflow, IST deadline conversion, form checks, no submit, publish, invite or download controls. |

## Question Bank stage 1 (2026-11-29, on `eltnoy-integration`)

**Product Owner decision (2026-11-29, given in chat): ELTNOY approves questions.** ELTNOY Super Admins approve, reject or return Institute questions; Institutes can no longer approve or reject their own, tender questions included. This settles F-5 for questions only (papers are still not submitted to ELTNOY). It is not yet in `docs/policy/master-policy-register.md`; the Product Owner should record it there. The tender row above is superseded on this point: `POST /api/center/tenders/:id/questions/review` now always refuses (403, audited) and the tender screen says ELTNOY reviews. Delivery is in stages: stage 1 is this; bulk add and import (stage 2), question sets (stage 3) and the section-based paper builder (stage 4) are not built and are not shown as buttons or tabs.

| Part | What it does |
|---|---|
| Migration (additive, in `instituteWorkspaceMigration.sql`; needs `migrate`) | New append-only `institute_question_events` (action, `actor_role` institute or eltnoy, from and to status, reason) and two indexes on `institute_questions` for the review queue and the bank list. Grants: the API may only read and add history (83 tables in the manifest); question UPDATE columns are the edit and moderation fields plus `version`. |
| Institute routes (strict, tenant-scoped, audited writes) | `GET /api/center/questions/search` (server search by text or QN- number, subject, topic, type, difficulty, status, source, dates; paged; counts), `GET /api/center/questions/activity`, `GET /api/center/questions/:id` (detail with answer, history and papers using it; owner only), `PATCH /api/center/questions/:id` (drafts and rejected only; compare-and-set on `version`; a tender question keeps its subject, type and marks), `POST /api/center/questions/bulk` (submit, withdraw or archive; all or nothing). `PATCH /:id/moderate` allows only submit, withdraw, reopen and archive; approve or reject is refused (403, audited). Every change writes a history event. |
| Super Admin routes | `GET /api/admin/institute-workspace/questions` (queue by status, search, paged) and `POST /api/admin/institute-workspace/questions/decision` (approve, reject or return for correction; reason of at least 5 characters for reject and return; only questions still awaiting review; all or nothing; audited as `question_review.decided`). Return puts the question back to draft with the reason. |
| Screens | Question Bank: stats from real counts, action cards (Add question, Build question paper, Tender requests), tabs (Questions, Papers, Tender requests), filters, paged table with bulk bar, details drawer with ELTNOY's reason and history, editor with "Save and submit for ELTNOY review", workflow panel (question sets shown locked) and recent activity. Super Admin: new "Question review" tab. |
| Tests | Server: Institute transition rules, refusals, search, detail ownership, edit rules and version conflicts, bulk all-or-nothing, activity, admin queue and decisions. PostgreSQL (disposable, as `eltnoy_app`): 44/44. Screens: no approve controls for the Institute, only working tabs, editor and admin queue. Full suite 1,410 tests, 1,359 passed, 0 failed, 51 skipped; tsc, build and diff check clean. Checked in a browser preview with synthetic data (phone and desktop): bulk submit, approve, reject with reason, correct and resubmit. |
| Open | Paper-setter accounts (Q117 / D-08 / C-18 / Q115); submitting papers to ELTNOY (F-5 for papers); recording the decision in the policy register; `migrate` on deploy. |

## Question Bank stage 2 (2026-11-29, on `eltnoy-integration`)

Bulk add, Excel / CSV import with a template, problem reports and import history. Approval stays with ELTNOY (stage 1 rule): imported questions are saved as drafts or submitted for ELTNOY review, never approved.

| Part | What it does |
|---|---|
| Shared rules (`src/utils/questionImport.ts`, also copied into the Docker runtime image) | One format for all three sources: column names, CSV reading (quotes, line breaks in cells, BOM), per-row checks with the same limits as adding one question, answer normalisation (`b` → `B`, `a, c` → `A,C`, `TRUE` → `true`), type names (`mcq`, `Single choice`, `Multiple choice`, `True/False`, …), duplicates inside the file (case and spacing ignored), at most 500 questions per file. The screen and the server use the same code. |
| Migration (additive, in `instituteWorkspaceMigration.sql`; needs `migrate`) | New append-only `institute_question_imports` (source csv, xlsx or bulk_add; file name; imported or failed; row counts; up to 200 stored problems as row, column and message only; submitted flag; consistency CHECK). `institute_questions` gains nullable `import_id` (foreign key; the API cannot change it). Grants: imports SELECT, INSERT only (84 tables in the manifest). |
| Routes (Institute only, strict queries, tenant-scoped) | `POST /api/center/questions/import?mode=check|save&source=csv|xlsx|bulk_add[&fileName][&submit=1]` with the file as the body (CSV or `.xlsx`, 5 MB, its own body parser; Excel goes through the existing hardened workbook reader, sheet "Questions"). `check` never writes. `save` imports every row or none: with problems it records a refused attempt (422, audited); otherwise one transaction under a per-Institute lock re-checks duplicates against the bank, writes the import, the questions and their history, and one audit event `workspace_question.imported` (counts only). `GET /api/center/questions/import-template` (Excel: column names and an Instructions sheet, no questions), `GET /api/center/questions/imports` (paged history with where the questions stand now), `GET /api/center/questions/imports/:id` (problem list for the report). The search source filter adds "Imported or bulk added". |
| Screens | Action cards Bulk add and Import Excel / CSV; tab Import history. Import: templates (Excel and CSV), column guide, choose file, check, problems by row and column with a downloadable report (formula-safe CSV), then import with an optional "submit for ELTNOY review". Bulk add: common subject, topic, type, difficulty and marks, up to 25 question cards, check first (problems shown on the card), then add. History: source, file, imported or refused, current status counts, problem report for refused attempts. The Questions tab stays mounted so the counts stay current. |
| Tests | Shared rules (CSV, columns, every field rule, aliases, duplicates, template, formula safety, bulk round-trip). Server: strict query, file type, UTF-8, check writes nothing, bank duplicates scoped to the Institute, refused attempt recorded and audited, all-or-nothing save under the lock with history and one audit event, 409 when the bank changed, Excel rows and rich text, template, history paging and isolation, route order. PostgreSQL (disposable, as `eltnoy_app`): 45/45, including append-only history, the consistency CHECK, the import link, and the same duplicate rule in SQL and on screen. Full suite 1,428 tests, 1,376 passed, 0 failed, 52 skipped; tsc, build and diff check clean. Checked in a browser preview with synthetic data (phone and desktop): import with problems, corrected import, bulk add, refused save, history and report. |
| Limits | Old `.xls` files are not read (save as `.xlsx` or CSV). Images in questions are not supported. Duplicate detection compares text only (case and spacing aside) and is per Institute; a question added one at a time at the same moment as an import is not blocked by the import lock. Recent activity lists one "Created" entry per imported question. |

## Question Bank stage 3 (2026-11-29, on `eltnoy-integration`)

Question sets: named groups of the Institute's questions that ELTNOY has approved, to build papers from in stage 4.

| Part | What it does |
|---|---|
| Migration (additive, in `instituteWorkspaceMigration.sql`; needs `migrate`) | New `institute_question_sets` (name unique per Institute ignoring case and spaces, description, active or archived, version) and `institute_question_set_items` (position, added, removed). Composite foreign keys keep a set and its questions in one Institute (new unique index on `institute_questions(id, institute_id)`). A trigger admits a question only while it is approved and the set is active, and freezes archived sets. Removing a question stamps `removed_at`; adding it again clears it (the API role has no DELETE, which stays reserved for the claims table). Grants: column UPDATE only (86 tables in the manifest). |
| Routes (Institute only, strict, tenant-scoped, writes audited) | `GET /api/center/question-sets` (search, active / archived / all, paged; counts, usable questions, marks, difficulty mix, subjects), `POST /api/center/question-sets`, `GET /api/center/question-sets/:id` (questions without answers), `PATCH /:id` (rename, compare-and-set), `POST /:id/status` (archive or restore, compare-and-set), `POST /:id/questions` (approved questions only, all or nothing, already-present ones skipped and reported, 500 per set, under the set lock with the chosen questions share-locked), `POST /:id/questions/remove`. The question detail lists the sets that hold it; the question counts include active sets. Audit events carry counts and statuses only, never set names. |
| Screens | Action card Create question set; tab Question sets (cards with the mix line, search, status filter, create form); set detail (rename, add approved questions through a search picker, remove with confirmation, archive and restore, figures for usable questions, marks and difficulty; questions archived after joining are listed as not usable). Questions tab: "Add to question set" in the bulk bar when every selected question is approved. Question drawer: which sets hold the question. Workflow step 3 is live. |
| Tests | Server: own sets only, filters and paging, create, rename and archive audited, duplicate names, approved-only and all-or-nothing adds, foreign questions, set lock, cap, soft removal, archived sets frozen, no DELETE anywhere. PostgreSQL (disposable, as `eltnoy_app`): 46/46, including the trigger, per-Institute names, cross-Institute refusal, re-adding after removal, archived sets and compare-and-set. Screens: helpers, sets tab, detail, add-to-set. Full suite 1,436 tests, 1,383 passed, 0 failed, 53 skipped; tsc, build and diff check clean. Browser preview with synthetic data (phone and desktop): create, add via picker and bulk bar, drawer, remove, archive, restore, duplicate name. |
| Limits | A set lists questions in the order they were added (no reordering yet). Papers are not built from sets until stage 4. |

## Question Bank stage 4 (2026-11-29, on `eltnoy-integration`)

Section-based paper builder: papers planned in sections that draw from question sets, generated as immutable versions. The earlier simple paper blueprints and the tender papers are unchanged (blueprints are kept under "Earlier paper blueprints" in the Papers tab). Submitting papers to ELTNOY is still not available (F-5 for papers).

| Part | What it does |
|---|---|
| Migration (additive, in `instituteWorkspaceMigration.sql`; needs `migrate`) | New `institute_section_papers` (the plan: title, optional examination, duration, instructions, 1 to 10 sections, draft or final, version) and `institute_section_paper_builds` (immutable versions: build number, plan version, seed, rules, question snapshot, answer key in its own column, totals). A trigger lets a build change only once, from draft to final, and refuses deletes for every role; one final build per paper; composite foreign key keeps builds inside the Institute. Grants: column UPDATE only (88 tables in the manifest). |
| Section rules (`sectionPaperSchema`, `selectSectionQuestions`) | Each section names one of the Institute's active question sets and takes either a number of questions at random or all of them, optionally by difficulty, optionally with fixed marks (and negative marks) per question in steps of 0.25. Section names are unique; at most 500 questions. Selection is reproducible for a seed, uses only approved questions still in active sets, and never uses a question twice in one paper (a question can sit in several sets). |
| Routes (Institute only, strict, tenant-scoped, writes audited) | `GET/POST /api/center/papers`, `GET/PATCH /api/center/papers/:id` (edit while draft, compare-and-set), `POST /:id/builds` (under the paper lock, against the plan version on screen; optional seed and expected total marks), `GET /:id/builds/:buildId` (no answers), `GET /:id/builds/:buildId/answer-key` (each reading audited, not cached), `POST /:id/builds/:buildId/finalize` (build and paper become final together). Question detail lists the section papers that use a question; the Papers count includes them. Audit events carry counts, build numbers and versions only. |
| Screens | Papers tab: list with draft / final filter and search, "Build question paper"; builder with sections (set, difficulty, random count or all, marks each, negative each), live availability warnings and planned totals; paper view with the plan, generate (seed, expected marks), versions, preview by section without answers, answer key on request with a note that it is recorded, finalize with confirmation, final banner. If there are no question sets yet, the builder says to create one first. Workflow step 4 is live. |
| Tests | Server: selection (own set, seed reproducibility, no repeats across overlapping sets, difficulty, "all", shortfalls), strict plans, active and own sets, own examination, compare-and-set, locked build against the current plan, snapshot without answers and with marks override, marks mismatch, audited answer key, finalize together, double finalize, scoping. PostgreSQL (disposable, as `eltnoy_app`): 47/47, including the pool query, immutability, one final build, no deletes, isolation. Screens and helpers. Full suite 1,448 tests, 1,394 passed, 0 failed, 54 skipped; tsc, build and diff check clean. Browser preview with synthetic data (phone and desktop): no-sets guidance, builder with a shortfall warning, generate with a wrong expected total then a correct one, preview, answer key, finalize. |
| Limits | No printable or downloadable paper yet; no reordering of questions inside a version; an Institute with more than 50 active question sets sees the first 50 in the builder. |

## Audit integration points (P1-8)

The audit trail (A-11) is on branch `audit-log`. It is **not** copied here. At integration, each of these actions must write an audit event **in the same transaction**: move the single statement into a transaction and call `recordAuditEvent`.

**Super Admin (`server/instituteWorkspaceAdmin.ts`, `WORKSPACE_AUDIT_POINTS`):**

| Event | Written by |
|---|---|
| `workspace_exam.approved`, `workspace_exam.changes_requested`, `workspace_exam.published` | `POST /api/admin/institute-workspace/exams/:id/decision` |
| `workspace_results.approved`, `workspace_results.published`, `workspace_results.returned` | `POST /api/admin/institute-workspace/exams/:id/results/decision` |
| `workspace_admit_cards.released`, `workspace_admit_cards.revoked` | `POST /api/admin/institute-workspace/exams/:id/admit-cards/decision` |

**Institute (`server/instituteWorkspace.ts`):**

| Area | Actions that need an event |
|---|---|
| Exams | Created; status changed (submitted, back to draft, cancelled, archived) |
| Results | Written or corrected; marked ready for review |
| Admit cards | Draft cards generated (with count) |
| Applications | Created; reviewed (verify, request correction, flag, reject) |
| Refunds | Requested; withdrawn |
| Questions | Created; moderated (sent for review, approved, rejected, archived) |
| Paper blueprints | Locked |
| CBT | Incident reviewed |
| Attendance | Marked |
| Interviews | Scheduled; cancelled (with reason); rescheduled (with reason, old and new slot); scorecard submitted |
| Training | Course created; learner enrolled; session scheduled (and certificate issued, once certificates exist) |
| Branches | Created; updated |

## Overlapping files (shared with `audit-log`) changed in this work

| File | Change | Reason |
|---|---|---|
| `server/index.ts` | Import and mount `createInstituteWorkspaceRouter()` and `createInstituteWorkspaceAdminRouter()` | The Workspace routes and the Super Admin routes (D-02) |
| `server/surface.ts` | The Workspace route policy: 52 `institution(...)` entries (2 for interview cancel and reschedule) and 5 `superAdmin(...)` entries | Every mounted route needs a policy entry |
| `server/databaseGrantsMigration.sql` | Workspace rows only: the `institute_settings` row is removed (table removed). 5 approval and publication columns kept, now commented as assigned only by the Super Admin routes. `institute_training_enrollments` loses its UPDATE on `certificate_code`, `issued_at` (certificates refused). `institute_exam_results` gains UPDATE on `candidate_name` (name corrections); `institute_support_tickets` loses its UPDATE (tickets refused). `institute_interviews` gains UPDATE on `status`, `scheduled_date`, `start_time`, `end_time`, `panel_name`, `panelist_names`, `updated_at` (cancel, reschedule); new row `institute_interview_changes` SELECT, INSERT only (append-only history). | Least privilege |
| `server/adminAuthorization.test.ts` | 5 matrix entries | The route registry test requires every admin route |
| `server/surfaceWiring.test.ts` | Router count 9 → 11 | Two mounted routers (Workspace and Super Admin review) |
| `server/databaseGrants.test.ts` | Table count 77 | The 25 Workspace tables |
| `server/migrate.ts`, `server/migrate.test.ts` | `instituteWorkspaceMigration.sql` runs just before `databaseGrantsMigration.sql` | Grants must run last |
| `server/databaseGrants.postgres.integration.test.ts` | `WORKSPACE_TABLES` list (25), manifest expectation, three Workspace tests | P1-7. At integration, keep both the `audit-log` additions (`AUDIT_TABLE`, `MERIT_TABLE`, audit, merit and MFA tests) and these. |
| `src/components/RolePortal.tsx` | One tab (`institute-reviews`) added to the type, the list and the render | Super Admin review screen |
| `src/utils/adminPermissions.ts`, `.test.ts` | `institute-reviews` is Super Admin only | Same |

### Integration readiness with `audit-log` (checked 2026-11-28, read-only)

- **Branches:** `vps-deploy` = `1dd6145` (the base of this uncommitted work); `audit-log` = `fd5df7f`, one commit on top of `1dd6145`. Merge base `1dd6145`, so both sides start from the same commit.
- **Shared files (both sides change them):** `server/index.ts`, `server/surface.ts`, `server/databaseGrantsMigration.sql`, `server/databaseGrants.test.ts`, `server/databaseGrants.postgres.integration.test.ts`, `server/migrate.ts`, `server/migrate.test.ts`, `server/surfaceWiring.test.ts`, `server/adminAuthorization.test.ts`, `src/components/RolePortal.tsx`, `src/utils/adminPermissions.ts`, `src/utils/adminPermissions.test.ts`, and `documentation/*.md`. `server/instituteWorkspaceMigration.sql` exists only here.
- **No name clashes:** `audit-log` adds the tables `audit_events` and `merit_list_snapshots`, the routes `/api/admin/audit-events` and `/api/admin/merit-lists/*`, and the tabs `audit-log`, `merit-lists`. None overlaps a Workspace table (25 `institute_*` tables, including `institute_interview_changes`), route or tab.

| File | Expected conflict | Resolution |
|---|---|---|
| `server/migrate.ts` | Both insert migrations before `databaseGrantsMigration.sql` | Order: … `studentEmailOtpMigration.sql`, `auditEventsMigration.sql`, `meritListMigration.sql`, `instituteWorkspaceMigration.sql`, `databaseGrantsMigration.sql` (grants last) |
| `server/migrate.test.ts` | Both change the same adjacency assertion | Keep `studentEmailOtp → auditEvents` (audit-log) and `instituteWorkspace → databaseGrants` (here), and add `meritList → instituteWorkspace`; the file list gets all three new files |
| `server/databaseGrants.test.ts` | Same line: 54 (audit-log) vs 77 (here) | **79** = 52 base + 2 audit-log + 25 Workspace |
| `server/databaseGrants.postgres.integration.test.ts` | Same manifest assertion line; both add constants and tests | `[...base, AUDIT_TABLE, MERIT_TABLE, ...WORKSPACE_TABLES]`, message "… + audit_events + merit_list_snapshots + 25 Institute Workspace tables"; keep all tests from both sides. Audit-log's version also fixes the stale `AUTH C1.8` MFA test that fails here. |
| `server/databaseGrantsMigration.sql` | Rows added in different places | Keep both blocks; no table appears twice |
| `server/surfaceWiring.test.ts` | Same line: 11 vs 11 (git merged it silently as 11) | **13** mounted routers (base 9 + 2 + 2) — confirmed on `eltnoy-integration` |
| `server/surface.ts`, `server/index.ts` | Adjacent additions (imports, mounts, policy entries); `audit-log` also wraps existing routes in audited transactions | Keep both; no Workspace route is in `audit-log` |
| `server/adminAuthorization.test.ts` | Both add admin route entries; `audit-log` adds audit capture to the test harness | Keep both |
| `src/components/RolePortal.tsx`, `src/utils/adminPermissions.ts`, `.test.ts` | Same tab type, list and hidden-tab assertion | Union: `audit-log`, `merit-lists`, `institute-reviews`; hidden list keeps all |
| `documentation/*.md` | **Resolved in step 2** (copies moved aside; `audit-log`'s versions will be used). Were untracked here, committed on `audit-log`. `BACKLOG`, `IMPLEMENTATION_TRACKER`, `INTEGRATION_READINESS`, `MERIT_LIST_GAP_ANALYSIS` are identical; `audit-log`'s `CLIENT_DECISIONS.md` is **newer** (records D-01/D-02); `PROJECT_AUDIT.md` differs by a trailing blank line | Keep the `audit-log` versions. The untracked copies here block a checkout or merge of `audit-log` ("untracked working tree files would be overwritten"), so they must be moved aside first. `WORKSPACE_STATUS.md` exists only here: keep it. |

**Safe integration sequence (not performed; needs approval at each step):**
1. ~~Decide on `InstituteZonePage.tsx` and keep `.claude/` out of every commit.~~ **Done 2026-11-28:** the page was moved to the backup folder; `.claude/launch.json` is ignored locally.
2. ~~Move the 6 untracked `documentation/*.md` copies out of the checkout.~~ **Done 2026-11-28:** re-checked first: 4 were identical to `audit-log`; the working copy of `CLIENT_DECISIONS.md` only had the superseded undecided F-4 line, and `PROJECT_AUDIT.md` only a trailing blank line. Each was copied to `../eltnoy-workspace-backup-2026-11-27/documentation-untracked-2026-11-28/`, verified byte for byte, then removed. No untracked path in the checkout now exists on `audit-log`, and the untracked files are exactly the 19 Workspace files plus this document. `npm test` afterwards: 1,252 tests, 0 failed.
3. ~~Create `institute-workspace`~~ **Done:** `b7efeda`, 33 files, explicit staging, full checks passed.
4. ~~Integration branch~~ **Done:** `eltnoy-integration` (`72e0db9`, `7b14e50`); see "Integration result".
5. ~~Full checks on the integration branch~~ **Done:** 79 tables, 13 routers, `AUTH C1.8` passes, PostgreSQL 39/39.
6. Wire the Workspace audit events (section above) into `audit-log`'s `runAuditedTransaction`/`recordAuditEvent`, with tests, before any deployment.
7. Only then: review, PR into `vps-deploy`, and a deployment per the runbook.

**Risk: moderate.** The conflicts are mechanical and well understood (counts, ordering, lists), and there are no schema, route or tab name clashes. The real work is step 6: the Workspace writes no audit events today.

### Integration result (step 4, 2026-11-28)

| Step | Commit | Result |
|---|---|---|
| Branch `eltnoy-integration` from `vps-deploy` | `1dd6145` | |
| Merge `audit-log` (`--no-ff`) | `72e0db9` | No conflicts (tree identical to `audit-log`). `npm test` 1,240 / 0 failed; PostgreSQL 36/36 (the `AUTH C1.8` MFA test passes with `audit-log`'s fix); tsc, build pass. |
| Merge `institute-workspace` (`--no-ff`) | `7b14e50` | 11 files conflicted, all expected; resolved by combining both sides (table above). One **policy conflict** surfaced: `audit-log`'s A-12 test refused the Workspace route `GET /api/center/staff/audit` (Institute read of staff audit events). With approval it was **removed** (no screen or test used it; C-03 open). |
| Final checks | | `npm test` 1,303 tests: 1,257 passed, **0 failed**, 46 skipped; focused Workspace + Super Admin + audit + merit tests 90/90; PostgreSQL **39/39** (79-table catalog, MFA, `audit_events`, `merit_list_snapshots`, 3 Workspace tests); tsc, build, `git diff --check` pass. |

Verified on the merged branch: the audit, merit-list, Workspace and Workspace review routers are mounted (13 router layers in total); migrations end `studentEmailOtp → auditEvents → meritList → instituteWorkspace → databaseGrants`; 79 tables in the manifest, the unit test and the PostgreSQL catalog; `institute_interview_changes` and `audit_events` are SELECT, INSERT only; every `AUTH C1.8` test is byte-identical to `audit-log`'s; `documentation/` now holds `audit-log`'s versions (including the D-01/D-02 record) plus this file.

### Workspace audit events (implemented 2026-11-28, as proposed)

Built on `audit-log`'s writer (`server/audit.ts`): each action gets an `AUDIT_CONTRACTS` entry (category, resource type, retention, allow-listed metadata); each write moves into `runAuditedTransaction(pool, …)` and calls `recordAuditEvent(client, …)` with `auditActor(request)`, `organizationId` = the Institute and `resourceId` = the record id, so the event commits or rolls back with the action. Metadata carries codes, counts, statuses and reasons only: never names, contact details, named scores or question content (the writer also refuses keys such as `answer`, `email`, `mobile`).

| Action | Category / retention | Metadata (allow-list) |
|---|---|---|
| `workspace_exam.created`, `workspace_exam.status_changed` | exam / governance | `exam_code`, `previous_status`, `new_status`, `reason_text` |
| `workspace_exam.approved`, `.changes_requested`, `.published` (Super Admin) | publishing / governance | `exam_code`, `reason_text` |
| `workspace_results.written`, `.marked_ready` | exam / governance | `exam_code`, `roll_number`, `version`, `corrected` |
| `workspace_results.approved`, `.published`, `.returned` (Super Admin) | publishing / governance | `exam_code`, `row_count` |
| `workspace_admit_cards.generated` | exam / governance | `exam_code`, `row_count` |
| `workspace_admit_cards.released`, `.revoked` (Super Admin) | publishing / governance | `exam_code`, `row_count` |
| `workspace_application.created`, `.reviewed` | application, review / governance | `application_number`, `previous_status`, `new_status`, `reason_text` |
| `workspace_question.created`, `.moderated`; `workspace_paper.locked` | exam / governance | `previous_status`, `new_status`, `question_count`, `total_marks` |
| `workspace_attendance.marked` | exam / governance | `exam_code`, `status`, `reason_text` |
| `workspace_interview.scheduled`, `.cancelled`, `.rescheduled`; `workspace_scorecard.submitted` | review / governance | `scheduled_date`, `previous_date`, `new_date`, `reason_text` |
| `workspace_training.course_created`, `.learner_enrolled`, `.session_scheduled` | operations / operational | `module_count`, `session_date` |
| `workspace_cbt_incident.reviewed`; `workspace_refund.withdrawn` | review / governance; finance / financial | `review_status`, `reason_text` |
| Refusals worth recording (D-02 403s, `EXAM_NOT_APPROVED`, `RESULTS_CHANGED`) | as above, outcome `denied` | `reason_code`, via `recordRefusedAuditEvent` |

**Implementation:**
- 39 contracts added to `AUDIT_CONTRACTS` in `server/audit.ts` (prefix `workspace_`); `audit-log`'s registry tests check every one (name format, category and retention against the database CHECKs, no secret-looking keys).
- Super Admin (`server/instituteWorkspaceAdmin.ts`): exam decisions, result decisions and admit-card decisions each record their event in the decision's transaction, only when something changed; `EXAM_NOT_APPROVED` and `RESULTS_CHANGED` are recorded as `denied` through `recordRefusedAuditEvent` (own transaction; never changes the response).
- Institute (`server/instituteWorkspace.ts`): single-statement writes run through `auditedQuery` (one transaction, event only when a row was written); routes already in a transaction call `auditWorkspace`. D-02 refusals (exam approval or publication, result approval or publication, admit-card release) are recorded as `workspace_publication.refused`, `denied`, reason `publication_requires_super_admin`.
- Metadata keeps codes, counts, statuses, dates and reasons only: never candidate, learner or panelist names, contact details, scores or question content. Integer fields are included only when they really are integers.
- Training uses the `operational` retention class; refunds use `financial`; everything else `governance`.
- **Added afterwards (2026-11-28):** the 8 write routes outside the first table: `workspace_branch.created`/`.updated` (branch code and changed field names; never the coordinator's name or email), `workspace_app_form.created`/`.status_changed` (version, status, field count; never the form content), `workspace_admit_card_template.created` (photo and QR flags only), `workspace_paper.created` (question count, duration), `workspace_report.saved` (dataset, format), `workspace_refund.requested` (amount in paise, from the validated request; financial retention).
- **Coverage guard:** a test lists every Institute write route as audited or refused, so a new write route fails the suite until it is classified.

**Tests:** `server/instituteWorkspaceAdmin.test.ts` (every decision's event, no event when nothing changed, `EXAM_NOT_APPROVED` and `RESULTS_CHANGED` recorded as denied, a failing audit insert rolls the decision back); `server/instituteWorkspace.test.ts` (20 Institute actions write exactly one event for the Institute with the expected metadata and no names or contacts; D-02 refusals recorded as denied; nothing recorded when nothing changed; a failing audit insert rolls an attendance mark back; interview, scorecard and application-review events); disposable PostgreSQL (the real interview routes write `audit_events` rows as `eltnoy_app` for the Institute, with no names; the other Institute's refused attempts record nothing).

## Tests (2026-11-28, main checkout, dummy `DATABASE_URL`)

| Check | Result |
|---|---|
| `npm test` | 1,252 tests: 1,208 passed, **0 failed**, 44 skipped (the PostgreSQL tests are skipped outside the disposable runner) |
| Workspace route tests | 44 passed |
| Super Admin review route tests | 10 passed |
| `tsc --noEmit` | Passed |
| `vite build` | Passed |
| `git diff --check` | Clean |
| Disposable PostgreSQL | Final run: 37 tests, 36 passed, 1 failed: `AUTH C1.8` (an MFA grant probe on `admin_mfa_factors`; not a Workspace table, its manifest row is unchanged here, and `audit-log` carries the fix). All 3 Workspace PostgreSQL tests pass. |
| Grants, surface, admin matrix and migration unit tests | 145 passed |

## Client decisions still required

| Decision | Why it matters |
|---|---|
| Candidate access to published Institute results and admit cards | Publishing (D-02) has no candidate-visible effect until candidates can see the records; the existing candidate lookups read only ELTNOY's own tables. |
| Online CBT delivery | Whether candidates sit Institute exams on ELTNOY, how they reach them, and which proctoring data may be kept. |
| Training progress and certificates (R-12, R-13) | How progress and session attendance are recorded; how certificate IDs are verified. |
| Payments (F-6) | Provider or UPI process, GST on commission; until then fees are unpaid or waived and refunds can only be withdrawn. |
| Interview notifications | No email, SMS or portal notice exists for Institute interviews; changes are not communicated by the system. |
| Interview completion / no-show | No status marks an interview completed or missed; "held" is inferred from a scorecard. |
| Panelist identity | Panelists are free-text names; matching spellings is all the system can do without panelist records. |
| Report export (PERM-05), paper tender (F-5), staff roles (Q117–Q119), form builder (D-11), support channel (existing helpdesk vs Workspace tickets) | As in "Not done yet". |

## Remaining deployment steps (none performed)

1. Integration as above, including the Workspace audit events (A-11).
2. Security review of the integrated branch (route policy, grants, Institute host only for `institution(...)` routes, Admin host only for the Super Admin routes).
3. Production backup, then `migrate` per the runbook: `instituteWorkspaceMigration.sql` (25 tables, all new, so the unique indexes cannot meet existing duplicates) and the grants migration. **Done 2026-11-28.** The Create Examination wizard needs `migrate` again: it adds the `exam_config_json` column (additive, default `{}`) and new column grants.
4. Deploy, then smoke-check one synthetic Institute flow and one Super Admin review on the live hosts.
