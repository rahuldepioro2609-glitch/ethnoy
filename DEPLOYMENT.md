# ELTNOY hostname deployment

## Architecture

ELTNOY uses one React/Vite frontend build and one TypeScript/Express application. Express serves the built `dist` directory and the `/api/*` routes. The frontend selects the appropriate portal based on the request hostname. PostgreSQL is configured with `DATABASE_URL`.

Use the same codebase, build artifact, Express service, and database for both public and Admin hostnames. This keeps the existing host-only session cookies and in-memory session registry in the same process; do not run a separate copy of the API for the Admin hostname.

## Hostnames

Configure these production values in the service environment:

```text
ELTNOY_MARKETING_HOSTNAME=eltnoy.com
ELTNOY_EXAM_HOSTNAME=exam.eltnoy.com
ELTNOY_INSTITUTION_HOSTNAME=institution.eltnoy.com
ELTNOY_ADMIN_HOSTNAME=admin.eltnoy.com
```

The Admin hostname is disclosed by `/api/surface-hostnames` only when the request is served on that hostname. The public website does not link to Admin sign-in. Direct visits to `admin.eltnoy.com` open the Admin sign-in route.

## Build and run

1. Configure the service environment, including `DATABASE_URL` and the hostname values above.
2. Build and start the existing service:

   ```sh
   npm ci
   npm run build
   npm start
   ```

3. If the deployment platform connects to the Node process over a container/network interface, set `HOST=0.0.0.0` and use the platform-provided `PORT`. The default `HOST=127.0.0.1` remains suitable when a reverse proxy runs on the same machine.
4. Configure the provider's custom domains or the reverse proxy so both `eltnoy.com` and `admin.eltnoy.com` reach this same service. Provision TLS certificates for both names.
5. If using a reverse proxy, have it set/overwrite `X-Forwarded-Host` with the validated incoming hostname. Do not trust a client-supplied forwarded host header.
6. Point the DNS records at the hosting provider's supplied target. Use its recommended A/AAAA or CNAME records; this repository does not identify a DNS or hosting provider.

Keep PostgreSQL private and use the same `DATABASE_URL` for the deployed application. Super Admin sign-in also requires `ADMIN_MFA_ENCRYPTION_KEY_FILE`, which must point to a mounted file containing the canonical Base64 encoding of a 32-byte key. Do not put key contents in this file, deployment documentation, or logs.

Apply the versioned database migrations in order with `npm run db:migrate` against the intended database before starting code that depends on them. The current institute module requires `001_admin_auth_and_approvals.sql`, `002_institute_approvals_wallet.sql`, and `003_institute_subscriptions.sql`; never point local rehearsals at production.

## Institute subscriptions

Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in the production secret store before enabling institute subscription checkout. Use the live Razorpay keys for production and test keys only in a test environment. The secret is used only by the API to create orders and confirm captured payments; never expose or log it. Razorpay Checkout is loaded from `https://checkout.razorpay.com/v1/checkout.js`.

The current plan prices are ₹3,000 / ₹5,000 / ₹10,000 before tax for 2 / 5 / 15 years. Checkout currently calculates GST at 18%; have the finance/tax owner confirm the applicable rate and invoice treatment before accepting live payments. The 15-year plan stores a 50% future-service discount entitlement; a separate future-services checkout must apply it. Domain records can be provisioned in `institute_domains` after domain onboarding; renewal is tracked at ₹900/year after the first-year expiry and is not included in the portal subscription.

## Institute approvals and wallet operations

Institute registration remains pending until Super Admin review. Supporting documents are private, limited to 5 MB, and checked for PDF/PNG/JPEG signatures; this does not provide malware scanning. Institute examination forms and notices become publicly eligible only after approval and publication through the central approval workflow. Pending, rejected, private, and financial records are not public content.

Razorpay order creation and server-side captured-payment verification are configured for institute subscriptions; subscription checkout does not use a client-trusted success response. There is no payment webhook, so an institute that closes checkout before verification can retry from Subscription & Usage. Wallet credits remain a separate manual workflow: an Admin must verify the exact reference and amount against a trusted transaction source; a different Super Admin must approve before a ledger credit is posted. Withdrawal approval is not a payout: the transfer must be completed externally, then a different Super Admin records its reference and verification source. Never treat a screenshot or institute-submitted reference alone as proof of payment.

The current session registry is process-local. Sessions expire server-side after seven days, but restarts clear all sessions and multiple application instances do not share sessions. Keep a single application instance until a shared server-side session store is implemented; do not rely on browser cookie expiration as the only server-side expiry.

## Local module validation

Use only a disposable local PostgreSQL database named `eltnoy_institute_test`. Apply migrations to it, then run:

```sh
ELTNOY_INSTITUTE_TEST_DATABASE_URL=postgresql://127.0.0.1:5432/eltnoy_institute_test npm run test:institute-approvals:postgres
```

The integration test rejects non-loopback hosts and database names other than `eltnoy_institute_test`. Also run `npm test`, `npm run lint`, and `npm run build`. Do not claim deployment readiness until the migration, PostgreSQL integration test, type check, and production build all pass in an environment that permits local database and package access.

Server-side authorization remains required for every Admin API; frontend route gating alone is not an API security boundary.
