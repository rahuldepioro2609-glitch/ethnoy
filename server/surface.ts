// P1-A: pure surface-isolation policy (specification P1 Surface Isolation v1.4).
//
// This module only DESCRIBES policy. It has no side effects, reads no environment, mounts no
// middleware and is not imported by the application. P1-B will wire it into Express after the
// trusted proxy peer and the original-host header have been verified.
//
// Surfaces and hostnames are pinned and matched exactly (no suffix or wildcard matching). Nothing
// here trusts Host, X-Forwarded-Host or any other client header: callers pass the already-trusted
// original-host value (P1-B) and the surface derived from the local listener port.
//
// Route matching mirrors Express 4 defaults (case-insensitive, one optional trailing slash, raw
// percent-encoded path, HEAD handled by GET routes). Where Express would route an unusual spelling,
// this matcher either selects the same route or rejects the path as malformed; it never selects a
// different route. Every unmatched request fails closed.

export const SURFACES = ['marketing', 'exam', 'institution', 'admin'] as const;
export type Surface = (typeof SURFACES)[number];

/**
 * Pinned production hostnames (P1 v1.4 §2). The public site (eltnoy.com) serves Students and
 * Institutes only. Admin and Staff access is private and lives on the separate eltnoy.in domain
 * (owner decision 2026-11-21): a different registrable domain from the public site, reachable only over
 * WireGuard with split-horizon DNS, never published in public DNS or linked from the public surfaces.
 */
export const PINNED_SURFACE_HOSTNAMES: Readonly<Record<Surface, string>> = Object.freeze({
  marketing: 'eltnoy.com',
  exam: 'exam.eltnoy.com',
  institution: 'institution.eltnoy.com',
  admin: 'admin.eltnoy.in',
});

/** Registrable production domains. Staging, development and internal testing must use neither. */
export const PRODUCTION_DOMAINS = Object.freeze(['eltnoy.com', 'eltnoy.in'] as const);

/** True for a production domain or any subdomain of one (case-insensitive). */
export function isProductionDomainHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return PRODUCTION_DOMAINS.some((domain) => lower === domain || lower.endsWith(`.${domain}`));
}

export type SurfaceHostnames = Readonly<Record<Surface, string>>;

export function isSurface(value: unknown): value is Surface {
  return typeof value === 'string' && (SURFACES as readonly string[]).includes(value);
}

/** Surfaces served to the public internet. The Admin surface is private (WireGuard-only ingress). */
export const PUBLIC_SURFACES = Object.freeze(['marketing', 'exam', 'institution'] as const satisfies readonly Surface[]);

/**
 * Hostnames a surface may tell the browser (GET /api/surface-hostnames). Public surfaces disclose only
 * the public hostnames, so the public site never learns or links the private Admin hostname; the Admin
 * surface may disclose all four (public hostnames are public).
 */
export function disclosedSurfaceHostnames(surface: Surface, hostnames: SurfaceHostnames): Readonly<Partial<Record<Surface, string>>> {
  const visible: readonly Surface[] = surface === 'admin' ? SURFACES : PUBLIC_SURFACES;
  return Object.freeze(Object.fromEntries(visible.map((name) => [name, hostnames[name]])) as Partial<Record<Surface, string>>);
}

// ---------------------------------------------------------------------------
// Original host: parsing and exact validation
// ---------------------------------------------------------------------------

export type HostParseResult =
  | { ok: true; hostname: string }
  | { ok: false; reason: 'missing' | 'empty' | 'multiple_values' | 'port_not_allowed' | 'malformed' };

const HOSTNAME_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Parses the original-host value that the trusted proxy copies from the client request
 * (X-ELTNOY-Original-Host, set from $http_host). Rejects missing, empty, comma-separated,
 * port-qualified, bracketed/IPv6, userinfo, path, whitespace and otherwise malformed values.
 * Case is normalised; nothing else is.
 */
export function parseOriginalHost(raw: unknown): HostParseResult {
  if (raw === undefined || raw === null) return { ok: false, reason: 'missing' };
  if (Array.isArray(raw)) return { ok: false, reason: 'multiple_values' };
  if (typeof raw !== 'string') return { ok: false, reason: 'malformed' };
  if (raw.length === 0) return { ok: false, reason: 'empty' };
  if (raw.includes(',')) return { ok: false, reason: 'multiple_values' };
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return { ok: false, reason: 'malformed' };
  if (raw.includes('[') || raw.includes(']') || raw.includes('@') || raw.includes('/') || raw.includes('\\')) {
    return { ok: false, reason: 'malformed' };
  }
  if (raw.includes(':')) return { ok: false, reason: 'port_not_allowed' };
  const hostname = raw.toLowerCase();
  if (hostname.length > 253 || hostname.startsWith('.') || hostname.endsWith('.')) return { ok: false, reason: 'malformed' };
  const labels = hostname.split('.');
  if (labels.length < 2 || !labels.every((label) => HOSTNAME_LABEL.test(label))) return { ok: false, reason: 'malformed' };
  return { ok: true, hostname };
}

/** Exact (case-normalised) hostname → surface. Unknown hostnames return null (fail closed). */
export function surfaceForHostname(hostname: string, hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES): Surface | null {
  const parsed = parseOriginalHost(hostname);
  if (!parsed.ok) return null;
  for (const surface of SURFACES) {
    if (hostnames[surface] === parsed.hostname) return surface;
  }
  return null;
}

/**
 * True only when the trusted original-host value names exactly the hostname configured for the
 * surface of the receiving listener (P1-B derives that surface from the local port).
 */
export function isOriginalHostValidForSurface(raw: unknown, surface: Surface, hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES): boolean {
  if (!isSurface(surface)) return false;
  const parsed = parseOriginalHost(raw);
  return parsed.ok && hostnames[surface] === parsed.hostname;
}

