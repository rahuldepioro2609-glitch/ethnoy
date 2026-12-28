import type { PortalRole } from '../components/RolePortal';

export type PortalSurface = 'marketing' | 'exam' | 'institution' | 'admin';
export type SurfaceHostnames = Record<PortalSurface, string>;
/**
 * What GET /api/surface-hostnames returns. Public surfaces omit `admin`: the public site never learns
 * or links the private Admin hostname. Only the Admin surface returns all four.
 */
export type DisclosedSurfaceHostnames = Partial<Record<PortalSurface, string>>;

/** Keep the Institute link on this machine when using the read-only live Institute preview. */
export function surfaceHostnamesForLocalInstitutePreview(
  hostnames: DisclosedSurfaceHostnames,
  currentHostname: string,
  previewEnabled: boolean,
): DisclosedSurfaceHostnames {
  const hostname = currentHostname.toLowerCase();
  if (!previewEnabled || !['localhost', '127.0.0.1'].includes(hostname)) return hostnames;
  return { ...hostnames, marketing: hostname, institution: hostname };
}

export type InstituteSignOutViewState = 'checking' | 'wrong_surface' | 'signed_out' | 'confirm';

/** A display hint is never enough to sign out; verify both the owning host and its live Institute session. */
export function instituteSignOutViewState(input: {
  authLoading: boolean;
  hostnames: DisclosedSurfaceHostnames | null;
  currentHostname: string;
  accountRole?: PortalRole | null;
}): InstituteSignOutViewState {
  if (input.authLoading || !input.hostnames) return 'checking';
  if (input.hostnames.institution?.toLowerCase() !== input.currentHostname.toLowerCase()) return 'wrong_surface';
  if (input.accountRole !== 'center') return 'signed_out';
  return 'confirm';
}

export function studentSignOutViewState(input: {
  authLoading: boolean;
  hostnames: DisclosedSurfaceHostnames | null;
  currentHostname: string;
  accountRole?: PortalRole | null;
}): InstituteSignOutViewState {
  if (input.authLoading || !input.hostnames) return 'checking';
  if (input.hostnames.exam?.toLowerCase() !== input.currentHostname.toLowerCase()) return 'wrong_surface';
  if (input.accountRole !== 'candidate') return 'signed_out';
  return 'confirm';
}

const ROLE_SURFACE: Readonly<Record<PortalRole, PortalSurface>> = Object.freeze({
  candidate: 'exam',
  center: 'institution',
  official: 'admin',
});

/** Admin sign-in page; the landing page of the Admin host. */
export const ADMIN_HOME_PATH = '/login/official';

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

/** Dedicated custom domains mapped directly to a single published partner site at `/`. */
export const CUSTOM_SITE_DOMAIN_SLUGS: Readonly<Record<string, string>> = Object.freeze({
  'growindiango.org': 'growindiango',
  'www.growindiango.org': 'growindiango',
});

export function customSiteSlugForHostname(hostname: string): string | null {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  return CUSTOM_SITE_DOMAIN_SLUGS[normalized] ?? null;
}

export function surfaceForRole(role: PortalRole): PortalSurface {
  return ROLE_SURFACE[role];
}

