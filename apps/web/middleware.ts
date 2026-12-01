import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { tenantLabelFromHost } from '@/lib/tenant';

// Keep in sync with platformOnlyPaths in lib/roles.ts.
// Inlined here to avoid pulling lucide-react icons into the edge runtime.
const platformOnlyPaths = [
  '/dashboard/hospitals',
  '/dashboard/roles',
  '/dashboard/setup',
  '/dashboard/departments',
];

// Keeps the platform console off tenant subdomains.
//
// The platform screens belong to the operator, not to any hospital, so reaching
// them from hospA.netcare.co.in is always a mistake — either a stale bookmark or
// someone probing. This is defence in depth rather than the access control
// itself: the backend gates those endpoints on `hospitals.manage` and would
// refuse a tenant admin anyway. What this adds is that the URL stops *looking*
// like it belongs to the hospital.

/** Where a hospital subdomain's `/` is served from. See the rewrite below. */
const HOSPITAL_HOME = '/hospital-home';

export function middleware(request: NextRequest) {
  // The same function the browser uses (lib/tenant.ts), so this and the page
  // can never disagree about whether a host is a hospital.
  const subdomain = tenantLabelFromHost(request.headers.get('host') ?? '');
  const { pathname } = request.nextUrl;

  // `/` is the platform's marketing page, prerendered once for every host. On
  // a hospital subdomain that meant the platform page painted first and was
  // swapped for the hospital's a moment later. Serving the hospital's own
  // route instead (same URL in the address bar) means its first frame is the
  // hospital's loader, never somebody else's page.
  if (subdomain && pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = HOSPITAL_HOME;
    return NextResponse.rewrite(url);
  }

  const isPlatformPath = platformOnlyPaths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (isPlatformPath && subdomain) {
    // Send them to the platform's own host. Derived by dropping the tenant
    // label rather than hardcoded, so this works on localhost and in production
    // without branching — the previous version rewrote the host to "localhost"
    // literally, which redirected production users onto their own machine.
    const url = request.nextUrl.clone();
    const hostname = (request.headers.get('host') ?? '').split(':')[0];
    url.hostname = hostname.split('.').slice(1).join('.') || hostname;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
