'use client';

import Image from 'next/image';
import { BrandGate } from '@/components/BrandGate';
import { SandboxedHtmlFrame } from '@/components/SandboxedHtmlFrame';
import { HospitalLandingPage } from '@/components/hospitals/HospitalLandingPage';
import { Button } from '@/components/ui/button';
import { useActiveHospital } from '@/hooks/useActiveHospital';

/**
 * A hospital subdomain's `/`: its admin-authored HTML in a sandboxed frame
 * when it has some, the default branded `HospitalLandingPage` otherwise.
 *
 * Served from /hospital-home by middleware.ts, so the server-rendered frame is
 * BrandGate's loader rather than the platform's marketing page. With the
 * hospital's config cached from an earlier visit, the page renders on the
 * first frame and the loader never shows.
 */
export function TenantHome() {
  return (
    <BrandGate>
      <TenantHomeContent />
    </BrandGate>
  );
}

function TenantHomeContent() {
  const hospital = useActiveHospital();

  // Not a hospital host at all — /hospital-home typed on the platform's own
  // domain, which redirects home. Nothing to render meanwhile.
  if (hospital.loadState === 'platform') return null;
  if (hospital.loadState === 'unavailable') return <HospitalUnavailable />;

  // Whitespace is not a page: an admin who cleared the textarea down to a
  // newline should get the default, not an empty frame.
  if (hospital.landingPageHtml.trim()) {
    return (
      <SandboxedHtmlFrame
        html={hospital.landingPageHtml}
        title={hospital.name}
        className="block w-full h-screen border-0"
      />
    );
  }

  return <HospitalLandingPage hospital={hospital} />;
}

/** A subdomain whose hospital config could not be loaded. Deliberately says
 *  nothing about *why* — "no such hospital" and "server down" look the same to
 *  a visitor, and naming which one it is would confirm whether a subdomain
 *  exists to anyone probing for them. */
function HospitalUnavailable() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-cyan-50 via-white to-teal-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 space-y-6 border border-cyan-100 text-center">
        <Image src="/logo/logo-full.png" alt="NetCare" width={80} height={80} className="w-20 h-20 object-contain mx-auto" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">This page isn&apos;t available</h1>
          <p className="text-slate-600 text-sm">
            We couldn&apos;t load this hospital&apos;s page. Check the address, or try again in a moment.
          </p>
        </div>
        <Button variant="brand" className="w-full" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