export function requiredSurfaceForPath(pathname: string): PortalSurface | null {
  if (pathname === '/' || pathname === '/index.html') return 'marketing';
  if (/^\/sign-out\/institute\/?$/.test(pathname)) return 'institution';
  if (/^\/sign-out\/student\/?$/.test(pathname)) return 'exam';
  // Settings & Support: public certificate check (owner decision 2026-11-29).
  if (/^\/verify-certificate\/?$/.test(pathname)) return 'marketing';
  // Marketing Management: public shareable visitor / free demo enquiry form.
  if (/^\/visitor-enquiry\/?$/.test(pathname)) return 'marketing';
  // ELTNOY Technology Live Meet portal (Employees, Trainee, Demo Account).
  if (/^\/live-meet\/?$/.test(pathname)) return 'marketing';
  // ELTNOY Live E-Class portal (Academy & School Only — Monthly/Yearly fees + Recording Credits).
  if (/^\/live-eclass\/?$/.test(pathname)) return 'marketing';
  // MCQCast works on marketing (public), exam (student/educator), and institution (center) surfaces.
  if (/^\/mcq-studio(?:\/channel\/[^/]+)?\/?$/i.test(pathname)) return null;
  // Post-demo company rating page (emailed after live demo completion).
  if (/^\/demo-rating\/?$/.test(pathname)) return 'marketing';
  // Dedicated Pricing page.
  if (/^\/pricing\/?$/.test(pathname)) return 'marketing';
  // Public Staff ID Online Verification page.
  if (/^\/(?:verify-staff|staff-id)\/?$/.test(pathname)) return 'marketing';
  // Product Showcase pages (NGO ERP, School ERP, LMS, Live Meet, Online Exam).
  if (/^\/products\/(ngo-erp|school-erp|lms|live-meet|online-exam)\/?$/.test(pathname)) return 'marketing';
  // My Website: institute public websites (one shared template) live on the public site at /i/<username>.
  if (/^\/i\/[^/]+\/?$/.test(pathname)) return 'marketing';
  // NGO Volunteer & Staff Portals: separate login & dashboard on the exam surface.
  if (/^\/ngo\/volunteer\/?$/.test(pathname)) return 'exam';
  if (/^\/ngo\/staff\/?$/.test(pathname)) return 'exam';
  // BalaTalent.ai Learner Workspace lives on the Exam (Student) surface.
  if (/^\/balatalent\/app\/?$/i.test(pathname)) return 'exam';
  // BalaTalent.ai Public Credential Verification works on marketing & exam surfaces (zero-PII).
  if (/^\/balatalent\/verify\/?$/i.test(pathname)) return null;
  // BalaTalent.ai Institution & Super Admin Authoring Consoles live on their respective surfaces.
  if (/^\/balatalent\/center-authoring\/?$/i.test(pathname)) return 'institution';
  if (/^\/balatalent\/admin-authoring\/?$/i.test(pathname)) return 'admin';
  // SM-1 Platform Staff sign-in and dashboard (src/utils/staffAccess.ts) belong to the Admin surface.
  if (/^\/(?:login|dashboard)\/platform-staff\/*$/.test(pathname)) return 'admin';
  const role = pathname.match(/^\/(?:login|dashboard)\/(candidate|center|official)(?:\/|$)/)?.[1] as PortalRole | undefined;
  return role ? surfaceForRole(role) : null;
}

/** Return the same URL on the target surface, preserving protocol, port, path, query and fragment. */
export function urlForSurface(href: string, surface: PortalSurface, hostnames: DisclosedSurfaceHostnames): string | null {
  const hostname = hostnames[surface];
  if (typeof hostname !== 'string' || !HOSTNAME.test(hostname)) return null;
  const target = new URL(href);
  if (target.hostname.toLowerCase() === hostname.toLowerCase()) return null;
  target.hostname = hostname;
  return target.toString();
}

export type SurfaceNavigationPlan =
  /** Render the page here. For an Admin page this means the server confirmed this is the Admin host. */
  | { action: 'stay' }
  /** Move the same URL to the surface that owns the role's session cookie. */
  | { action: 'redirect'; url: string }
  /** On the Admin host, a page that is not an Admin page: show Admin sign-in instead of public content. */
  | { action: 'admin_home' }
  /** An Admin-only page requested anywhere but the Admin host. Public hosts never route to Admin. */
  | { action: 'not_found' }
  /** The configured hostname for the required surface is missing or malformed. */
  | { action: 'invalid' };

/**
 * Decide where the current page belongs. `required` is the surface the path needs (null: any surface,
 * or not yet known). Fails closed: an Admin page stays only when this host IS the disclosed Admin host.
 */
export function planSurfaceNavigation(href: string, required: PortalSurface | null, hostnames: DisclosedSurfaceHostnames): SurfaceNavigationPlan {
  const current = new URL(href).hostname.toLowerCase();
  const onAdminHost = typeof hostnames.admin === 'string' && hostnames.admin.toLowerCase() === current;
  if (required === 'admin') return onAdminHost ? { action: 'stay' } : { action: 'not_found' };
  if (onAdminHost && (required === null || required === 'marketing')) return { action: 'admin_home' };
  if (required === null) return { action: 'stay' };
  if (required === 'marketing' && customSiteSlugForHostname(current)) return { action: 'stay' };
  if (hostnames[required]?.toLowerCase() === current) return { action: 'stay' };
  const url = urlForSurface(href, required, hostnames);
  return url ? { action: 'redirect', url } : { action: 'invalid' };
}
