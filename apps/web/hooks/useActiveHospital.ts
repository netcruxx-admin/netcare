'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useGetCurrentHospitalQuery, type HospitalPublicConfig } from '@/store/api';
import { hospitalConfigCache } from '@/lib/hospitalConfigCache';
import { currentSubdomain } from '@/lib/tenant';

/**
 * The active tenant: this browser's cached copy at once, the backend's live
 * answer as soon as it lands.
 *
 * `GET /hospitals/current` is public and resolves the tenant from the request
 * host's subdomain, so this works on the signed-out pages (landing, login,
 * register, shared report links) as well as inside the dashboard.
 *
 * Public means narrow: branding and feature flags, no legal identity. A screen
 * that needs the registered detail is by definition a signed-in one and should
 * read `GET /hospitals/me/settings` instead.
 *
 * Cache-first, because waiting on the network for the name and colours is what
 * made every branded screen paint in the platform's defaults and then jump to
 * the hospital's: a returning visitor now gets the right branding on the first
 * frame, and a changed logo or colour quietly replaces the cached one when the
 * live answer arrives. Only a browser that has never seen this hospital has to
 * wait — `loadState` says so, and BrandGate shows the loader for exactly that.
 *
 * Returns a blank-but-shaped hospital while nothing is known so callers can
 * read fields without null-checking every one.
 */
const PLACEHOLDER: HospitalPublicConfig = {
  id: '',
  name: '',
  subdomain: '',
  category: '',
  tagline: '',
  currency: 'INR',
  modules: {},
  theme: {},
  logoUrl: '',
  landingPageHtml: '',
  status: '',
};

/**
 * - `pending`     — nothing to brand with yet: server render, or a first visit
 *                   whose request is still in flight.
 * - `platform`    — not a hospital subdomain; the platform's own branding.
 * - `ready`       — a hospital config is known (cached or live).
 * - `unavailable` — a hospital subdomain whose config could not be loaded and
 *                   was never cached: unknown subdomain, or the API is down.
 */
export type HospitalLoadState = 'pending' | 'platform' | 'ready' | 'unavailable';

const noopSubscribe = () => () => {};

export function useActiveHospital(): HospitalPublicConfig & {
  /** No config known yet — kept for callers that predate `loadState`. */
  isLoading: boolean;
  loadState: HospitalLoadState;
  /** On a hospital subdomain (false on the server and the platform host). */
  isTenant: boolean;
} {
  // The host is only knowable in the browser. Reading it through
  // useSyncExternalStore gives the server render (and hydration) a definite
  // "don't know yet", then the real answer on the very next render — instead of
  // a mount effect that leaves one committed frame of the wrong page.
  const host = useSyncExternalStore(noopSubscribe, () => currentSubdomain() ?? '', () => null);
  const subdomain = host || null;

  const cached = useSyncExternalStore(
    hospitalConfigCache.subscribe,
    () => hospitalConfigCache.get(subdomain),
    () => null,
  );
  const { data, isError } = useGetCurrentHospitalQuery(undefined, { skip: !subdomain });

  // Every fresh answer becomes the next visit's first frame.
  useEffect(() => {
    if (subdomain && data) hospitalConfigCache.set(subdomain, data);
  }, [subdomain, data]);

  const config = data ?? cached ?? null;
  const loadState: HospitalLoadState =
    host === null ? 'pending'
    : !subdomain ? 'platform'
    : config ? 'ready'
    : isError ? 'unavailable'
    : 'pending';

  return {
    ...(config ?? PLACEHOLDER),
    isLoading: loadState === 'pending',
    loadState,
    isTenant: !!subdomain,
  };
}
