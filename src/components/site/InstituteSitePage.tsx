// Public route eltnoy.com/i/<username>: resolves the Institute by username and renders the shared template.
import React, { useEffect, useState } from 'react';
import { checkUsername, siteUrl } from '../../utils/instituteWebsite';
import { customSiteSlugForHostname, urlForSurface, type DisclosedSurfaceHostnames } from '../../utils/surfaceNavigation';
import { isGrowIndiaSlug } from '../../utils/razorpayCheckout';
import { InstituteSite, type SiteData } from './InstituteSite';
import { PublicLaunchPortalOverlay } from './PublicLaunchPortalOverlay';

type State = { kind: 'loading' } | { kind: 'found'; data: SiteData } | { kind: 'not_found' } | { kind: 'error'; message: string };

function setPageFavicon(href: string) {
  if (typeof document === 'undefined') return;
  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  const isSvg = href.toLowerCase().endsWith('.svg');
  for (const rel of rels) {
    let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    if (rel !== 'apple-touch-icon') {
      link.type = isSvg ? 'image/svg+xml' : 'image/png';
    }
    link.href = href;
  }
}

export const InstituteSitePage: React.FC<{ username: string; onHome: () => void }> = ({ username, onHome }) => {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [candidatePortal, setCandidatePortal] = useState(() => (
    typeof window !== 'undefined' ? `${window.location.origin}/login/candidate` : '/login/candidate'
  ));
  const check = checkUsername(username);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (customSiteSlugForHostname(window.location.hostname) === 'growindiango') {
      setPageFavicon('/assets/grow-india-logo.svg');
      document.title = 'Growindia Education and Social Welfare Foundation';
    }
    return () => {
      if (customSiteSlugForHostname(window.location.hostname) !== 'growindiango') {
        setPageFavicon('/assets/eltnoy-logo.png');
      }
    };
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const fallback = `${window.location.origin}/login/candidate`;
    fetch('/api/surface-hostnames', { credentials: 'omit' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Surface hostnames are unavailable.');
        return response.json() as Promise<{ hostnames: DisclosedSurfaceHostnames }>;
      })
      .then(({ hostnames }) => {
        if (!active) return;
        const onCustomDomain = Boolean(customSiteSlugForHostname(window.location.hostname));
        if (!onCustomDomain && check.ok && hostnames.marketing && window.location.hostname !== hostnames.marketing && window.location.hostname !== `www.${hostnames.marketing}`) {
          window.location.replace(siteUrl(check.username, hostnames.marketing));
          return;
        }
        setCandidatePortal(urlForSurface(fallback, 'exam', hostnames) ?? fallback);
      })
      .catch(() => { if (active) setCandidatePortal(fallback); });
    return () => { active = false; };
  }, [check.ok ? check.username : '']);
  useEffect(() => {
    if (!check.ok) { setState({ kind: 'not_found' }); return; }
    let active = true;
    setState({ kind: 'loading' });
    fetch(`/api/public/sites/${encodeURIComponent(check.username)}`, { credentials: 'omit' })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 404) { setState({ kind: 'not_found' }); return; }
        if (!response.ok) throw new Error(response.status === 429 ? 'Too many requests. Try again in a minute.' : 'The website could not be loaded.');
        const data = (await response.json()) as SiteData;
        const onCustomDomain = Boolean(customSiteSlugForHostname(window.location.hostname));
        const isGrowIndia = isGrowIndiaSlug(data.site.username);
        document.title = onCustomDomain || data.site.brandingRemoved || isGrowIndia
          ? (data.site.title || data.institute?.name || 'Website')
          : `${data.site.title || data.institute?.name || 'Organisation'} | ELTNOY`;
        const faviconHref = data.media.logo
          ? `/api/public/sites/${encodeURIComponent(data.site.username)}/media/${encodeURIComponent(data.media.logo)}`
          : (isGrowIndia ? '/assets/grow-india-logo.svg' : '/assets/eltnoy-logo.png');
        setPageFavicon(faviconHref);
        setState({ kind: 'found', data });
      })
      .catch((error: unknown) => { if (active) setState({ kind: 'error', message: error instanceof Error ? error.message : 'The website could not be loaded.' }); });
    return () => { active = false; };
  }, [check.ok ? check.username : '']);

  if (state.kind === 'found') {
    return (
      <>
        <PublicLaunchPortalOverlay
          username={state.data.site.username}
          organisationName={state.data.institute?.name || state.data.site.title || 'Organisation'}
        />
        <InstituteSite data={state.data} candidatePortal={candidatePortal} mediaUrl={(id) => `/api/public/sites/${encodeURIComponent(state.data.site.username)}/media/${encodeURIComponent(id)}`} />
      </>
    );
  }
  return (
    <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted px-4">
      <div className="max-w-md rounded-2xl border border-brand-100 bg-white p-6 text-center shadow-sm" role={state.kind === 'error' ? 'alert' : 'status'}>
        {state.kind === 'loading' ? <p className="text-sm text-slate-600">Loading the organisation website…</p> : <>
          <h1 className="text-xl font-black text-eltnoy-navy-800">{state.kind === 'not_found' ? 'Website not found' : 'Something went wrong'}</h1>
          <p className="mt-2 text-sm text-slate-600">{state.kind === 'not_found' ? 'No live institute website has this address. It may not be published yet.' : state.message}</p>
          <button type="button" onClick={onHome} className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white">Go to ELTNOY home</button>
        </>}
      </div>
    </main>
  );
};
