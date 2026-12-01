'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { TenantHome } from '@/components/hospitals/TenantHome';
import { useActiveHospital } from '@/hooks/useActiveHospital';

/**
 * What a hospital subdomain's `/` actually serves — middleware.ts rewrites to
 * it, so the address bar still reads `/`. Its own route so that its
 * prerendered first frame is the hospital's loader rather than the platform's
 * marketing page, which is what `/` prerenders as.
 *
 * Reached on the platform's own host only by typing the path; there is no
 * hospital to show there, so it hands over to the real front page.
 */
export default function HospitalHomePage() {
  const router = useRouter();
  const { loadState } = useActiveHospital();

  useEffect(() => {
    if (loadState === 'platform') router.replace('/');
  }, [loadState, router]);

  return <TenantHome />;
}
