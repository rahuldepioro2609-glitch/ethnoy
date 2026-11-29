# Institute websites (My Website) — architecture and deployment requirements

Status: implemented on `eltnoy-integration` (2026-11-30), uncommitted. Not deployed.

## How it works today (no infrastructure change)

- **One template, many websites.** `src/components/site/InstituteSite.tsx` is the only website template. A site is resolved
  from its username: `GET /api/public/sites/:username` returns that Institute's approved profile facts, its own published
  notices, examinations ELTNOY has published (`institute_exams.lifecycle_status IN ('published','registration_open','closed')`)
  and approved listings (`institute_forms.status = 'approved'`). Every content query is filtered by the resolved Institute.
- **Address:** `https://eltnoy.com/i/<username>` — a path on the existing public (Marketing) surface. It works with the
  current DNS, TLS certificates and nginx configuration because nginx already forwards every path of `eltnoy.com`.
- **Going live:** the Institute chooses a username and asks for activation; a Super Admin approves (or rejects with a
  reason). Username changes on a live site also need approval; the old address stays live meanwhile. A Super Admin can
  suspend and restore a site. A site is public only while it is `active`, its Institute account is approved and the
  Institute is not suspended.
- **Images** (logo, banner, gallery) use the private document store and the `INSTITUTION_DOCUMENT_UPLOADS` switch; they
  are served publicly only while the site is live. With uploads off, sites show initials and the ELTNOY gradient.

## Subdomains (`rosevalley.eltnoy.com`) — NOT configured; needs approval

The server pins exact hostnames (`server/surface.ts`, `PINNED_SURFACE_HOSTNAMES`) and `deploy/nginx/public.conf` rejects
every other name (`default_server` returns an error). Serving one subdomain per Institute needs all of:

1. **DNS:** a wildcard record `*.eltnoy.com` → the public server address (A/AAAA), at the DNS provider.
2. **TLS:** a wildcard certificate for `*.eltnoy.com`. Let's Encrypt issues wildcards only through the DNS-01 challenge,
   which needs API access to the DNS provider (credentials stored outside the repository) or manual TXT records every
   90 days.
3. **nginx:** a new server block `server_name ~^(?<site>[a-z0-9-]+)\.eltnoy\.com$;` on 8080/8443 that excludes the
   reserved names (`www`, `exam`, `institution`, and the list in `src/utils/instituteWebsite.ts`), uses the wildcard
   certificate, and forwards to the same app with the site name in a trusted header.
4. **Server:** a new "site" surface in `server/surface.ts` / `server/surfaceEnforcement.ts` that allows only the public
   site routes (`GET /api/public/sites/...`) on those hosts, plus the SPA route mapping the host to `/i/<site>`.
   Session cookies must stay host-only so no institute subdomain can read another surface's session.
5. **Tests:** `nginxSurfaceConfig.test.ts` and the surface policy tests updated for the new surface.

Until then the dashboard shows the `/i/<username>` address and says subdomains need ELTNOY set-up.

## Not public yet (shown honestly)

- **Online applications for institute examinations:** there is no candidate application flow for Institute examinations;
  the site lists them with dates and tells candidates that the Institute handles applications. Listings with an external
  link show "Apply online".
- **Training / courses:** no public training catalogue exists; the site says so.
- **Admit cards and results:** link to the existing ELTNOY candidate portal (sign-in required).
