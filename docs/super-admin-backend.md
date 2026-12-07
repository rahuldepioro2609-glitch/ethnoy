# Super Admin authentication and approvals

## Super Admin sign-in and local bootstrap

Super Admins are existing `official` accounts marked by `users.is_super_admin`. Password login returns a five-minute, HttpOnly MFA challenge; a six-digit TOTP is required before the regular session cookie is created. TOTP seeds are AES-256-GCM encrypted with the 32-byte canonical Base64 key referenced by `ADMIN_MFA_ENCRYPTION_KEY_FILE`. The API fails closed if the key is missing or cannot decrypt the user's factor.

The package command `npm run admin-mfa:bootstrap-local -- <existing-official-email>` is restricted to `NODE_ENV=development`, `DEPLOYMENT_MODE=development`, and loopback PostgreSQL at `127.0.0.1:5432/eltnoy` (or another loopback name on that same port/database). It requires typing the exact existing Official email, only bootstraps when no other Super Admin exists, requires the existing local MFA key, and emits one short-lived enrollment ticket to that local terminal. It does not create users or generate encryption keys. Do not run this command against production.

After an authenticated Super Admin exists, an enrollment ticket for another existing Super Admin is issued with:

```http
POST /api/admin/mfa/enrolment-tickets
Content-Type: application/json
Cookie: eltnoy_session=...

{"userId":"<other-super-admin-user-id>"}
```

The recipient uses `POST /api/auth/mfa/enrol/start` with `{ "ticket": "..." }`, scans the returned `otpauthUri`, then posts `{ "code": "123456" }` to `/api/auth/mfa/enrol/confirm`. The enrollment ticket is one use and expires after 30 minutes; the start response contains the secret and must be treated as sensitive. Login uses `POST /api/auth/login` with `{ "role":"official", "email":"...", "password":"..." }`, followed by `/api/auth/mfa/verify` with the code. The challenge token is only in an HttpOnly cookie.

## Approval API

Authenticated institute accounts submit their own center-owned content; candidates can submit only application references belonging to their own user; Official accounts can submit portal notices. `sourceRecordId` is rejected by the generic submit endpoint and is attached only by validated server adapters.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/approvals` | Candidate, Institute, or Official according to module | Submit a validated new item; JSON `{module,payload}` |
| `POST /api/approvals/drafts` | Candidate, Institute, or Official according to module | Save a validated draft; JSON `{module,payload}` |
| `POST /api/approvals/:id/submit` | Draft owner | Move a saved draft through submitted to pending review |
| `GET /api/approvals/mine` | Signed-in user | List only that user's own items |
| `GET /api/approvals/notifications` | Signed-in user | Read only notifications addressed to that user |
| `PATCH /api/approvals/notifications/:id/read` | Notification recipient | Mark that user's notification read |
| `POST /api/approvals/:id/versions` | Owning submitter | Submit a replacement version for review |
| `GET /api/approvals/:id/history` | Owner or Super Admin | Read append-only status history |
| `GET /api/admin/approvals?status=&module=` | Super Admin | Review queue |
| `POST /api/admin/approvals/:id/review` | Super Admin | `{status,comment}`; status is `under_review`, `approved`, `rejected`, or `changes_requested`; rejection/change requests require a reason |
| `POST /api/admin/approvals/:id/publish` | Super Admin | Publish the approved current version |
| `GET /api/public/approved-content/:module` | Public | Field-projected content for public-safe modules only |

The approved public-safe module endpoint currently exposes `exam_forms`, `latest_updates`, and `mock_tests`. Candidate records, result records, admit cards, wallet requests, institution documents, and other sensitive modules are not exposed by that endpoint. Institute exam forms and portal notices are bridged to their existing public endpoints; legacy approved/published rows remain visible while new linked submissions require central approval.

## Institute approvals and wallet

Institute registration, profile changes, examination forms, supporting documents, credit requests, and withdrawals use the existing central approval records. Rejection and change requests require a review reason. Private operational actions (verification, suspension, payment verification, and payouts) are audited separately and are never publishable.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/center/register` | Public registration | Create a pending institute registration and short-lived document-submission session |
| `POST /api/center/resubmit` | Public registration | Correct a rejected or change-requested registration |
| `GET /api/admin/institutes` | Super Admin | List institutes and registration status |
| `GET /api/admin/institute-management` | Super Admin | Load institute forms, profile changes, withdrawals, and wallet balances |
| `GET /api/institution-document-submission/admin/cycles` | Super Admin | Review pending registration cycles and missing document categories |
| `GET/POST/PUT /api/center/documents...` | Owning active institute or limited submission session | Upload private PDF/PNG/JPEG document versions; each version enters central review |
| `GET /api/admin/institution-documents...` | Super Admin | List and access private document versions |
| `POST /api/center/wallet/credit-requests` | Active institute | Submit a credit request with a payment reference; this does not change the balance |
| `GET /api/center/wallet/ledger` | Owning active institute | Filter and page through its wallet ledger |
| `GET /api/center/wallet/statement.csv` | Owning active institute | Export matching statement rows (maximum 10,000 per export) |
| `GET /api/admin/institute-wallet/ledger` | Super Admin | Filter and page through the full institute wallet ledger |
| `GET /api/admin/institute-wallet/statement.csv` | Super Admin | Export matching institute ledger rows (maximum 10,000 per export) |
| `POST /api/admin/approvals/:id/verify-payment` | Super Admin | Record a manual trusted-source verification for an exact credit request |
| `PATCH /api/admin/institute-withdrawals/:id` | Super Admin other than the withdrawal approver | Record a payout only after its transfer is independently verified |
| `POST /api/admin/institute-verifications/:id/:decision` | Super Admin | Verify/reject institutional documents or suspend/restore an institute account |

No payment gateway or webhook is currently connected. Wallet credits require one Super Admin to record the trusted-source verification and another Super Admin to approve the central request; only then is the credit posted. Withdrawal approval authorizes a request but does not indicate payment. A different Super Admin must record the payout and trusted-source reference. Wallet ledger rows, verification evidence, document versions, and approval/access histories are append-only.

## Migration and validation

`npm run db:migrate` applies the base schema and then sorted, transaction-tracked SQL files from `server/migrations/`.

`001_admin_auth_and_approvals.sql` adds Super Admin flags, encrypted MFA factors/challenges/enrollment tickets, versioned approval records, notifications, and database lifecycle guards. `002_institute_approvals_wallet.sql` adds institute account status, private document versions, trusted-source wallet verification evidence, ledger idempotency and immutability protections, and migrates pending legacy forms/profile/withdrawal records into the central queue.

Run the PostgreSQL integration test only against a disposable local database named `eltnoy_institute_test`, after applying migrations there:

```sh
ELTNOY_INSTITUTE_TEST_DATABASE_URL=postgresql://127.0.0.1:5432/eltnoy_institute_test npm run test:institute-approvals:postgres
```

The test rejects non-loopback hosts and any database name other than `eltnoy_institute_test`. Do not point it at production or shared staging data. Source tests are not a substitute for this migration and database integration rehearsal.