/** Configuration check for P1-B: every surface has a distinct, valid, exact hostname. */
export function validateSurfaceHostnames(candidate: unknown): string[] {
  const errors: string[] = [];
  if (typeof candidate !== 'object' || candidate === null) return ['surface hostname configuration must be an object'];
  const record = candidate as Record<string, unknown>;
  const seen = new Map<string, Surface>();
  for (const surface of SURFACES) {
    const value = record[surface];
    if (typeof value !== 'string' || value.length === 0) {
      errors.push(`${surface}: hostname is required`);
      continue;
    }
    if (value.includes('*')) {
      errors.push(`${surface}: wildcard hostnames are not allowed`);
      continue;
    }
    const parsed = parseOriginalHost(value);
    if (!parsed.ok) {
      errors.push(`${surface}: hostname is invalid (${parsed.reason})`);
      continue;
    }
    if (parsed.hostname !== value) errors.push(`${surface}: hostname must be lower-case`);
    const previous = seen.get(parsed.hostname);
    if (previous) errors.push(`${surface}: hostname duplicates ${previous}`);
    seen.set(parsed.hostname, surface);
  }
  for (const key of Object.keys(record)) {
    if (!isSurface(key)) errors.push(`unknown surface: ${key}`);
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Roles: sessions and login
// ---------------------------------------------------------------------------

export type PortalRole = 'candidate' | 'center' | 'official';

/** Session roles accepted on each surface. Super Admin is an Official with is_super_admin. */
export const SURFACE_SESSION_ROLES: Readonly<Record<Surface, readonly PortalRole[]>> = Object.freeze({
  marketing: Object.freeze([]),
  exam: Object.freeze(['candidate'] as const),
  institution: Object.freeze(['center'] as const),
  admin: Object.freeze(['official'] as const),
});

export interface SessionPrincipal {
  role: unknown;
  isSuperAdmin?: unknown;
}

function isPortalRole(value: unknown): value is PortalRole {
  return value === 'candidate' || value === 'center' || value === 'official';
}

/** A session is usable only on the surface its role belongs to. Unknown roles are denied. */
export function isSessionAllowedOnSurface(surface: Surface, principal: SessionPrincipal | null | undefined): boolean {
  if (!isSurface(surface) || !principal || !isPortalRole(principal.role)) return false;
  if (principal.isSuperAdmin === true && principal.role !== 'official') return false;
  return SURFACE_SESSION_ROLES[surface].includes(principal.role);
}

/**
 * Login role allowed on a surface, checked BEFORE any user lookup (P1-B). Super Admin logs in with
 * role 'official', so it is covered by the Admin row. Marketing accepts no login.
 */
export function isLoginRoleAllowedOnSurface(surface: Surface, role: unknown): boolean {
  return isSurface(surface) && isPortalRole(role) && SURFACE_SESSION_ROLES[surface].includes(role);
}

// ---------------------------------------------------------------------------
// Origin
// ---------------------------------------------------------------------------

export const STATE_CHANGING_METHODS = Object.freeze(['POST', 'PUT', 'PATCH', 'DELETE'] as const);

/**
 * Explicit missing-Origin policy: every state-changing request on every surface must carry an
 * Origin header. Browsers send Origin on same-origin fetch/XHR POST, PUT, PATCH and DELETE, so only
 * non-browser clients are affected. (Stricter than the pre-P1 rule, which allowed a missing Origin
 * when no session cookie was present; recorded for P1-B review.)
 */
export const MISSING_ORIGIN_POLICY = 'reject_state_changing_on_every_surface' as const;

export function expectedOrigin(surface: Surface, hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES): string {
  return `https://${hostnames[surface]}`;
}

export type OriginDecision =
  | { allowed: true; reason: 'not_state_changing' | 'exact_match' }
  | { allowed: false; reason: 'missing' | 'null' | 'multiple_values' | 'malformed' | 'cross_surface' | 'marketing_is_not_a_portal' | 'unknown_surface' };

/** Exact https origins for the given hostnames (production and staging). */
export function expectedOrigins(hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES): Readonly<Record<Surface, string>> {
  return Object.freeze(Object.fromEntries(SURFACES.map((surface) => [surface, expectedOrigin(surface, hostnames)])) as Record<Surface, string>);
}

export function evaluateOrigin(
  input: { surface: Surface; method: string; origin: unknown },
  hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES,
): OriginDecision {
  return evaluateOriginAgainst(input, expectedOrigins(hostnames));
}

/**
 * Origin check against an explicit expected-origin map. Production and staging use https origins
 * built from the validated hostnames; only development may configure another scheme or port.
 */
export function evaluateOriginAgainst(
  input: { surface: Surface; method: string; origin: unknown; allowMarketingExactOrigin?: boolean },
  origins: Readonly<Record<Surface, string>>,
): OriginDecision {
  if (!isSurface(input.surface)) return { allowed: false, reason: 'unknown_surface' };
  const method = typeof input.method === 'string' ? input.method.toUpperCase() : '';
  if (!(STATE_CHANGING_METHODS as readonly string[]).includes(method)) return { allowed: true, reason: 'not_state_changing' };
  const origin = input.origin;
  if (origin === undefined) return { allowed: false, reason: 'missing' };
  if (Array.isArray(origin)) return { allowed: false, reason: 'multiple_values' };
  if (typeof origin !== 'string' || origin.length === 0) return { allowed: false, reason: 'missing' };
  if (origin === 'null') return { allowed: false, reason: 'null' };
  if (origin.includes(',') || /\s/.test(origin)) return { allowed: false, reason: 'multiple_values' };
  if (input.surface === 'marketing' && !input.allowMarketingExactOrigin) return { allowed: false, reason: 'marketing_is_not_a_portal' };
  if (!/^https?:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(origin)) return { allowed: false, reason: 'malformed' };
  if (typeof origins[input.surface] === 'string' && origin === origins[input.surface]) return { allowed: true, reason: 'exact_match' };
  return { allowed: false, reason: 'cross_surface' };
}

// ---------------------------------------------------------------------------
// Listeners (D3) and trusted proxy peers
// ---------------------------------------------------------------------------

export const LISTENERS = ['public', 'admin'] as const;
export type ListenerName = (typeof LISTENERS)[number];

/** Which surfaces each Express listener may serve. The Admin surface has its own listener. */
export const LISTENER_SURFACES: Readonly<Record<ListenerName, readonly Surface[]>> = Object.freeze({
  public: Object.freeze(['marketing', 'exam', 'institution'] as const),
  admin: Object.freeze(['admin'] as const),
});

export function isListenerName(value: unknown): value is ListenerName {
  return typeof value === 'string' && (LISTENERS as readonly string[]).includes(value);
}

/**
 * The surface for a request: the trusted original host must name a surface that the receiving
 * listener serves. Returns null (fail closed) for an unknown listener, an invalid host or a host
 * that belongs to the other listener.
 */
export function surfaceForListenerAndHost(listener: unknown, rawOriginalHost: unknown, hostnames: SurfaceHostnames = PINNED_SURFACE_HOSTNAMES): Surface | null {
  if (!isListenerName(listener)) return null;
  const parsed = parseOriginalHost(rawOriginalHost);
  if (!parsed.ok) return null;
  const surface = surfaceForHostname(parsed.hostname, hostnames);
  return surface && LISTENER_SURFACES[listener].includes(surface) ? surface : null;
}

export interface PeerAddress {
  family: 4 | 6;
  address: string;
  value: bigint;
}

function ipv4ToBigInt(address: string): bigint | null {
  const parts = address.split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^(?:0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(part);
  }
  return value;
}

function ipv6ToBigInt(address: string): bigint | null {
  if (!/^[0-9a-f:.]+$/.test(address)) return null;
  let text = address;
  const lastColon = text.lastIndexOf(':');
  if (lastColon === -1) return null;
  const tail = text.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = ipv4ToBigInt(tail);
    if (v4 === null) return null;
    text = `${text.slice(0, lastColon + 1)}${((v4 >> 16n) & 0xffffn).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(`0x${group}`);
  }
  return value;
}

/**
 * Normalises a socket peer address. IPv4-mapped IPv6 in dotted form ("::ffff:a.b.c.d") becomes the
 * IPv4 address; zone indexes and anything that is not a plain IP literal are rejected.
 */
export function normalizePeerAddress(raw: unknown): PeerAddress | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 64 || raw.includes('%')) return null;
  const lower = raw.toLowerCase();
  const mapped = /^(?:::|(?:0{1,4}:){5})ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  const v4Text = mapped ? mapped[1] : lower;
  const v4 = ipv4ToBigInt(v4Text);
  if (v4 !== null && (mapped || !lower.includes(':'))) return { family: 4, address: v4Text, value: v4 };
  if (!lower.includes(':')) return null;
  const v6 = ipv6ToBigInt(lower);
  if (v6 === null) return null;
  // Any IPv4-mapped form (including hex "::ffff:ac1e:a") is the IPv4 address, as in proxy-addr.
  if ((v6 >> 32n) === 0xffffn) {
    const v4 = v6 & 0xffffffffn;
    const address = [24n, 16n, 8n, 0n].map((shift) => String((v4 >> shift) & 0xffn)).join('.');
    return { family: 4, address, value: v4 };
  }
  return { family: 6, address: lower, value: v6 };
}

/** True when an IPv6 value lies in the IPv4-mapped space ::ffff:0:0/96. */
function isIpv4MappedValue(value: bigint): boolean {
  return (value >> 32n) === 0xffffn;
}

/** True for the in-container loopback peer used by the health probe. */
export function isLoopbackPeer(peer: PeerAddress | null): boolean {
  return peer !== null && ((peer.family === 4 && peer.value === 0x7f000001n) || (peer.family === 6 && peer.value === 1n));
}

export interface ProxyRange {
  family: 4 | 6;
  network: bigint;
  prefix: number;
  /** Canonical "address/prefix" text, as given (lower-case). */
  text: string;
}

/**
 * Parses one trusted proxy range ("a.b.c.d/n", "a.b.c.d", "v6/n" or a v6 address). Rejects
 * prefix 0 (any address), host bits set below the prefix, zone indexes and malformed input.
 */
export function parseProxyRange(raw: unknown): ProxyRange | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().toLowerCase();
  if (text.length === 0 || text.length > 64 || text.includes('%')) return null;
  const [address, prefixText, extra] = text.split('/');
  if (extra !== undefined) return null;
  const isV4 = !address.includes(':');
  const value = isV4 ? ipv4ToBigInt(address) : ipv6ToBigInt(address);
  if (value === null) return null;
  const bits = isV4 ? 32 : 128;
  if (prefixText !== undefined && !/^(?:0|[1-9][0-9]{0,2})$/.test(prefixText)) return null;
  const prefix = prefixText === undefined ? bits : Number(prefixText);
  if (prefix < 1 || prefix > bits) return null;
  // L-2: IPv4-mapped IPv6 ranges (::ffff:0:0/96) are rejected. Peers are normalised to IPv4, so such
  // a range could never match in the gate while Express proxy-addr would treat it as IPv4.
  if (!isV4 && prefix >= 96 && isIpv4MappedValue(value)) return null;
  if (!isV4 && prefix < 96) {
    // A shorter IPv6 prefix that still covers the mapped space (e.g. ::/80) is equally ambiguous.
    const shift = BigInt(128 - prefix);
    if ((0xffffn << 32n) >> shift === value >> shift) return null;
  }
  const hostBits = BigInt(bits - prefix);
  if (hostBits > 0n && (value & ((1n << hostBits) - 1n)) !== 0n) return null;
  return Object.freeze({ family: isV4 ? 4 : 6, network: value, prefix, text: `${address}/${prefix}` });
}

/** True when two ranges share at least one address (same family and common prefix). */
export function rangesOverlap(a: ProxyRange, b: ProxyRange): boolean {
  if (a.family !== b.family) return false;
  const shift = BigInt((a.family === 4 ? 32 : 128) - Math.min(a.prefix, b.prefix));
  return (a.network >> shift) === (b.network >> shift);
}

export function isPeerInRanges(peer: PeerAddress | null, ranges: readonly ProxyRange[]): boolean {
  if (!peer) return false;
  return ranges.some((range) => {
    if (range.family !== peer.family) return false;
    const shift = BigInt((range.family === 4 ? 32 : 128) - range.prefix);
    return (peer.value >> shift) === (range.network >> shift);
  });
}

// ---------------------------------------------------------------------------
// Route policy
// ---------------------------------------------------------------------------

export type RouteMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * What a request needs once it is allowed on the surface. The existing route guards still enforce
 * it (requireAuth, requireRoles, requireSuperAdmin, the institution capability check); P1-B adds the
 * surface/session binding.
 * - anonymous: no session
 * - login: credential login; the login role is restricted by isLoginRoleAllowedOnSurface
 * - session: any session whose role belongs to the surface (isSessionAllowedOnSurface)
 * - candidate / center / official: that session role
 * - super_admin: an Official with is_super_admin
 * - capability: the institution submission capability flow (no portal session)
 * - platform_staff / org_staff (SM-1): the independent staff session of that module, checked by the
 *   module's own route guard (requirePlatformStaff… / requireOrgStaff); never a portal session
 */
export type AuthRequirement = 'anonymous' | 'login' | 'session' | 'candidate' | 'center' | 'official' | 'super_admin' | 'capability' | 'platform_staff' | 'org_staff' | 'volunteer';

export type SurfaceAccess =
  | { decision: 'allow'; auth: AuthRequirement }
  | { decision: 'deny' }
  /** Answer 401 without any session lookup (Marketing /api/auth/me and /api/auth/logout). */
  | { decision: 'unauthenticated' }
  /** No owner decision yet. Fails closed (404) until resolved. */
  | { decision: 'unresolved'; question: string };

export type RouteClass =
  | 'public_content'
  | 'auth'
  | 'candidate'
  | 'institution'
  | 'institution_capability'
  | 'admin'
  | 'super_admin'
  | 'platform_staff'
  | 'organization_staff'
  | 'health';

export interface RoutePolicyEntry {
  method: RouteMethod;
  /** Express route pattern exactly as registered (literal segments and :params only). */
  path: string;
  routeClass: RouteClass;
  access: Readonly<Record<Surface, SurfaceAccess>>;
  /**
   * The allowed surfaces require different authentication (for example anonymous on Marketing and
   * a Candidate session on Exam). Must equal "more than one distinct allowed AuthRequirement"; the
   * test suite derives and checks it.
   */
  authenticationVariesBySurface?: true;
  /**
   * One surface allows anonymous access and another requires a session, so no route-level guard can
   * express the policy. The central surface enforcement (server/surfaceEnforcement.ts) is the only
   * control, and the route must carry no authentication middleware of its own.
   */
  centralAuthenticationOnly?: true;
  /**
   * The policy requires a session on some surface, but the route does not enforce it yet. Records
   * the guard registered on the route TODAY (verified against the live route stack) and how P1-B
   * must enforce it. Remove the record once enforcement exists and the guard test is updated.
   */
  pendingAuthentication?: PendingAuthentication;
  /** Health endpoint: denied on every hostname surface; reachable only by the in-container probe. */
  internalProbe?: true;
}

export interface PendingAuthentication {
  /** Authentication middleware registered on the route today: none at all, or optionalAuth. */
  currentRouteGuard: 'none' | 'optionalAuth';
  /**
   * central_only: one surface allows anonymous access and another requires a session, so a route
   * guard cannot express the policy; only P1-B's central surface enforcement can (from this table).
   * route_guard_or_central: a route guard (requireAuth + requireRoles) can express it; P1-B may add
   * one in addition to central enforcement.
   */
  enforcement: 'central_only' | 'route_guard_or_central';
  phase: 'P1-B';
}

const DENY: SurfaceAccess = Object.freeze({ decision: 'deny' });
const allow = (auth: AuthRequirement): SurfaceAccess => Object.freeze({ decision: 'allow', auth });
/** For a future route that has no approved policy yet: fails closed (404) and is reported. */
export const unresolvedAccess = (question: string): SurfaceAccess => Object.freeze({ decision: 'unresolved', question });
/** For a future row whose required authentication is not yet enforced by its route. */
export const pendingAuthenticationRecord = (currentRouteGuard: PendingAuthentication['currentRouteGuard'], enforcement: PendingAuthentication['enforcement']): PendingAuthentication =>
  Object.freeze({ currentRouteGuard, enforcement, phase: 'P1-B' as const });

function only(surface: Surface, access: SurfaceAccess): Readonly<Record<Surface, SurfaceAccess>> {
  return Object.freeze({ marketing: DENY, exam: DENY, institution: DENY, admin: DENY, [surface]: access } as Record<Surface, SurfaceAccess>);
}

function entry(method: RouteMethod, path: string, routeClass: RouteClass, access: Readonly<Record<Surface, SurfaceAccess>>, extra: Partial<RoutePolicyEntry> = {}): RoutePolicyEntry {
  return Object.freeze({ method, path, routeClass, access, ...extra });
}

const marketingContent = (path: string, extra?: Partial<RoutePolicyEntry>) => entry('GET', path, 'public_content', only('marketing', allow('anonymous')), extra);
const exam =(method: RouteMethod, path: string, auth: AuthRequirement = 'candidate', extra?: Partial<RoutePolicyEntry>) => entry(method, path, 'candidate', only('exam', allow(auth)), extra);
const institution = (method: RouteMethod, path: string, auth: AuthRequirement = 'center') => entry(method, path, 'institution', only('institution', allow(auth)));
const capability = (method: RouteMethod, path: string) => entry(method, path, 'institution_capability', only('institution', allow('capability')));
const official = (method: RouteMethod, path: string) => entry(method, path, 'admin', only('admin', allow('official')));
const superAdmin = (method: RouteMethod, path: string) => entry(method, path, 'super_admin', only('admin', allow('super_admin')));

/**
 * Every registered Express route (v1.4 §8). The completeness test compares this table with the live
 * route stack, and checks each role level against the route's real guard middleware.
 */
export const ROUTE_POLICY: readonly RoutePolicyEntry[] = Object.freeze([
  // Public content (Amendment A-1, owner decisions U1-U6).
  // Routing metadata the SPA needs to move a role flow to its surface. Public surfaces answer with the
  // public hostnames only; the private Admin hostname is disclosed only on Admin (disclosedSurfaceHostnames).
  entry('GET', '/api/surface-hostnames', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: allow('anonymous'),
  })),
  entry('GET', '/api/notices', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY,
  })),
  // Settings & Support: public check of an institute verification certificate by its code (owner decision
  // 2026-11-29). Name, status and dates only.
  entry('GET', '/api/public/certificates/:code', 'public_content', only('marketing', allow('anonymous'))),
  // Institute public websites (one template, eltnoy.com/i/<username>): live sites only; approved facts and published content.
  entry('GET', '/api/public/sites/:username', 'public_content', only('marketing', allow('anonymous'))),
  entry('GET', '/api/public/sites/:username/impact-ledger', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/sites/:username/etests', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/etests/:examCode/start', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/etests/:examCode/submit', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/sites/:username/etests/:examCode/merit', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/sites/:username/media/:mediaId', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/apply-exam', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/apply-exam', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/apply-form/check-eligibility', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/apply-form', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/captcha-config', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/otr-register', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/otr-register', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-otr/start', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-otr/verify', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-login', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-forgot-password/start', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-forgot-password/confirm', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/scholarship-apply', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/sites/:username/launch-portal', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/sites/:username/launch-portal/:itemId/apply', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // Verified institutes strip on public homepage + public subscription package catalog for Institute registration.
  entry('GET', '/api/public/homepage-institutes', 'public_content', only('marketing', allow('anonymous'))),
  entry('GET', '/api/public/subscription-packages', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: DENY, institution: allow('anonymous'), admin: DENY,
  })),
  entry('GET', '/api/public/organization-types', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: DENY, institution: allow('anonymous'), admin: DENY,
  })),
  entry('GET', '/api/public/website-templates', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: DENY, institution: allow('anonymous'), admin: DENY,
  })),
  entry('GET', '/api/public/username-check', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: DENY, institution: allow('anonymous'), admin: DENY,
  })),
  entry('GET', '/api/public/domains/resolve', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: DENY, institution: allow('anonymous'), admin: DENY,
  })),
  entry('GET', '/api/institute-forms', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY,
  })),
  // Marketing anonymous listing; Exam needs a Candidate session (application flow). The route has
  // no guard and cannot have one (Marketing is anonymous): enforced centrally (P1-B).
  entry('GET', '/api/exams', 'public_content', Object.freeze({
    marketing: allow('anonymous'), exam: allow('candidate'), institution: DENY, admin: DENY,
  }), { authenticationVariesBySurface: true, centralAuthenticationOnly: true }),
  // Answer keys: Candidate on Exam only; enforced centrally and by route guards (P1-B).
  exam('GET', '/api/answer-keys/exams'),
  exam('GET', '/api/answer-keys'),

  // Health: in-container probe only; never through a hostname surface.
  entry('GET', '/api/health', 'health', only('admin', DENY), { internalProbe: true }),

  // Authentication (locked rows, v1.4 §4).
  entry('POST', '/api/auth/login', 'auth', Object.freeze({ marketing: DENY, exam: allow('login'), institution: allow('login'), admin: allow('login') })),
  // AUTH C1.9.1 (MFA P3a-1): the second step of Official sign-in. Admin only; no portal session yet (the
  // challenge cookie, Path=/api/auth/mfa, is the only credential).
  entry('POST', '/api/auth/mfa/verify', 'auth', only('admin', allow('login'))),
  // AUTH C1.9.1 (MFA P4): first-time enrollment is also pre-session; its enrollment-purpose challenge
  // cookie is validated by the handlers, and normal portal routes remain session-gated.
  entry('POST', '/api/auth/mfa/enrol/start', 'auth', only('admin', allow('login'))),
  entry('POST', '/api/auth/mfa/enrol/confirm', 'auth', only('admin', allow('login'))),
  entry('GET', '/api/auth/me', 'auth', Object.freeze({ marketing: Object.freeze({ decision: 'unauthenticated' }) as SurfaceAccess, exam: allow('session'), institution: allow('session'), admin: allow('session') })),
  entry('POST', '/api/auth/logout', 'auth', Object.freeze({ marketing: Object.freeze({ decision: 'unauthenticated' }) as SurfaceAccess, exam: allow('session'), institution: allow('session'), admin: allow('session') })),
  entry('POST', '/api/auth/register', 'auth', only('exam', allow('anonymous'))),
  entry('POST', '/api/auth/password-reset/start', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/password-reset/verify', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/password-reset/confirm', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/recover-application', 'auth', only('exam', allow('anonymous'))),
  entry('POST', '/api/center/register', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/center/resubmit', 'auth', only('institution', allow('anonymous'))),

  // Locked special rows (v1.4 §4): authenticated portal users only (requireAuth + role guards, P1-B).
  entry('POST', '/api/feedback', 'auth', Object.freeze({ marketing: DENY, exam: allow('candidate'), institution: allow('center'), admin: DENY }), {
    authenticationVariesBySurface: true,
  }),
  exam('POST', '/api/mock-exams/submit'),

  // Candidate (Exam surface).
  exam('GET', '/api/candidate/portal'),
  exam('POST', '/api/applications'),
  exam('GET', '/api/applications/:id/receipt-pdf'),
  exam('POST', '/api/coupons/validate'),
  exam('POST', '/api/candidate/admit-cards/lookup'),
  exam('POST', '/api/admit-cards/lookup'),
  exam('POST', '/api/candidate/results/lookup'),
  exam('POST', '/api/results/lookup'),
  exam('GET', '/api/online-exams'),
  exam('POST', '/api/online-exams/:examCode/start'),
  exam('PATCH', '/api/online-exams/:examCode/attempt'),
  exam('POST', '/api/online-exams/:examCode/submit'),
  exam('GET', '/api/mock-exams/mine'),

  // Institution (Institution surface).
  institution('GET', '/api/center/workspace'),
  institution('POST', '/api/center/forms'),
  // My Institute (server/instituteProfile.ts): own profile and own requests only.
  institution('GET', '/api/center/profile'),
  institution('GET', '/api/center/profile/requests'),
  institution('POST', '/api/center/profile/requests'),
  institution('GET', '/api/center/profile/requests/:requestId'),
  institution('POST', '/api/center/profile/requests/:requestId/withdraw'),
  institution('POST', '/api/center/profile/requests/:requestId/respond'),
  institution('POST', '/api/center/profile/requests/:requestId/documents'),
  institution('GET', '/api/center/profile/documents/:documentId/content'),
  // My Website (server/instituteWebsite.ts): own site only.
  institution('GET', '/api/center/website'),
  institution('GET', '/api/center/website/username-check'),
  institution('POST', '/api/center/website/username'),
  institution('POST', '/api/center/website/activate'),
  institution('POST', '/api/center/website/unpublish'),
  institution('PUT', '/api/center/website/content'),
  institution('POST', '/api/center/website/media'),
  institution('POST', '/api/center/website/media/:mediaId/remove'),
  institution('GET', '/api/center/website/media/:mediaId/content'),
  institution('POST', '/api/center/website/notices'),
  institution('PUT', '/api/center/website/notices/:noticeId'),
  institution('POST', '/api/center/website/notices/:noticeId/remove'),
  institution('POST', '/api/center/website/custom-domain'),
  institution('POST', '/api/center/website/branding-removal'),
  institution('GET', '/api/center/website-builder'),
  institution('PUT', '/api/center/website-builder/draft'),
  institution('POST', '/api/center/website-builder/publish-request'),
  institution('POST', '/api/center/website-builder/rollback/:versionNumber'),
  // Subscription & Payments (server/instituteSubscription.ts): own Institute only.
  entry('POST', '/api/public/subscription-coupons/validate', 'public_content', only('institution', allow('anonymous'))),
  institution('GET', '/api/center/subscription/overview'),
  institution('POST', '/api/center/subscription/payments'),
  institution('POST', '/api/center/subscription/redeem-coupon'),
  institution('GET', '/api/center/subscription/payments/:paymentId/receipt'),
  institution('GET', '/api/center/subscription/payments/:paymentId/invoice'),
  // In-app notifications: each account reads and marks only its own.
  entry('GET', '/api/notifications', 'institution', Object.freeze({ marketing: DENY, exam: DENY, institution: allow('center'), admin: allow('official') }), { authenticationVariesBySurface: true }),
  entry('POST', '/api/notifications/read', 'institution', Object.freeze({ marketing: DENY, exam: DENY, institution: allow('center'), admin: allow('official') }), { authenticationVariesBySurface: true }),
  institution('POST', '/api/center/withdrawals'),
  institution('GET', '/api/center/checkins'),
  institution('POST', '/api/center/checkins'),
  institution('GET', '/api/center/documents/policy'),
  institution('GET', '/api/center/documents'),
  institution('POST', '/api/center/documents'),
  institution('PUT', '/api/center/documents/:documentId/versions'),
  institution('GET', '/api/center/documents/versions/:versionId/content'),
  institution('GET', '/api/center/overview'),
  institution('GET', '/api/center/branches'),
  institution('POST', '/api/center/branches'),
  institution('PATCH', '/api/center/branches/:id'),
  institution('GET', '/api/center/exams'),
  institution('POST', '/api/center/exams'),
  institution('GET', '/api/center/exams/:id'),
  institution('PATCH', '/api/center/exams/:id'),
  institution('GET', '/api/center/exams/:id/progress'),
  institution('POST', '/api/center/exams/:id/steps/:step'),
  institution('POST', '/api/center/exams/:id/submit'),
  institution('PATCH', '/api/center/exams/:id/website-visibility'),
  institution('POST', '/api/center/exams/:id/transition'),
  institution('GET', '/api/center/payment-config'),
  institution('PUT', '/api/center/payment-config'),
  institution('GET', '/api/center/exams/:id/broadcasts'),
  institution('POST', '/api/center/exams/:id/broadcasts'),
  institution('GET', '/api/center/app-forms'),
  institution('POST', '/api/center/app-forms'),
  institution('PATCH', '/api/center/app-forms/:id'),
  institution('GET', '/api/center/applications'),
  institution('GET', '/api/center/applications/search'),
  institution('GET', '/api/center/applications/:id'),
  institution('POST', '/api/center/applications'),
  institution('POST', '/api/center/applications/:id/review'),
  institution('GET', '/api/center/applications/:id/logs'),
  institution('GET', '/api/center/payments'),
  institution('GET', '/api/center/finance/overview'),
  institution('GET', '/api/center/finance/ledger'),
  institution('GET', '/api/center/finance/withdrawals'),
  institution('POST', '/api/center/payments/refunds'),
  institution('PATCH', '/api/center/payments/refunds/:id'),
  institution('GET', '/api/center/admit-cards'),
  institution('GET', '/api/center/admit-cards/search'),
  institution('POST', '/api/center/admit-cards/templates'),
  institution('POST', '/api/center/admit-cards/generate'),
  institution('PATCH', '/api/center/admit-cards/:id/release'),
  institution('GET', '/api/center/questions'),
  institution('POST', '/api/center/questions'),
  institution('PATCH', '/api/center/questions/:id/moderate'),
  institution('GET', '/api/center/questions/search'),
  institution('GET', '/api/center/questions/activity'),
  institution('POST', '/api/center/questions/bulk'),
  institution('GET', '/api/center/records/summary'),
  institution('GET', '/api/center/records'),
  institution('GET', '/api/center/records/import-template'),
  institution('GET', '/api/center/records/history'),
  institution('GET', '/api/center/records/reports'),
  institution('GET', '/api/center/record-lists'),
  institution('POST', '/api/center/record-lists'),
  institution('GET', '/api/center/record-lists/:id'),
  institution('PATCH', '/api/center/record-lists/:id'),
  institution('GET', '/api/center/record-lists/:id/records'),
  institution('POST', '/api/center/record-lists/:id/records'),
  institution('POST', '/api/center/record-lists/:id/records/remove'),
  institution('PATCH', '/api/center/record-lists/:id/records/:recordId'),
  institution('POST', '/api/center/record-lists/:id/import'),
  institution('POST', '/api/center/record-lists/:id/merit'),
  institution('GET', '/api/center/record-lists/:id/merit/:meritId'),
  institution('POST', '/api/center/record-lists/:id/status'),
  institution('GET', '/api/center/record-lists/:id/export'),
  institution('GET', '/api/center/papers'),
  institution('POST', '/api/center/papers'),
  institution('GET', '/api/center/papers/:id'),
  institution('PATCH', '/api/center/papers/:id'),
  institution('POST', '/api/center/papers/:id/builds'),
  institution('GET', '/api/center/papers/:id/builds/:buildId'),
  institution('GET', '/api/center/papers/:id/builds/:buildId/answer-key'),
  institution('POST', '/api/center/papers/:id/builds/:buildId/finalize'),
  institution('GET', '/api/center/question-sets'),
  institution('POST', '/api/center/question-sets'),
  institution('GET', '/api/center/question-sets/:id'),
  institution('PATCH', '/api/center/question-sets/:id'),
  institution('POST', '/api/center/question-sets/:id/status'),
  institution('POST', '/api/center/question-sets/:id/questions'),
  institution('POST', '/api/center/question-sets/:id/questions/remove'),
  institution('POST', '/api/center/questions/import'),
  institution('GET', '/api/center/questions/import-template'),
  institution('GET', '/api/center/questions/imports'),
  institution('GET', '/api/center/questions/imports/:id'),
  institution('GET', '/api/center/questions/:id'),
  institution('PATCH', '/api/center/questions/:id'),
  institution('POST', '/api/center/paper-blueprints'),
  institution('POST', '/api/center/paper-blueprints/:id/lock'),
  institution('GET', '/api/center/tenders'),
  institution('POST', '/api/center/tenders'),
  institution('GET', '/api/center/tenders/:id'),
  institution('PATCH', '/api/center/tenders/:id'),
  institution('POST', '/api/center/tenders/:id/transition'),
  institution('GET', '/api/center/tenders/:id/questions'),
  institution('POST', '/api/center/tenders/:id/questions'),
  institution('POST', '/api/center/tenders/:id/questions/review'),
  institution('POST', '/api/center/tenders/:id/papers'),
  institution('GET', '/api/center/tenders/:id/papers/:paperId'),
  institution('GET', '/api/center/tenders/:id/papers/:paperId/answer-key'),
  institution('POST', '/api/center/tenders/:id/papers/:paperId/finalize'),
  institution('GET', '/api/center/cbt-sessions'),
  institution('POST', '/api/center/cbt-incidents/:id/review'),
  institution('GET', '/api/center/results'),
  institution('POST', '/api/center/results'),
  institution('PATCH', '/api/center/results/:id/status'),
  institution('GET', '/api/center/reports/saved'),
  institution('POST', '/api/center/reports/preview'),
  institution('POST', '/api/center/reports/saved'),
  institution('GET', '/api/center/attendance'),
  institution('POST', '/api/center/attendance/mark'),
  institution('GET', '/api/center/attendance/overview'),
  institution('GET', '/api/center/attendance/records'),
  institution('GET', '/api/center/attendance/candidate'),
  institution('GET', '/api/center/attendance/export'),
  // Settings & Support (server/instituteSettings.ts, 2026-11-29): own Institute only.
  institution('GET', '/api/center/settings/overview'),
  institution('GET', '/api/center/settings/documents/:documentId/history'),
  institution('GET', '/api/center/settings/compliance/:category'),
  institution('GET', '/api/center/settings/certificates/:certificateId'),
  institution('GET', '/api/center/support/resources'),
  institution('GET', '/api/center/support/tickets'),
  institution('POST', '/api/center/support/tickets'),
  institution('GET', '/api/center/support/tickets/:ticketId'),
  institution('POST', '/api/center/support/tickets/:ticketId/messages'),
  institution('POST', '/api/center/support/tickets/:ticketId/attachments'),
  institution('GET', '/api/center/support/attachments/:attachmentId/content'),
  institution('GET', '/api/center/interviews'),
  institution('POST', '/api/center/interviews'),
  institution('POST', '/api/center/interviews/:id/scorecards'),
  institution('POST', '/api/center/interviews/:id/cancel'),
  institution('POST', '/api/center/interviews/:id/reschedule'),
  institution('GET', '/api/center/training'),
  institution('POST', '/api/center/training/courses'),
  institution('POST', '/api/center/training/sessions'),
  institution('POST', '/api/center/training/enrollments'),
  institution('POST', '/api/center/training/enrollments/:id/certificate'),

  // Institution registration status (Institute Dashboard).
  institution('GET', '/api/center/registration-status'),
  institution('GET', '/api/center/global-marquee'),
  institution('GET', '/api/center/dashboard-banner'),
  institution('PUT', '/api/center/dashboard-banner'),
  institution('GET', '/api/center/doc-utility/status'),
  institution('POST', '/api/center/doc-utility/activate-request'),
  institution('POST', '/api/center/doc-utility/convert'),
  institution('GET', '/api/center/csr-funding/applications'),
  institution('POST', '/api/center/csr-funding/applications'),
  institution('POST', '/api/center/csr-funding/applications/:id/pdf'),
  institution('GET', '/api/center/launch-portal/items'),
  institution('POST', '/api/center/launch-portal/items'),
  institution('PATCH', '/api/center/launch-portal/items/:id/test-columns'),
  institution('POST', '/api/center/launch-portal/items/:id/pdf/unlock'),
  institution('POST', '/api/center/launch-portal/items/:id/pdf'),
  institution('POST', '/api/center/launch-portal/items/:id/request-quota'),
  institution('GET', '/api/center/launch-portal/items/:id/applications'),
  institution('PATCH', '/api/center/launch-portal/items/:id/applications/:appId/upload-check'),

  // Unified School (ET-001) & Academy (ET-005) ERP + LMS + Live E-Class persistence (server/erpLms.ts).
  institution('GET', '/api/center/erp-lms/records'),
  institution('POST', '/api/center/erp-lms/records'),
  institution('PATCH', '/api/center/erp-lms/records/:id'),
  institution('POST', '/api/center/erp-lms/records/:id/remove'),
  institution('GET', '/api/center/erp-lms/fees/:id/receipt-pdf'),
  institution('GET', '/api/center/live-eclass'),
  institution('PUT', '/api/center/live-eclass/settings'),
  superAdmin('POST', '/api/center/live-eclass/credits/recharge'),
  institution('POST', '/api/center/live-eclass/sessions'),
  institution('POST', '/api/center/live-eclass/sessions/:id/end'),
  entry('GET', '/api/public/live-eclass/catalog', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-eclass/enroll', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // Isolated MCQCast / MCQ Live Studio module (server/mcqStudio.ts).
  entry('GET', '/api/public/mcq-studio/plans', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/sessions', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/sessions/:id', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/sessions/:id/stream', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/channels', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/channels/:handle', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/recordings', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/recordings/:id/stream', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  // Standalone MCQCast Teacher & Student Auth (mcq_teacher_session / mcq_student_session cookies on marketing/exam/institution).
  entry('POST', '/api/public/mcq-studio/teacher/email-otp/send', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/teacher/email-otp/verify', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/teacher/register', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/teacher/login', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/teacher/logout', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/teacher/me', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/teacher/resubmit', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/student/me', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/student/email-otp/send', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/student/email-otp/verify', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/student/register', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/student/login', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/student/logout', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/student/set-password', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/student/profile', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/student/pass-orders', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/student/pass-order', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/student/attempts', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/import-spreadsheet', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/wallet', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/my-sessions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/sessions/:id/teacher', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/sessions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/sessions/:id/questions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/sessions/:id/start', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/sessions/:id/control', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/sessions/:id/end', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/sessions/:id/notes', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recharge', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/storage/order', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings/storage', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings/library', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/uploads', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings/uploads/:uploadId', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/uploads/:uploadId/complete', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/uploads/:uploadId/abort', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/links', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/bulk', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/recordings/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/recordings/:id/details', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/recordings/:id/batches', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/:id/publish', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/:id/unpublish', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/:id/playback', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/recordings/:id/progress', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/recordings/:id/analytics', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/:id/trash', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/recordings/:id/restore', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/recordings/:id/stream-authorized', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/test-series/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/test-series/:id/settings', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/test-series/:id/leaderboard', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/test-series/:id/attempt', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/channel', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/channel', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/question-bank', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/question-bank/folders', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/question-bank/folders/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/question-bank/folders/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/question-bank/folders/:id/questions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/question-bank/questions/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/question-bank/questions/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/question-bank/import-pyq/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/mcq-mart', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/mcq-mart/:id/questions', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/mcq-mart/:id/check-email', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/mcq-mart/:id/private-otp/send', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/mcq-mart/:id/private-otp/verify', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/mcq-mart/:id/private-attempt', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/question-bank/folders/:id/private-link', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/mcq-studio/question-reports', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/question-reports', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/question-reports/:id/resolve', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/ai/generate-mcqs', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/universe-mela', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/universe-mela/:sourceType/:sourceId/preview', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/universe-mela/purchase-import', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/private-test-history', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/taxonomy', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/taxonomy', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/taxonomy', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/academy-branding', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/academy-branding', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/mart-folders', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/mart-folders', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/mart-folders/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/mart-folders/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/mart-folders/:id/tests', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/mart-folders/:id/import-folders', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/mart-folders/:id/tests/:testId', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/exam-analytics', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/upload', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart/collections', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/collections', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/pdf-mart/collections/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/pdf-mart/collections/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart/analytics', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart/storefront-settings', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PUT', '/api/mcq-studio/pdf-mart/storefront-settings', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart/student/library', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/replace-file', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/progress', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/pdf-mart/:id/bookmarks', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/bookmarks', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/pdf-mart/:id/bookmarks/:bookmarkId', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/wishlist', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/purchase/order', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/:id/purchase/verify', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/pdf-mart/purchases/:purchaseId/decision', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/storefront/:handle', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/:id/file', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/:id/pages', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/:id/page/:pageNum', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/:id/thumbnail', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/public/mcq-studio/pdf-mart/:id/search', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/pdf-mart/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/pdf-mart/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/following', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/channels/:handle/follow', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/payouts', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/payouts', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  // Self-Hosted LMS Live Classroom (server/mcqLiveLms.ts)
  entry('GET', '/api/public/mcq-studio/live-lms/batches', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/batches', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/batches', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/live-lms/batches/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/batches/:id/enrollments', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/batches/:id/enrollments/add', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/batches/:id/enroll', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/enrollments/:id/decision', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/my-batches', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/sessions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/live-lms/sessions/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/import-folder', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/duplicate', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('DELETE', '/api/mcq-studio/live-lms/sessions/:id', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/broadcast-token', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/watch-token', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/heartbeat', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/sessions/:id/attendance', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/sessions/:id/polls', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/polls', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/polls/:pollId/vote', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/polls/:pollId/close', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/mcq-studio/live-lms/sessions/:id/chat', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/mcq-studio/live-lms/sessions/:id/chat', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('PATCH', '/api/mcq-studio/live-lms/chat/:msgId', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  superAdmin('GET', '/api/admin/mcq-studio/overview'),
  superAdmin('POST', '/api/admin/mcq-studio/student-pass-orders/:id/decision'),
  superAdmin('POST', '/api/admin/mcq-studio/teachers/:id/decision'),
  superAdmin('POST', '/api/admin/mcq-studio/recharges/:id/decision'),
  superAdmin('POST', '/api/admin/mcq-studio/storage-orders/:id/decision'),
  superAdmin('POST', '/api/admin/mcq-studio/payouts/:id/decision'),
  // Institute Dashboard Stats & LMS Hub + Server-Verified Storage Purchase Lifecycle (server/erpLms.ts).
  institution('GET', '/api/center/dashboard-stats'),
  institution('GET', '/api/center/lms-hub'),
  institution('POST', '/api/center/lms-hub/live-classes'),
  institution('PATCH', '/api/center/lms-hub/live-classes/:id'),
  institution('DELETE', '/api/center/lms-hub/live-classes/:id'),
  institution('POST', '/api/center/lms-hub/recorded-videos'),
  institution('DELETE', '/api/center/lms-hub/recorded-videos/:id'),
  institution('POST', '/api/center/lms-hub/pdf-materials'),
  institution('DELETE', '/api/center/lms-hub/pdf-materials/:id'),
  institution('POST', '/api/center/lms-hub/storage/purchase'),
  institution('POST', '/api/center/lms-hub/storage/purchase/verify'),
  institution('POST', '/api/center/lms-hub/tests'),
  institution('PATCH', '/api/center/lms-hub/tests/:id'),
  institution('DELETE', '/api/center/lms-hub/tests/:id'),
  entry('POST', '/api/public/lms-hub/storage/webhooks/razorpay', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  superAdmin('POST', '/api/admin/lms-hub/storage/orders/:orderId/decision'),
  // Hospital Management System (ET-003) API (server/hospital.ts).
  institution('GET', '/api/center/hospital/dashboard'),
  institution('GET', '/api/center/hospital/doctors'),
  institution('POST', '/api/center/hospital/doctors'),
  institution('PATCH', '/api/center/hospital/doctors/:id'),
  institution('GET', '/api/center/hospital/wards'),
  institution('POST', '/api/center/hospital/wards'),
  institution('PATCH', '/api/center/hospital/wards/:id'),
  institution('GET', '/api/center/hospital/patients'),
  institution('POST', '/api/center/hospital/patients'),
  institution('PATCH', '/api/center/hospital/patients/:id'),
  institution('GET', '/api/center/hospital/opd'),
  institution('POST', '/api/center/hospital/opd'),
  institution('PATCH', '/api/center/hospital/opd/:id'),
  institution('GET', '/api/center/hospital/labs'),
  institution('POST', '/api/center/hospital/labs'),
  institution('PATCH', '/api/center/hospital/labs/:id'),
  institution('GET', '/api/center/hospital/admissions'),
  institution('POST', '/api/center/hospital/admissions'),
  institution('PATCH', '/api/center/hospital/admissions/:id'),
  institution('GET', '/api/center/hospital/pharmacy'),
  institution('POST', '/api/center/hospital/pharmacy'),
  institution('PATCH', '/api/center/hospital/pharmacy/:id'),
  institution('GET', '/api/center/hospital/bills'),
  institution('POST', '/api/center/hospital/bills'),
  institution('PATCH', '/api/center/hospital/bills/:id'),
  institution('GET', '/api/center/hospital/bills/:id/receipt-pdf'),

  // Institution submission capability flow (Institution surface; no portal session).
  capability('POST', '/api/institution-document-submission/reissue'),
  capability('GET', '/api/institution-document-submission/status'),
  capability('GET', '/api/institution-document-submission/documents'),
  capability('POST', '/api/institution-document-submission/documents'),
  capability('POST', '/api/institution-document-submission/payment-receipt'),
  capability('PUT', '/api/institution-document-submission/documents/:documentId/versions'),
  capability('POST', '/api/institution-document-submission/revoke'),

  // Official (Admin surface), including the route outside /api/admin.
  official('GET', '/api/institution-document-submission/admin/cycles'),
  official('GET', '/api/admin/notices'),
  official('POST', '/api/admin/notices'),
  superAdmin('PATCH', '/api/admin/notices/:id'),
  official('GET', '/api/admin/workbook-template'),
  official('GET', '/api/admin/dashboard-stats'),
  official('POST', '/api/admin/answer-keys/import'),
  official('POST', '/api/admin/online-exams/import'),
  official('POST', '/api/admin/results/import'),
  official('GET', '/api/admin/answer-keys'),
  official('GET', '/api/admin/online-exams'),
  official('GET', '/api/admin/exams'),
  official('POST', '/api/admin/exams'),
  official('PATCH', '/api/admin/exams/:id'),
  official('GET', '/api/admin/institutes'),
  official('PATCH', '/api/admin/institutes/:id'),
  // Institute Registration Review & Document/Payment Verification: Super Admin only.
  superAdmin('GET', '/api/admin/registrations'),
  superAdmin('GET', '/api/admin/registrations/:instituteId'),
  superAdmin('POST', '/api/admin/registrations/:instituteId/documents/:versionId/decision'),
  superAdmin('POST', '/api/admin/registrations/:instituteId/approve'),
  superAdmin('POST', '/api/admin/registrations/:instituteId/reject'),
  superAdmin('POST', '/api/admin/registrations/:instituteId/request-changes'),
  official('GET', '/api/admin/institute-management'),
  official('PATCH', '/api/admin/institute-forms/:id'),
  // Institute profile update requests: Super Admin only (replaces the Official-wide profile-change route).
  superAdmin('GET', '/api/admin/profile-requests'),
  superAdmin('GET', '/api/admin/profile-requests/:requestId'),
  superAdmin('POST', '/api/admin/profile-requests/:requestId/review'),
  superAdmin('POST', '/api/admin/profile-requests/:requestId/clarify'),
  superAdmin('POST', '/api/admin/profile-requests/:requestId/approve'),
  superAdmin('POST', '/api/admin/profile-requests/:requestId/reject'),
  superAdmin('GET', '/api/admin/profile-requests/documents/:documentId/content'),
  // Institute websites: Super Admin approves activation and username changes, suspends and restores.
  superAdmin('GET', '/api/admin/websites'),
  superAdmin('GET', '/api/admin/websites/:institutionId'),
  superAdmin('POST', '/api/admin/websites/:institutionId/approve'),
  superAdmin('POST', '/api/admin/websites/:institutionId/reject'),
  superAdmin('POST', '/api/admin/websites/:institutionId/suspend'),
  superAdmin('POST', '/api/admin/websites/:institutionId/restore'),
  superAdmin('POST', '/api/admin/websites/:institutionId/custom-domain'),
  superAdmin('POST', '/api/admin/websites/:institutionId/branding-removal'),
  superAdmin('GET', '/api/admin/doc-utility/requests'),
  superAdmin('POST', '/api/admin/doc-utility/:institutionId/decision'),
  superAdmin('GET', '/api/admin/ngo-social-manager/requests'),
  superAdmin('POST', '/api/admin/ngo-social-manager/:institutionId/decision'),
  superAdmin('GET', '/api/admin/website-builder/queue'),
  superAdmin('GET', '/api/admin/website-builder/:instituteId'),
  superAdmin('POST', '/api/admin/website-builder/demo/:orgTypeCode'),
  superAdmin('PUT', '/api/admin/website-builder/:instituteId/content'),
  superAdmin('POST', '/api/admin/website-builder/:instituteId/decision'),
  superAdmin('GET', '/api/admin/websites/:institutionId/media/:mediaId/content'),
  superAdmin('POST', '/api/admin/websites/:institutionId/media'),
  superAdmin('POST', '/api/admin/websites/:institutionId/media/:mediaId/remove'),
  // Single-use Form-Fee Coupons (separate from Institute Subscriptions): Super Admin only.
  superAdmin('GET', '/api/admin/coupons'),
  superAdmin('POST', '/api/admin/coupons'),
  superAdmin('POST', '/api/admin/coupons/:id/revoke'),
  // Subscription & Payments verification and configuration: Super Admin only.
  superAdmin('GET', '/api/admin/subscriptions/overview'),
  superAdmin('GET', '/api/admin/subscriptions/payments'),
  superAdmin('GET', '/api/admin/subscriptions/payments/:paymentId'),
  superAdmin('GET', '/api/admin/subscriptions/payments/:paymentId/receipt'),
  superAdmin('POST', '/api/admin/subscriptions/payments/:paymentId/verify'),
  superAdmin('POST', '/api/admin/subscriptions/payments/:paymentId/reject'),
  superAdmin('POST', '/api/admin/subscriptions/payments/:paymentId/request-resubmission'),
  superAdmin('GET', '/api/admin/subscriptions/coupons'),
  superAdmin('POST', '/api/admin/subscriptions/coupons'),
  superAdmin('POST', '/api/admin/subscriptions/coupons/:id/revoke'),
  superAdmin('PUT', '/api/admin/subscriptions/settings'),
  superAdmin('GET', '/api/admin/payment-settings'),
  superAdmin('PUT', '/api/admin/payment-settings'),
  superAdmin('POST', '/api/admin/payment-settings/status'),
  superAdmin('GET', '/api/admin/payment-settings/history'),
  superAdmin('PUT', '/api/admin/subscriptions/packages/:packageId'),
  superAdmin('PUT', '/api/admin/subscriptions/service-pricing/:serviceId'),
  superAdmin('GET', '/api/admin/subscriptions/homepage-listings'),
  superAdmin('PATCH', '/api/admin/subscriptions/homepage-listings/:instituteId'),
  superAdmin('PATCH', '/api/admin/subscriptions/domain-renewals/:instituteId'),
  superAdmin('GET', '/api/admin/subscriptions/audit-logs'),
  official('GET', '/api/admin/applications'),
  official('PATCH', '/api/admin/applications/:id'),
  official('POST', '/api/admin/results'),
  official('GET', '/api/admin/results'),
  official('GET', '/api/admin/mock-exams/attempts'),
  official('GET', '/api/admin/institution-documents/policy'),
  official('GET', '/api/admin/institution-documents'),

  // Super Admin (Admin surface; existing requireSuperAdmin).
  superAdmin('GET', '/api/admin/data-export'),
  // A-12: audit-log reads are Super Admin only.
  superAdmin('GET', '/api/admin/audit-events'),
  // Merit List Engine foundation: Super Admin only (A-04 results, A-07 exports). No publish route.
  superAdmin('GET', '/api/admin/merit-lists/:examCode/preview'),
  superAdmin('GET', '/api/admin/merit-lists/:examCode/snapshots'),
  superAdmin('POST', '/api/admin/merit-lists/:examCode/snapshots'),
  superAdmin('GET', '/api/admin/merit-lists/snapshots/:snapshotId'),
  superAdmin('GET', '/api/admin/merit-lists/snapshots/:snapshotId/export'),
  // D-02 (2026-11-27): Super Admin review and publication of Institute Workspace drafts.
  superAdmin('GET', '/api/admin/institute-workspace/review-queue'),
  superAdmin('GET', '/api/admin/institute-workspace/exams/:id'),
  superAdmin('GET', '/api/admin/institute-workspace/questions'),
  superAdmin('POST', '/api/admin/institute-workspace/questions/decision'),
  superAdmin('GET', '/api/admin/institute-workspace/record-lists'),
  superAdmin('GET', '/api/admin/institute-workspace/record-lists/:id'),
  superAdmin('POST', '/api/admin/institute-workspace/record-lists/:id/decision'),
  superAdmin('POST', '/api/admin/institute-workspace/exams/:id/decision'),
  superAdmin('GET', '/api/admin/institute-workspace/exams/:id/results'),
  superAdmin('POST', '/api/admin/institute-workspace/exams/:id/results/decision'),
  superAdmin('POST', '/api/admin/institute-workspace/exams/:id/admit-cards/decision'),
  superAdmin('POST', '/api/admin/admit-cards/import'),
  superAdmin('PATCH', '/api/admin/answer-keys/:examCode'),
  superAdmin('PATCH', '/api/admin/online-exams/:examCode'),
  superAdmin('GET', '/api/admin/institutes-hub'),
  superAdmin('POST', '/api/admin/institutes-hub/send-digest'),
  superAdmin('GET', '/api/admin/institutes/:id/hub'),
  superAdmin('PUT', '/api/admin/institutes/:id/website-controls'),
  superAdmin('POST', '/api/admin/ngo-donations/:id/decision'),
  superAdmin('PATCH', '/api/admin/ngo-applications/:id'),
  superAdmin('PATCH', '/api/admin/ngo-students/:userId/verification'),
  superAdmin('PATCH', '/api/admin/ngo-volunteers/:userId/verification'),
  superAdmin('POST', '/api/admin/ngo-volunteers/:userId/assignments'),
  superAdmin('PATCH', '/api/admin/ngo-enquiries/:id/approve-payment'),
  superAdmin('POST', '/api/admin/institutes/:id/ngo-staff'),
  superAdmin('POST', '/api/admin/institutes/:id/ngo-subscription'),
  superAdmin('PATCH', '/api/admin/ngo-staff/:staffId/status'),
  superAdmin('PATCH', '/api/admin/ngo-staff-reports/:reportId/review'),
  // Marketing Management: Visitor / Free Demo Enquiry Register (server/marketingEnquiries.ts).
  entry('POST', '/api/public/marketing/enquiries', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  superAdmin('GET', '/api/admin/marketing/enquiries'),
  superAdmin('POST', '/api/admin/marketing/enquiries'),
  superAdmin('PATCH', '/api/admin/marketing/enquiries/:id'),
  // Demo Trial, Time-Slotted Demo Account, Live Meet CRM, Post-Demo Rating & Super Admin Follow-Ups (server/demoTrials.ts).
  entry('GET', '/api/public/demo-trials/availability', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/send-otp', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/verify-otp', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/book', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/login', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/demo-trials/rating/:ticketNumber', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/rating', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/demo-trials/live-host/tickets', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/live-host/:ticketNumber/send-doc', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/live-host/:ticketNumber/followups', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/demo-trials/live-host/:ticketNumber/complete', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // Live Meet WebRTC real-time signaling, TURN ICE config, moderation, schedules & room chat (server/demoTrials.ts).
  entry('GET', '/api/public/live-meet/ice-config', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/live-meet/schedules', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/schedules', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('PATCH', '/api/public/live-meet/schedules/:id', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/join', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/public/live-meet/rooms/:roomCode/poll', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/signal', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/chat', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/moderate', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/polls', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/whiteboard', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/public/live-meet/rooms/:roomCode/leave', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  superAdmin('GET', '/api/admin/demo-trials'),
  superAdmin('GET', '/api/admin/demo-trials/availability'),
  superAdmin('PUT', '/api/admin/demo-trials/availability/settings'),
  superAdmin('PUT', '/api/admin/demo-trials/availability/slot'),
  superAdmin('GET', '/api/admin/demo-trials/:id'),
  superAdmin('POST', '/api/admin/demo-trials/:id/followups'),
  superAdmin('PATCH', '/api/admin/demo-trials/:id/deal'),
  superAdmin('POST', '/api/admin/demo-trials/:id/send-doc'),
  superAdmin('POST', '/api/admin/demo-trials/:id/complete'),
  superAdmin('GET', '/api/admin/eltnoy-wallet'),
  entry('GET', '/api/public/revenue-ads', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/public/revenue-ads/:id/click', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  superAdmin('GET', '/api/admin/revenue-ads/overview'),
  superAdmin('POST', '/api/admin/revenue-ads/ads'),
  superAdmin('PATCH', '/api/admin/revenue-ads/ads/:id'),
  superAdmin('PATCH', '/api/admin/revenue-ads/orders/:id'),
  superAdmin('GET', '/api/admin/global-marquee'),
  superAdmin('PUT', '/api/admin/global-marquee'),
  superAdmin('GET', '/api/admin/csr-funding/applications'),
  superAdmin('POST', '/api/admin/csr-funding/:instituteId/:appId/status'),
  superAdmin('GET', '/api/admin/launch-portal/items'),
  superAdmin('POST', '/api/admin/launch-portal/:instituteId/:itemId/decision'),
  superAdmin('PUT', '/api/admin/launch-portal/settings'),
  superAdmin('POST', '/api/admin/launch-portal/:instituteId/:itemId/quota'),
  superAdmin('GET', '/api/admin/launch-portal/:instituteId/:itemId/applications'),
  superAdmin('PATCH', '/api/admin/launch-portal/:instituteId/:itemId/applications/:appId/upload-check'),
  superAdmin('PATCH', '/api/admin/launch-portal/:instituteId/:itemId/download-access'),
  superAdmin('POST', '/api/admin/institutes/:id/credits'),
  superAdmin('PATCH', '/api/admin/institute-withdrawals/:id'),
  superAdmin('GET', '/api/admin/feedback'),
  superAdmin('PATCH', '/api/admin/feedback/:id'),
  superAdmin('POST', '/api/admin/applications/:id/verify-ownership'),
  superAdmin('PUT', '/api/admin/applications/:id/admit-card'),
  superAdmin('PATCH', '/api/admin/results/:id'),
  superAdmin('GET', '/api/admin/institution-documents/versions/:versionId/content'),
  superAdmin('POST', '/api/admin/institution-documents/versions/:versionId/reviews'),
  superAdmin('POST', '/api/admin/institution-documents/versions/:versionId/decision'),
  // Settings & Support administration (server/instituteSettings.ts): A-09 / A-14, Super Admin only.
  superAdmin('GET', '/api/admin/institute-support/tickets'),
  superAdmin('GET', '/api/admin/institute-support/tickets/:ticketId'),
  superAdmin('POST', '/api/admin/institute-support/tickets/:ticketId/messages'),
  superAdmin('POST', '/api/admin/institute-support/tickets/:ticketId/status'),
  superAdmin('POST', '/api/admin/institute-support/tickets/:ticketId/attachments'),
  superAdmin('GET', '/api/admin/institute-support/attachments/:attachmentId/content'),
  superAdmin('GET', '/api/admin/support-settings'),
  superAdmin('PUT', '/api/admin/support-settings'),
  superAdmin('GET', '/api/admin/institute-settings/:institutionId'),
  superAdmin('POST', '/api/admin/institute-settings/:institutionId/certificates'),
  superAdmin('POST', '/api/admin/institute-certificates/:certificateId/revoke'),
  superAdmin('POST', '/api/admin/institute-settings/:institutionId/compliance'),

  // AUTH-1 verification (Exam and Institution). Anonymous at the gate: the pending verification is
  // identified by its own path-scoped cookie, and no portal session exists until a code is verified.
  entry('GET', '/api/auth/providers', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/auth/verification', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/verification/destination', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/verification/resend', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/auth/verification/verify', 'auth', Object.freeze({ marketing: DENY, exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  // AUTH-1 Google sign-in (Exam only). Linking needs a verified Student session.
  entry('GET', '/api/auth/google/start', 'auth', only('exam', allow('anonymous'))),
  entry('GET', '/api/auth/google/balatalent/start', 'auth', only('exam', allow('anonymous'))),
  entry('POST', '/api/auth/balatalent/email/start', 'auth', only('exam', allow('anonymous'))),
  entry('POST', '/api/auth/balatalent/email/verify', 'auth', only('exam', allow('anonymous'))),
  entry('POST', '/api/auth/balatalent/email/password', 'auth', only('exam', allow('candidate'))),
  entry('POST', '/api/auth/balatalent/email/login', 'auth', only('exam', allow('anonymous'))),
  entry('GET', '/api/auth/google/callback', 'auth', only('exam', allow('anonymous'))),
  exam('GET', '/api/auth/google/link'),
  // AUTH-1 follow-up: a signed-in Student reads or starts verification of their own email address.
  exam('GET', '/api/auth/student/email'),
  exam('POST', '/api/auth/student/email'),
  // AUTH-1 / SM-2: institutional verification and suspension of Institutes, Super Admin only.
  superAdmin('GET', '/api/admin/institute-verifications'),
  superAdmin('GET', '/api/admin/institute-verifications/decisions'),
  superAdmin('POST', '/api/admin/institute-verifications/:institutionId/verify'),
  superAdmin('POST', '/api/admin/institute-verifications/:institutionId/reject'),
  superAdmin('POST', '/api/admin/institute-verifications/:institutionId/suspend'),
  superAdmin('POST', '/api/admin/institute-verifications/:institutionId/restore'),

  // SM-1 Platform Staff (Admin surface). Sign-in is anonymous at the gate; every other staff route
  // requires the Platform Staff session, enforced by the module's own guard (no portal session).
  entry('POST', '/api/platform-staff/auth/login', 'platform_staff', only('admin', allow('anonymous'))),
  entry('GET', '/api/platform-staff/auth/me', 'platform_staff', only('admin', allow('platform_staff'))),
  entry('POST', '/api/platform-staff/auth/logout', 'platform_staff', only('admin', allow('platform_staff'))),
  entry('POST', '/api/platform-staff/auth/password', 'platform_staff', only('admin', allow('platform_staff'))),
  entry('GET', '/api/platform-staff/dashboard', 'platform_staff', only('admin', allow('platform_staff'))),
  // SM-1 Platform Staff management: Super Admin only.
  superAdmin('GET', '/api/admin/platform-staff'),
  superAdmin('POST', '/api/admin/platform-staff'),
  superAdmin('POST', '/api/admin/platform-staff/:id/deactivate'),
  superAdmin('PUT', '/api/admin/platform-staff/:id/assignment'),
  superAdmin('GET', '/api/admin/platform-staff/departments'),
  superAdmin('POST', '/api/admin/platform-staff/departments'),
  superAdmin('GET', '/api/admin/platform-staff/roles'),
  superAdmin('POST', '/api/admin/platform-staff/roles'),
  superAdmin('GET', '/api/admin/platform-staff/audit'),
  superAdmin('GET', '/api/admin/platform-staff/profiles'),
  superAdmin('PATCH', '/api/admin/platform-staff/:id/profile'),
  entry('GET', '/api/public/staff-verify/:staffId', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),

  // SM-1 Organization Staff. Owner management: the Organization Owner's own (center) session.
  institution('GET', '/api/center/staff'),
  institution('GET', '/api/center/staff/overview'),
  institution('GET', '/api/center/staff/directory'),
  institution('GET', '/api/center/staff/export'),
  institution('GET', '/api/center/staff/members/:id'),
  institution('PATCH', '/api/center/staff/members/:id'),
  institution('POST', '/api/center/staff/members/:id/status'),
  institution('POST', '/api/center/staff/members/:id/invitation/:action'),
  institution('GET', '/api/center/staff/invitations'),
  institution('GET', '/api/center/staff/roles'),
  institution('POST', '/api/center/staff/roles'),
  institution('PATCH', '/api/center/staff/roles/:id'),
  institution('POST', '/api/center/staff/roles/:id/status'),
  institution('GET', '/api/center/staff/departments'),
  institution('POST', '/api/center/staff/departments'),
  institution('PATCH', '/api/center/staff/departments/:id'),
  institution('POST', '/api/center/staff/departments/:id/status'),
  institution('GET', '/api/center/staff/activity'),
  institution('POST', '/api/center/staff/invitations'),
  institution('PUT', '/api/center/staff/:id/roles'),
  // Invitation acceptance and the (unavailable, C-18) OTP step: anonymous on Institution only.
  entry('POST', '/api/org-staff/invitations/accept', 'organization_staff', only('institution', allow('anonymous'))),
  entry('POST', '/api/org-staff/verification/otp', 'organization_staff', only('institution', allow('anonymous'))),
  entry('POST', '/api/org-staff/auth/login', 'organization_staff', only('institution', allow('anonymous'))),
  entry('GET', '/api/org-staff/auth/me', 'organization_staff', only('institution', allow('org_staff'))),
  entry('POST', '/api/org-staff/auth/logout', 'organization_staff', only('institution', allow('org_staff'))),
  entry('GET', '/api/org-staff/dashboard', 'organization_staff', only('institution', allow('org_staff'))),
  // Q115: Super Admin reviews and activates Organization Staff.
  superAdmin('GET', '/api/admin/organization-staff'),
  superAdmin('POST', '/api/admin/organization-staff/:id/activate'),

  // NGO Portal Phase 1 & 2 (server/ngoPortal.ts).
  // Public NGO endpoints (marketing + exam); contact POST requires exact same-surface Origin, Zod validation, and IP rate limiting.
  entry('POST', '/api/ngo/:username/contact', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/donate', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/donations/razorpay/order', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/donations/razorpay/verify', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/webhooks/razorpay', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/homepage-feed', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/content', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/notices', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/statistics', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/certificates/verify/:code', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // NGO Student endpoints (exam surface, candidate role).
  exam('GET', '/api/ngo/student/profile'),
  exam('PUT', '/api/ngo/student/profile'),
  exam('GET', '/api/ngo/student/applications'),
  exam('POST', '/api/ngo/student/applications'),
  exam('GET', '/api/ngo/student/documents'),
  exam('POST', '/api/ngo/student/documents'),
  exam('GET', '/api/ngo/student/documents/:id/content'),
  exam('GET', '/api/ngo/student/notifications'),
  exam('PUT', '/api/ngo/student/notifications/:id/read'),
  // NGO Volunteer endpoints (marketing + exam for registration/OTP/login & in-page volunteer portal; isolated volunteer role for session routes).
  entry('POST', '/api/ngo/volunteer/send-otp', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/verify-otp', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/register', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/login', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/forgot-password/start', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/forgot-password/confirm', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/logout', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/volunteer/profile', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('PUT', '/api/ngo/volunteer/profile', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/volunteer/assignments', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/volunteer/assignments/:id/log', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/volunteer/activities', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/volunteer/certificates', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/volunteer/notifications', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  entry('PUT', '/api/ngo/volunteer/notifications/:id/read', 'auth', Object.freeze({ marketing: allow('volunteer'), exam: allow('volunteer'), institution: DENY, admin: DENY })),
  // NGO Membership & Member Portal endpoints (admin static routes ordered before /:username parameterized routes to mirror Express registration).
  institution('GET', '/api/ngo/admin/memberships'),
  institution('POST', '/api/ngo/admin/memberships'),
  institution('PATCH', '/api/ngo/admin/memberships/:id/status'),
  institution('POST', '/api/ngo/admin/memberships/:id/renew'),
  entry('POST', '/api/ngo/:username/memberships', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/memberships/verify', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/member/login', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/member/forgot-password/start', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/member/forgot-password/confirm', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/member/logout', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/member/me', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('PATCH', '/api/ngo/member/profile', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/member/change-password', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/member/renew', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // NGO Staff Portal endpoints (marketing + exam via isolated eltnoy_ngo_staff_session cookie).
  entry('POST', '/api/ngo/staff/register', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/staff/login', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/staff/forgot-password/start', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/staff/forgot-password/confirm', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/staff/logout', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/staff/dashboard', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('PUT', '/api/ngo/staff/profile', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/staff/reports', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // NGO Institute Admin endpoints (institution surface, center role, tenant-isolated).
  institution('GET', '/api/ngo/admin/overview'),
  institution('GET', '/api/ngo/admin/students'),
  institution('GET', '/api/ngo/admin/volunteers'),
  institution('GET', '/api/ngo/admin/applications'),
  institution('GET', '/api/ngo/admin/enquiries'),
  institution('PATCH', '/api/ngo/admin/enquiries/:id'),
  institution('GET', '/api/ngo/admin/donations'),
  institution('PATCH', '/api/ngo/admin/donations/:id/status'),
  institution('GET', '/api/ngo/admin/donations/:id/receipt-pdf'),
  institution('GET', '/api/ngo/admin/team'),
  institution('POST', '/api/ngo/admin/team'),
  institution('PATCH', '/api/ngo/admin/team/:id'),
  institution('POST', '/api/ngo/admin/team/seed-defaults'),
  institution('GET', '/api/ngo/admin/stories'),
  institution('POST', '/api/ngo/admin/stories'),
  institution('PATCH', '/api/ngo/admin/stories/:id'),
  institution('GET', '/api/ngo/admin/updates'),
  institution('POST', '/api/ngo/admin/updates'),
  institution('PATCH', '/api/ngo/admin/updates/:id'),
  institution('PATCH', '/api/ngo/admin/applications/:id/status'),
  institution('PATCH', '/api/ngo/admin/students/:id/verification'),
  institution('PATCH', '/api/ngo/admin/volunteers/:id/verification'),
  institution('POST', '/api/ngo/admin/volunteers/:id/assignments'),
  institution('GET', '/api/ngo/admin/staff'),
  institution('POST', '/api/ngo/admin/staff'),
  institution('PATCH', '/api/ngo/admin/staff/:id'),
  institution('PATCH', '/api/ngo/admin/staff-reports/:id/review'),
  institution('POST', '/api/ngo/admin/certificates'),
  institution('POST', '/api/ngo/admin/notifications'),
  institution('POST', '/api/ngo/admin/ai-mentor/generate'),
  institution('POST', '/api/ngo/admin/ai-mentor/chat'),
  institution('GET', '/api/ngo/admin/sidebar-promos'),
  institution('POST', '/api/ngo/admin/sidebar-promos/:id/click'),
  institution('GET', '/api/ngo/admin/revenue-orders'),
  institution('POST', '/api/ngo/admin/revenue-orders'),
  entry('POST', '/api/public/eltnoy-ai/chat', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  // NGO Live Meet (Institute-created & host-activated; public join gated by active LIVE meeting)
  institution('GET', '/api/ngo/admin/live-meets'),
  institution('POST', '/api/ngo/admin/live-meets'),
  institution('PATCH', '/api/ngo/admin/live-meets/:id/status'),
  institution('GET', '/api/ngo/admin/live-meets/:id/attendees'),
  entry('GET', '/api/ngo/:username/live-meets', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/live-meets/:roomCode/status', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/live-meets/join', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/live-meets/host-login', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('POST', '/api/ngo/:username/live-meets/host-create', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('PATCH', '/api/ngo/:username/live-meets/:id/host-status', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // NGO 80G Donation Verification, Recent Verified Donors Wall & Live Crowdfunding Campaigns
  institution('GET', '/api/ngo/admin/campaigns'),
  institution('POST', '/api/ngo/admin/campaigns'),
  institution('PATCH', '/api/ngo/admin/campaigns/:id'),
  entry('GET', '/api/ngo/:username/donations/verify', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/donations/recent', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/donations/receipt-pdf', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  entry('GET', '/api/ngo/:username/campaigns', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // NGO Funding Engine (Proof-of-Impact QR Ledger, 1-Click CSR Pitch PDF, Peer-to-Peer Micro-Fundraisers)
  institution('GET', '/api/ngo/admin/funding-engine'),
  institution('POST', '/api/ngo/admin/funding-engine/ledger'),
  institution('PATCH', '/api/ngo/admin/funding-engine/ledger/:entryId'),
  institution('POST', '/api/ngo/admin/funding-engine/peer-fundraisers'),
  institution('PATCH', '/api/ngo/admin/funding-engine/peer-fundraisers/:fundraiserId'),
  institution('POST', '/api/ngo/admin/funding-engine/csr-pitch-pdf'),
  // NGO Paid Social Media Manager (Phase 4)
  institution('GET', '/api/ngo/admin/social-manager'),
  institution('POST', '/api/ngo/admin/social-manager/activate-request'),
  institution('PUT', '/api/ngo/admin/social-manager/channels'),
  institution('POST', '/api/ngo/admin/social-manager/posts'),
  institution('PATCH', '/api/ngo/admin/social-manager/posts/:postId'),
  // NGO E-Test Portal (Phase 5)
  institution('GET', '/api/ngo/admin/etests'),
  institution('POST', '/api/ngo/admin/etests'),
  institution('PATCH', '/api/ngo/admin/etests/:examId'),
  institution('DELETE', '/api/ngo/admin/etests/:examId'),
  institution('GET', '/api/ngo/admin/etests/:examId/merit-csv'),
  // NGO Dedicated ERP (ET-002) (server/ngoErp.ts).
  institution('GET', '/api/ngo/admin/erp/summary'),
  institution('GET', '/api/ngo/admin/erp/beneficiaries'),
  institution('POST', '/api/ngo/admin/erp/beneficiaries'),
  institution('PATCH', '/api/ngo/admin/erp/beneficiaries/:id'),
  institution('DELETE', '/api/ngo/admin/erp/beneficiaries/:id'),
  institution('GET', '/api/ngo/admin/erp/drives'),
  institution('POST', '/api/ngo/admin/erp/drives'),
  institution('PATCH', '/api/ngo/admin/erp/drives/:id'),
  institution('DELETE', '/api/ngo/admin/erp/drives/:id'),
  institution('GET', '/api/ngo/admin/erp/grants'),
  institution('POST', '/api/ngo/admin/erp/grants'),
  institution('PATCH', '/api/ngo/admin/erp/grants/:id'),
  institution('DELETE', '/api/ngo/admin/erp/grants/:id'),
  institution('GET', '/api/ngo/admin/erp/finance'),
  institution('POST', '/api/ngo/admin/erp/finance'),
  institution('DELETE', '/api/ngo/admin/erp/finance/:id'),

  // Classplus-style School Mobile App (server/schoolMobileApp.ts).
  // Web Center Admin provisioning (institution surface, center role).
  institution('GET', '/api/center/school-app/accounts'),
  institution('POST', '/api/center/school-app/accounts'),
  institution('PATCH', '/api/center/school-app/accounts/:id'),
  // Mobile App Bearer-token API (institution surface; Bearer token enforced inside router).
  entry('GET', '/api/mobile/v1/school/institutes', 'public_content', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/auth/login', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/auth/logout', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/me', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/dashboard', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/lms', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/lms/live-classes', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/lms/tests', 'auth', only('institution', allow('anonymous'))),
  entry('PATCH', '/api/mobile/v1/school/lms/tests/:id/status', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/attendance', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/attendance/mark', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/homework', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/homework', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/fees', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/fees', 'auth', only('institution', allow('anonymous'))),
  entry('PATCH', '/api/mobile/v1/school/fees/:id', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/notices', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/notices', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/report-cards', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/report-cards', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/directory', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/accounts', 'auth', only('institution', allow('anonymous'))),
  // ELTNOY School Domain Foundation V2 (server/schoolDomainV2.ts).
  entry('GET', '/api/mobile/v1/school/organizations', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/organizations/switch', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/parent/children', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/parent/overview', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/parent-links', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/parent-links', 'auth', only('institution', allow('anonymous'))),
  entry('PATCH', '/api/mobile/v1/school/parent-links/:id', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/academic-years', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/academic-years', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/classes', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/classes', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/subjects', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/subjects', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/enrollments', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/timetable', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/timetable', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/lessons', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/lessons', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/lessons/:id/progress', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/homework/submissions', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/homework/:id/submissions', 'auth', only('institution', allow('anonymous'))),
  entry('PATCH', '/api/mobile/v1/school/homework/submissions/:id/review', 'auth', only('institution', allow('anonymous'))),
  entry('GET', '/api/mobile/v1/school/tests/attempts', 'auth', only('institution', allow('anonymous'))),
  entry('POST', '/api/mobile/v1/school/tests/:id/attempts', 'auth', only('institution', allow('anonymous'))),
  // BalaTalent.ai Phase 004 foundation (server/balatalent/router.ts): Candidate on Exam surface only.
  exam('GET', '/api/balatalent/me/profile'),
  exam('PATCH', '/api/balatalent/me/profile'),
  exam('GET', '/api/balatalent/me/capabilities'),
  exam('GET', '/api/balatalent/me/consents'),
  exam('POST', '/api/balatalent/me/consents'),
  // BalaTalent.ai Phase 006 learning paths & skill progress (Candidate on Exam surface only).
  exam('GET', '/api/balatalent/learning/paths'),
  exam('GET', '/api/balatalent/learning/paths/:pathId'),
  exam('GET', '/api/balatalent/me/enrollments'),
  exam('POST', '/api/balatalent/learning/paths/:pathId/enroll'),
  exam('PUT', '/api/balatalent/learning/paths/:pathId/modules/:moduleId/progress'),
  // BalaTalent.ai Phase 008 learning path authoring (Institution surface, tenant-scoped).
  institution('GET', '/api/center/balatalent/skills'),
  institution('GET', '/api/center/balatalent/learning/paths'),
  institution('POST', '/api/center/balatalent/learning/paths'),
  institution('PATCH', '/api/center/balatalent/learning/paths/:pathId'),
  institution('POST', '/api/center/balatalent/learning/paths/:pathId/status'),
  institution('POST', '/api/center/balatalent/learning/paths/:pathId/modules'),
  institution('PATCH', '/api/center/balatalent/learning/paths/:pathId/modules/:moduleId'),
  // BalaTalent.ai Phase 008 platform catalog authoring (Admin surface, Super Admin only).
  superAdmin('GET', '/api/admin/balatalent/skills'),
  superAdmin('POST', '/api/admin/balatalent/skills'),
  superAdmin('GET', '/api/admin/balatalent/learning/paths'),
  superAdmin('POST', '/api/admin/balatalent/learning/paths'),
  superAdmin('PATCH', '/api/admin/balatalent/learning/paths/:pathId'),
  superAdmin('POST', '/api/admin/balatalent/learning/paths/:pathId/status'),
  superAdmin('POST', '/api/admin/balatalent/learning/paths/:pathId/modules'),
  superAdmin('PATCH', '/api/admin/balatalent/learning/paths/:pathId/modules/:moduleId'),
  // BalaTalent.ai Phase 009 coding challenge bank & practice submissions (Candidate on Exam surface).
  exam('GET', '/api/balatalent/coding/challenges'),
  exam('GET', '/api/balatalent/coding/challenges/:challengeId'),
  exam('POST', '/api/balatalent/coding/challenges/:challengeId/submissions'),
  exam('GET', '/api/balatalent/me/code-submissions'),
  // BalaTalent.ai Phase 009 coding challenge authoring (Institution surface, tenant-scoped).
  institution('GET', '/api/center/balatalent/coding/challenges'),
  institution('POST', '/api/center/balatalent/coding/challenges'),
  institution('PATCH', '/api/center/balatalent/coding/challenges/:challengeId'),
  institution('POST', '/api/center/balatalent/coding/challenges/:challengeId/status'),
  institution('POST', '/api/center/balatalent/coding/challenges/:challengeId/test-cases'),
  // BalaTalent.ai Phase 009 coding challenge platform authoring (Admin surface, Super Admin only).
  superAdmin('GET', '/api/admin/balatalent/coding/challenges'),
  superAdmin('POST', '/api/admin/balatalent/coding/challenges'),
  superAdmin('PATCH', '/api/admin/balatalent/coding/challenges/:challengeId'),
  superAdmin('POST', '/api/admin/balatalent/coding/challenges/:challengeId/status'),
  superAdmin('POST', '/api/admin/balatalent/coding/challenges/:challengeId/test-cases'),
  // BalaTalent.ai Phase 012 AI career mentor & study coach (Candidate on Exam surface, ADR-004).
  exam('GET', '/api/balatalent/mentor/status'),
  exam('GET', '/api/balatalent/mentor/sessions'),
  exam('POST', '/api/balatalent/mentor/sessions'),
  exam('GET', '/api/balatalent/mentor/sessions/:sessionId'),
  exam('POST', '/api/balatalent/mentor/sessions/:sessionId/messages'),
  exam('POST', '/api/balatalent/mentor/sessions/:sessionId/archive'),
  // BalaTalent.ai Phase 014 adult-only (18+) job & placement board (ADR-002 & ADR-004).
  exam('GET', '/api/balatalent/jobs'),
  exam('GET', '/api/balatalent/jobs/:postingId'),
  exam('POST', '/api/balatalent/jobs/:postingId/apply'),
  exam('GET', '/api/balatalent/me/job-applications'),
  exam('POST', '/api/balatalent/me/job-applications/:applicationId/withdraw'),
  institution('GET', '/api/center/balatalent/jobs'),
  institution('POST', '/api/center/balatalent/jobs'),
  institution('PATCH', '/api/center/balatalent/jobs/:postingId'),
  institution('POST', '/api/center/balatalent/jobs/:postingId/status'),
  institution('GET', '/api/center/balatalent/jobs/:postingId/applications'),
  institution('POST', '/api/center/balatalent/jobs/:postingId/applications/:applicationId/review'),
  superAdmin('GET', '/api/admin/balatalent/jobs'),
  superAdmin('POST', '/api/admin/balatalent/jobs'),
  superAdmin('PATCH', '/api/admin/balatalent/jobs/:postingId'),
  superAdmin('POST', '/api/admin/balatalent/jobs/:postingId/status'),
  superAdmin('GET', '/api/admin/balatalent/jobs/:postingId/applications'),
  superAdmin('POST', '/api/admin/balatalent/jobs/:postingId/applications/:applicationId/review'),
  // BalaTalent.ai Phase 016 CBT / MCQ skill assessment bridge (Exam, Institution & Admin).
  exam('GET', '/api/balatalent/assessments'),
  exam('POST', '/api/balatalent/assessments/:assessmentId/claim-verification'),
  exam('GET', '/api/balatalent/me/skill-verifications'),
  institution('GET', '/api/center/balatalent/assessments'),
  institution('POST', '/api/center/balatalent/assessments'),
  institution('PATCH', '/api/center/balatalent/assessments/:assessmentId'),
  institution('POST', '/api/center/balatalent/assessments/:assessmentId/status'),
  superAdmin('GET', '/api/admin/balatalent/assessments'),
  superAdmin('POST', '/api/admin/balatalent/assessments'),
  superAdmin('PATCH', '/api/admin/balatalent/assessments/:assessmentId'),
  superAdmin('POST', '/api/admin/balatalent/assessments/:assessmentId/status'),
  // BalaTalent.ai Phase 018 verified skill portfolio & public credential verification (Exam + public anonymous lookup).
  exam('GET', '/api/balatalent/me/portfolio/projects'),
  exam('POST', '/api/balatalent/me/portfolio/projects'),
  exam('PATCH', '/api/balatalent/me/portfolio/projects/:projectId'),
  exam('POST', '/api/balatalent/me/portfolio/projects/:projectId/archive'),
  exam('GET', '/api/balatalent/me/credential-tokens'),
  exam('POST', '/api/balatalent/me/credential-tokens'),
  exam('POST', '/api/balatalent/me/credential-tokens/:tokenId/revoke'),
  entry('GET', '/api/balatalent/public/credentials/:credentialCode', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: DENY, admin: DENY })),
  // BalaTalent.ai Phase 020 learner progress & institutional readiness analytics (zero-PII aggregates).
  exam('GET', '/api/balatalent/me/analytics/summary'),
  exam('GET', '/api/balatalent/me/analytics/summary/export'),
  institution('GET', '/api/center/balatalent/analytics/overview'),
  institution('GET', '/api/center/balatalent/analytics/overview/export'),
  superAdmin('GET', '/api/admin/balatalent/analytics/overview'),
  superAdmin('GET', '/api/admin/balatalent/analytics/overview/export'),
  // BalaTalent.ai Phase 028 learner & institution notifications foundation.
  exam('GET', '/api/balatalent/me/notifications'),
  exam('GET', '/api/balatalent/me/notifications/unread-summary'),
  exam('GET', '/api/balatalent/me/notifications/preferences'),
  exam('PUT', '/api/balatalent/me/notifications/preferences'),
  exam('POST', '/api/balatalent/me/notifications/read-all'),
  exam('POST', '/api/balatalent/me/notifications/:notificationId/read'),
  institution('GET', '/api/center/balatalent/notifications'),
  institution('GET', '/api/center/balatalent/notifications/unread-summary'),
  institution('GET', '/api/center/balatalent/notifications/preferences'),
  institution('PUT', '/api/center/balatalent/notifications/preferences'),
  institution('POST', '/api/center/balatalent/notifications/read-all'),
  institution('POST', '/api/center/balatalent/notifications/:notificationId/read'),
  // BalaTalent.ai Phase 036 admin notification broadcast drafts (Admin surface, Super Admin only).
  superAdmin('GET', '/api/admin/balatalent/notifications/broadcasts'),
  superAdmin('POST', '/api/admin/balatalent/notifications/broadcasts'),
  superAdmin('POST', '/api/admin/balatalent/notifications/broadcasts/:broadcastId/status'),
  // BalaTalent.ai Phase 051 structured resume builder & mock interview prep (Exam surface, Candidate).
  exam('GET', '/api/balatalent/me/tasks'),
  exam('POST', '/api/balatalent/me/tasks'),
  exam('PATCH', '/api/balatalent/me/tasks/:taskId'),
  exam('POST', '/api/balatalent/me/tasks/:taskId/archive'),
  // BalaTalent.ai Career Intelligence Phase 04: multi-step onboarding, skills & AI career roles.
  exam('GET', '/api/balatalent/me/onboarding'),
  exam('PUT', '/api/balatalent/me/onboarding'),
  exam('GET', '/api/balatalent/me/skills'),
  exam('PUT', '/api/balatalent/me/skills'),
  exam('POST', '/api/balatalent/me/skills/:skillRowId/archive'),
  exam('GET', '/api/balatalent/me/career-roles'),
  exam('POST', '/api/balatalent/me/career-roles/generate'),
  exam('PATCH', '/api/balatalent/me/career-roles/:recommendationId'),
  // BalaTalent.ai Career Intelligence Phase 05: private resume vault, AI extraction & LinkedIn import.
  exam('GET', '/api/balatalent/me/resume-files'),
  exam('POST', '/api/balatalent/me/resume-files'),
  exam('GET', '/api/balatalent/me/resume-files/:fileId/content'),
  exam('POST', '/api/balatalent/me/resume-files/:fileId/activate'),
  exam('POST', '/api/balatalent/me/resume-files/:fileId/archive'),
  exam('POST', '/api/balatalent/me/resume-files/:fileId/extract'),
  exam('GET', '/api/balatalent/me/linkedin-import/status'),
  exam('POST', '/api/balatalent/me/linkedin-import'),
  // BalaTalent.ai Career Intelligence Phase 07: external opportunity sync & 7-factor hybrid matching.
  exam('GET', '/api/balatalent/opportunities/feed'),
  exam('GET', '/api/balatalent/opportunities/providers'),
  exam('GET', '/api/balatalent/me/bookmarks'),
  exam('POST', '/api/balatalent/me/bookmarks'),
  exam('POST', '/api/balatalent/me/bookmarks/:bookmarkId/archive'),
  superAdmin('GET', '/api/admin/balatalent/opportunities/sync-runs'),
  superAdmin('POST', '/api/admin/balatalent/opportunities/sync'),
  // BalaTalent.ai Hybrid Discovery Engine Admin Controls (Phase 5).
  superAdmin('GET', '/api/admin/balatalent/discovery/overview'),
  superAdmin('GET', '/api/admin/balatalent/discovery/sources'),
  superAdmin('POST', '/api/admin/balatalent/discovery/sources'),
  superAdmin('PATCH', '/api/admin/balatalent/discovery/sources/:sourceId'),
  superAdmin('POST', '/api/admin/balatalent/discovery/sources/:sourceId/archive'),
  superAdmin('GET', '/api/admin/balatalent/discovery/jobs'),
  superAdmin('POST', '/api/admin/balatalent/discovery/jobs'),
  superAdmin('POST', '/api/admin/balatalent/discovery/jobs/:jobId/retry'),
  superAdmin('POST', '/api/admin/balatalent/discovery/enqueue-due'),
  superAdmin('POST', '/api/admin/balatalent/discovery/maintenance/dedupe'),
  superAdmin('POST', '/api/admin/balatalent/discovery/maintenance/expire'),
  // BalaTalent.ai Career Intelligence Phase 09: recruiter verification & adult-only (18+) talent discovery.
  institution('GET', '/api/center/balatalent/recruiter/profile'),
  institution('PUT', '/api/center/balatalent/recruiter/profile'),
  institution('GET', '/api/center/balatalent/recruiter/talent'),
  superAdmin('GET', '/api/admin/balatalent/recruiters'),
  superAdmin('POST', '/api/admin/balatalent/recruiters/:profileId/review'),
  superAdmin('GET', '/api/admin/balatalent/recruiter/talent'),
  exam('GET', '/api/balatalent/me/resume'),
  exam('PUT', '/api/balatalent/me/resume'),
  exam('GET', '/api/balatalent/me/resume/export'),
  exam('GET', '/api/balatalent/me/interviews'),
  exam('POST', '/api/balatalent/me/interviews'),
  exam('POST', '/api/balatalent/me/interviews/:sessionId/complete'),
  exam('POST', '/api/balatalent/me/interviews/:sessionId/archive'),
  // BalaTalent.ai Phase 054 placement-cell drives & interview slot scheduling (ADR-002 18+ adult-only).
  exam('GET', '/api/balatalent/drives'),
  exam('GET', '/api/balatalent/drives/:driveId/slots'),
  exam('POST', '/api/balatalent/drives/:driveId/slots/:slotId/book'),
  exam('POST', '/api/balatalent/me/interview-slots/:slotId/cancel'),
  institution('GET', '/api/center/balatalent/drives'),
  institution('POST', '/api/center/balatalent/drives'),
  institution('POST', '/api/center/balatalent/drives/:driveId/status'),
  institution('POST', '/api/center/balatalent/drives/:driveId/slots'),
  // Enterprise White-Label LMS Student Portal (server/whiteLabelLms/router.ts).
  entry('GET', '/api/public/portal/:slug/bootstrap', 'public_content', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/student/portal/bootstrap', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/student/portal/dashboard', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/student/portal/banners/:bannerId/track', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/student/portal/live-classes/:sessionId/reminder', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/student/portal/search', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/student/portal/notifications/mark-all-read', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('GET', '/api/student/portal/rewards', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  entry('POST', '/api/student/portal/rewards/redeem-coupon', 'auth', Object.freeze({ marketing: allow('anonymous'), exam: allow('anonymous'), institution: allow('anonymous'), admin: DENY })),
  institution('GET', '/api/institution/portal/branding'),
  institution('PATCH', '/api/institution/portal/branding'),
  institution('GET', '/api/institution/portal/banners'),
  institution('POST', '/api/institution/portal/banners'),
]);

/** The SPA catch-all route (registered only when dist/ exists) is governed by SPA_SHELL_PATHS. */
export const SPA_FALLBACK_ROUTE = Object.freeze({ method: 'GET' as const, path: '*' });

/** Client routes that may receive the SPA shell on each surface (exact, after normalisation). */
export const SPA_SHELL_PATHS: Readonly<Record<Surface, readonly string[]>> = Object.freeze({
  marketing: Object.freeze(['/', '/login', '/visitor-enquiry', '/live-meet', '/live-eclass', '/mcq-studio', '/portal', '/demo-rating', '/ngo/etest', '/utility', '/pricing', '/verify-staff', '/staff-id', '/products/ngo-erp', '/products/school-erp', '/products/lms', '/products/live-meet', '/products/online-exam', '/balatalent/verify']),
  exam: Object.freeze(['/', '/login', '/login/candidate', '/dashboard/candidate', '/sign-out/student', '/ngo/volunteer', '/ngo/staff', '/ngo/etest', '/utility', '/mcq-studio', '/portal', '/balatalent/app', '/balatalent/verify']),
  // /sign-out/institute: the Institute sign-out confirmation linked from the public site's Institute pill.
  institution: Object.freeze(['/', '/login', '/login/center', '/dashboard/center', '/sign-out/institute', '/utility', '/mcq-studio', '/portal', '/portal-admin', '/balatalent/center-authoring']),
  admin: Object.freeze(['/', '/login/official', '/dashboard/official', '/login/platform-staff', '/dashboard/platform-staff', '/balatalent/admin-authoring']),
});

/** Built static assets (dist/assets, dist/fonts) and the shell file itself; GET/HEAD only. */
export const STATIC_ASSET_PREFIXES = Object.freeze(['/assets/', '/fonts/']);
export const STATIC_SHELL_FILE = '/index.html';

// --- Express-compatible matching -------------------------------------------

const ROUTE_PATTERN = /^(?:\/(?:[A-Za-z0-9_-]+|:[A-Za-z][A-Za-z0-9_]*))+$/;

/**
 * Compiles a registered route pattern the way Express 4 (path-to-regexp 0.1.x) does with
 * sensitive=false, strict=false, end=true: case-insensitive, one optional trailing slash, ":param"
 * matches one non-empty segment. Throws for any pattern outside that subset (no silent approximation).
 */
export function compileRoutePattern(pattern: string): RegExp {
  if (!ROUTE_PATTERN.test(pattern)) throw new Error(`unsupported route pattern: ${pattern}`);
  const body = pattern
    .split('/')
    .slice(1)
    .map((segment) => (segment.startsWith(':') ? '(?:\\/([^/]+?))' : `\\/${segment}`))
    .join('');
  return new RegExp(`^${body}\\/?$`, 'i');
}

const COMPILED_POLICY: ReadonlyArray<{ entry: RoutePolicyEntry; regexp: RegExp }> = Object.freeze(
  ROUTE_POLICY.map((policyEntry) => ({ entry: policyEntry, regexp: compileRoutePattern(policyEntry.path) })),
);

export type PathParseResult = { ok: true; path: string } | { ok: false; reason: 'empty' | 'not_absolute' | 'duplicate_separator' | 'encoded_separator' | 'dot_segment' | 'invalid_character' };

/**
 * Extracts the raw path (no decoding) from a request target and rejects spellings that could be
 * used to confuse matching: duplicate separators, encoded "/" or "\", backslashes, NUL/control
 * characters and "." / ".." segments. Query string and fragment are ignored.
 */
export function parseRequestPath(target: unknown): PathParseResult {
  if (typeof target !== 'string' || target.length === 0) return { ok: false, reason: 'empty' };
  const end = target.search(/[?#]/);
  const path = end === -1 ? target : target.slice(0, end);
  if (path.length === 0) return { ok: false, reason: 'empty' };
  if (!path.startsWith('/')) return { ok: false, reason: 'not_absolute' };
  if (/[\u0000-\u001f\u007f\s\\]/.test(path)) return { ok: false, reason: 'invalid_character' };
  if (/%(?:2f|5c|00)/i.test(path)) return { ok: false, reason: 'encoded_separator' };
  if (path.includes('//')) return { ok: false, reason: 'duplicate_separator' };
  if (path.split('/').some((segment) => segment === '.' || segment === '..' || /^%2e(?:%2e)?$/i.test(segment) || /^\.%2e$|^%2e\.$/i.test(segment))) {
    return { ok: false, reason: 'dot_segment' };
  }
  return { ok: true, path };
}

/** First policy entry whose method and Express-compatible pattern match (HEAD uses GET). */
export function matchRoutePolicy(method: string, path: string): RoutePolicyEntry | null {
  const normalized = typeof method === 'string' ? method.toUpperCase() : '';
  const effective = normalized === 'HEAD' ? 'GET' : normalized;
  for (const { entry: policyEntry, regexp } of COMPILED_POLICY) {
    if (policyEntry.method === effective && regexp.test(path)) return policyEntry;
  }
  return null;
}

// --- Request decision -------------------------------------------------------

export type RequestCategory = 'api_route' | 'static_asset' | 'spa_shell' | 'options' | 'unknown_api' | 'unknown_path' | 'malformed' | 'unknown_surface' | 'method_not_allowed';

export type RequestDecision =
  | { outcome: 'allow'; status: 200; category: 'api_route' | 'static_asset' | 'spa_shell'; auth: AuthRequirement; entry?: RoutePolicyEntry }
  | { outcome: 'deny'; status: 404 | 421; category: RequestCategory; entry?: RoutePolicyEntry; reason: string }
  | { outcome: 'unauthenticated'; status: 401; category: 'api_route'; entry: RoutePolicyEntry }
  | { outcome: 'unresolved'; status: 404; category: 'api_route'; entry: RoutePolicyEntry; question: string };

const SAFE_METHODS = ['GET', 'HEAD'];
const KNOWN_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

/** The decision for an already-matched policy entry on a known surface (unknown access → deny). */
export function decideForEntry(surface: Surface, policyEntry: RoutePolicyEntry): RequestDecision {
  const access = isSurface(surface) ? policyEntry.access[surface] : undefined;
  switch (access?.decision) {
    case 'allow':
      return { outcome: 'allow', status: 200, category: 'api_route', auth: access.auth, entry: policyEntry };
    case 'unauthenticated':
      return { outcome: 'unauthenticated', status: 401, category: 'api_route', entry: policyEntry };
    case 'unresolved':
      return { outcome: 'unresolved', status: 404, category: 'api_route', entry: policyEntry, question: access.question };
    default:
      return { outcome: 'deny', status: 404, category: 'api_route', entry: policyEntry, reason: `not available on the ${String(surface)} surface` };
  }
}

/**
 * The surface route policy (v1.4 §8): a request target either matches an explicit classification
 * for the receiving surface or fails closed. Unknown surface → 421; everything else unmatched → 404.
 * Authentication and roles are still enforced by the existing guards; this is the surface layer.
 */
export function decideRequest(surface: unknown, method: unknown, target: unknown): RequestDecision {
  if (!isSurface(surface)) return { outcome: 'deny', status: 421, category: 'unknown_surface', reason: 'unknown surface' };
  const verb = typeof method === 'string' ? method.toUpperCase() : '';
  if (!KNOWN_METHODS.includes(verb)) return { outcome: 'deny', status: 404, category: 'method_not_allowed', reason: 'method not allowed' };
  const parsed = parseRequestPath(target);
  if (!parsed.ok) return { outcome: 'deny', status: 404, category: 'malformed', reason: parsed.reason };
  if (verb === 'OPTIONS') return { outcome: 'deny', status: 404, category: 'options', reason: 'no CORS or preflight is served; same-origin only' };
  const { path } = parsed;

  if (/^\/api(?:\/|$)/i.test(path)) {
    const policyEntry = matchRoutePolicy(verb, path);
    if (!policyEntry) return { outcome: 'deny', status: 404, category: 'unknown_api', reason: 'unclassified API route' };
    return decideForEntry(surface, policyEntry);
  }

  if (!SAFE_METHODS.includes(verb)) return { outcome: 'deny', status: 404, category: 'unknown_path', reason: 'non-API paths are read-only' };
  if (STATIC_ASSET_PREFIXES.some((prefix) => path.startsWith(prefix) && path.length > prefix.length && !path.endsWith('/')) || path === STATIC_SHELL_FILE || path === '/favicon.ico' || (surface !== 'admin' && path === '/sw.js') || (surface === 'marketing' && (path === '/robots.txt' || path === '/sitemap.xml'))) {
    return { outcome: 'allow', status: 200, category: 'static_asset', auth: 'anonymous' };
  }
  const shellPath = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  if (
    SPA_SHELL_PATHS[surface].some((allowed) => allowed.toLowerCase() === shellPath.toLowerCase())
    || (surface === 'marketing' && /^\/i\/[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/i.test(shellPath))
    || (surface !== 'admin' && /^\/mcq-studio\/channel\/[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/i.test(shellPath))
    || (surface !== 'admin' && /^\/mcq-studio\/[a-z0-9-]+\/(?:t-[a-z0-9-]+|[a-z0-9-]+-[a-f0-9]{6})$/i.test(shellPath))
    || (surface !== 'admin' && /^\/(?!(?:i|ngo|products|login|dashboard|sign-out|api)\/)[a-z0-9-]+\/t-[a-z0-9-]+$/i.test(shellPath))
    || (surface !== 'admin' && /^\/portal(?:\/[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])?)?\/?$/i.test(shellPath))
  ) {
    return { outcome: 'allow', status: 200, category: 'spa_shell', auth: 'anonymous' };
  }
  return { outcome: 'deny', status: 404, category: 'unknown_path', reason: 'unclassified path' };
}

/** P1-B narrow exception: the in-container health probe (loopback peer) may call GET/HEAD /api/health. */
export function isInternalHealthProbe(method: unknown, target: unknown): boolean {
  const verb = typeof method === 'string' ? method.toUpperCase() : '';
  if (!SAFE_METHODS.includes(verb)) return false;
  const parsed = parseRequestPath(target);
  if (!parsed.ok) return false;
  return matchRoutePolicy(verb, parsed.path)?.internalProbe === true;
}

/** Routes with an open owner decision (fail closed until resolved). */
export function unresolvedPolicyRows(): Array<{ method: RouteMethod; path: string; surfaces: Surface[]; question: string }> {
  return ROUTE_POLICY.flatMap((policyEntry) => {
    const surfaces = SURFACES.filter((surface) => policyEntry.access[surface].decision === 'unresolved');
    if (surfaces.length === 0) return [];
    const access = policyEntry.access[surfaces[0]] as { question: string };
    return [{ method: policyEntry.method, path: policyEntry.path, surfaces, question: access.question }];
  });
}
