'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import { useActiveHospital } from '@/hooks/useActiveHospital';

/**
 * Holds a branded screen back until there is branding to paint it with.
 *
 * Every screen that wears a hospital's name, logo and colours (landing, login,
 * register, password pages, the dashboard shell) used to render in the
 * platform's defaults and then jump to the hospital's once GET
 * /hospitals/current answered — a visible re-layout on every load. With the
 * config cached per browser (useActiveHospital), that only happens on a first
 * visit; this shows BrandLoader for exactly that case and renders the screen
 * already branded otherwise.
 *
 * Only branding waits here. A screen loading its own data keeps its usual
 * in-page Spinner.
 */
export function BrandGate({ children }: { children: React.ReactNode }) {
  const { loadState } = useActiveHospital();
  const pending = loadState === 'pending';

  // Fade the screen in only when the loader was actually seen: a cached
  // visit renders straight away and should not flicker in on every navigation.
  const [loaderShown, setLoaderShown] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setLoaderShown(true), LOADER_DELAY_MS);
    return () => clearTimeout(t);
  }, [pending]);

  if (pending) return <BrandLoader />;
  return <div className={loaderShown ? 'brand-reveal' : undefined}>{children}</div>;
}

/** Matches the CSS delay on `.brand-loader` in globals.css. */
const LOADER_DELAY_MS = 200;

/**
 * The full-screen wait for a hospital's branding.
 *
 * It never knows the hospital's colours or logo — if those were known there
 * would be nothing to wait for — so it is deliberately the platform's own
 * mark on a calm background, the one look that is correct whichever hospital
 * turns out to own the page. Invisible for its first 200 ms (see
 * `.brand-loader`), so a fast answer swaps straight to the screen with no
 * flash of loader in between.
 */
export function BrandLoader({ message = 'Preparing your workspace…' }: { message?: string }) {
  const gradientId = useId();
  return (
    <div
      role="status"
      aria-live="polite"
      className="brand-loader fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-gradient-to-br from-slate-50 via-white to-slate-100 px-6"
    >
      <div className="relative w-28 h-28 flex items-center justify-center">
        <svg
          viewBox="0 0 112 112"
          aria-hidden
          className="absolute inset-0 w-full h-full motion-safe:animate-spin motion-reduce:animate-pulse [animation-duration:1.4s]"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--brand-blue)" />
              <stop offset="100%" stopColor="var(--brand-teal)" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r="52" fill="none" stroke="rgb(226 232 240)" strokeWidth="3" />
          <circle
            cx="56"
            cy="56"
            r="52"
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="82 245"
          />
        </svg>
        <div className="w-20 h-20 rounded-full bg-white shadow-lg shadow-slate-200/70 flex items-center justify-center">
          <Image src="/logo/logo-icon.png" alt="" width={56} height={56} className="w-14 h-14 object-contain" priority />
        </div>
      </div>
      <p className="text-sm font-medium text-slate-500 tracking-wide">{message}</p>
    </div>
  );
}
