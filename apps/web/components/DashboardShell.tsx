'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LogOut, Menu, MonitorSmartphone, ShieldCheck, X, Search } from 'lucide-react';
import Image from 'next/image';
import { authStorage } from '@/lib/auth';
import { currentSubdomain } from '@/lib/tenant';
import { hospitalThemeCache } from '@/lib/hospitalTheme';
import type { HospitalModules } from '@/lib/types';
import {
  doctorRole,
  navRoutesForRole,
  patientRole,
  portalTitleForRole,
  routeLabel,
  superadminRole,
  type PermissionGrant,
} from '@/lib/roles';
import {
  useGetCurrentHospitalQuery,
  useListConsentPurposesQuery,
  useListConsentsQuery,
  useListHospitalsQuery,
  useLogoutAllMutation,
  useLogoutMutation,
  useMeQuery,
} from '@/store/api';
import { CommandPalette } from '@/components/CommandPalette';
import { useCareContext } from '@/hooks/useCareContext';
import { Spinner } from '@/components/ui/spinner';
import { Button, brandGradient } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function DashboardShell({
  role,
  userName,
  title,
  subtitle,
  loading,
  children,
}: {
  /** Role code of the signed-in user; drives the sidebar via the route table. */
  role: string;
  userName: string;
  title: string;
  subtitle?: string;
  /**
   * Renders the spinner in place of `children`. The chrome — sidebar, header,
   * title — is already known before the data is, so a screen that is still
   * loading sets this instead of returning a second, duplicate shell.
   */
  loading?: boolean;
  /** Optional: a shell that is only ever `loading` has nothing to wrap. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [logoutMutation] = useLogoutMutation();
  const [logoutAllMutation, { isLoading: loggingOutAll }] = useLogoutAllMutation();
  const [open, setOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // Read the session synchronously so the sidebar is correct on the very first
  // render — no useEffect delay, no blank-then-populated flash.
  const [storedSession] = useState(() => authStorage.getSession());
  const storedGrants: PermissionGrant[] | undefined = storedSession?.permissions;

  // Same idea for the tenant's brand colours: read whatever this browser last
  // saw for this subdomain synchronously, so the first frame already paints
  // in it instead of the generic default while GET /hospitals/current is
  // still in flight — see lib/hospitalTheme.ts.
  const subdomain = currentSubdomain();
  const [cachedTheme] = useState(() =>
    role === superadminRole ? null : hospitalThemeCache.get(subdomain),
  );

  // Live permissions from the server. Refetched when the cached copy is older
  // than 30s or the window refocuses, so a revoked permission leaves the sidebar
  // without a re-login — without re-fetching on every single navigation. The
  // backend re-checks on every request regardless; this only drives the menu.
  const { data: meData } = useMeQuery(undefined, { refetchOnMountOrArgChange: 30, refetchOnFocus: true });

  // Hospital selector for superadmin — preserves ?h= across nav clicks.
  const { data: allHospitals = [] } = useListHospitalsQuery(undefined, { skip: role !== superadminRole });
  const selectedHospitalId = searchParams.get('h') ?? '';

  const handleHospitalChange = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set('h', id);
    else params.delete('h');
    router.push(`${pathname}?${params.toString()}`);
  };

  // Active tenant branding from the real backend (skipped for superadmin).
  const { data: hospitalData, isLoading: hospitalLoading } = useGetCurrentHospitalQuery(undefined, { skip: role === superadminRole });
  const hospital = role === superadminRole
    // The platform wordmark is our own: navy → teal, exactly as "Net"/"Care" render in the logo.
    // The platform console is ours; a tenant's logo would be wrong here even
    // when one is selected in the ?h= picker.
    ? { id: '', name: 'NetCare Platform', logoUrl: '', theme: { primary: '#00346e', primaryDark: '#019695' }, modules: {} as Partial<HospitalModules> }
    : {
      id: hospitalData?.id ?? '',
      name: hospitalData?.name ?? '…',
      logoUrl: hospitalData?.logoUrl ?? '',
      theme: {
        // Live value once fetched; the cached one from a previous visit while
        // that fetch is still in flight; the logo's blue → teal only for a
        // tenant neither has ever supplied a colour for.
        primary: (hospitalData?.theme as Record<string, string>)?.primary ?? cachedTheme?.primary ?? '#00509f',
        primaryDark: (hospitalData?.theme as Record<string, string>)?.primaryDark ?? cachedTheme?.primaryDark ?? '#019695',
      },
      // The backend returns whichever modules this tenant has; anything
      // missing counts as disabled rather than being asserted into existence.
      modules: (hospitalData?.modules ?? {}) as Partial<HospitalModules>,
    };

  // Paint the active tenant's brand colours so each hospital looks distinct.
  // These feed the .hospital-branded rule in globals.css, which remaps every
  // cyan-*/teal-*/brand-teal utility class used across the dashboard — the
  // sidebar's active state, buttons, badges, focus rings — to this tenant's
  // colours. Scoped to the wrapper below, so the login page is unaffected.
  const brandVars = {
    '--brand-primary': hospital.theme.primary,
    '--brand-primary-dark': hospital.theme.primaryDark,
  } as React.CSSProperties;
  const brandText = {
    backgroundImage: `linear-gradient(to right, ${hospital.theme.primary}, ${hospital.theme.primaryDark})`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
  } as React.CSSProperties;

  // Once the live theme lands, cache it so the *next* visit to this
  // subdomain paints it immediately instead of the cachedTheme fallback (or
  // the generic default) above.
  useEffect(() => {
    const live = hospitalData?.theme as Record<string, string> | undefined;
    if (role !== superadminRole && live?.primary && live?.primaryDark) {
      hospitalThemeCache.set(subdomain, { primary: live.primary, primaryDark: live.primaryDark });
    }
  }, [role, subdomain, hospitalData?.theme]);

  // Cmd/Ctrl+K opens the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // ── Consent gate (patients only) ─────────────────────────────────────────
  // If a patient is missing required consents (e.g. created by admin without
  // going through /register), block all pages except /dashboard/profile so
  // they complete the consents before using the system.
  const isPatient = role === patientRole;
  const { data: consentPurposes = [] } = useListConsentPurposesQuery(undefined, { skip: !isPatient });
  const { data: activeConsents = [] } = useListConsentsQuery(undefined, { skip: !isPatient });

  const missingRequiredConsents = isPatient
    ? consentPurposes.filter(
        (p) => p.required && p.cadence === 'per_person' && !activeConsents.some((c) => c.purposeCode === p.code)
      )
    : [];

  const consentGateActive = missingRequiredConsents.length > 0 && pathname !== '/dashboard/profile';

  // Enabled modules come from the real hospital config fetched from the backend.
  // While the hospital data is still loading, treat all modules as enabled so
  // permission-gated routes appear immediately from stored grants — otherwise
  // the sidebar shows only non-module-gated routes until the fetch resolves.
  const modules = hospitalLoading ? Object.fromEntries(
    ['anc', 'lab', 'pharmacy', 'nursing', 'telemedicine', 'payments', 'medicalRecords'].map((k) => [k, true])
  ) as Partial<HospitalModules> : hospital.modules;

  // What this user is clinically for. Pregnancies and Newborns are hidden from
  // patients the care doesn't apply to, which needs their appointments' care
  // context (fetched here). Doctors need nothing: the server does not grant
  // those permissions to a doctor whose department doesn't do that care.
  const { specialtyText, patientContext } = useCareContext({
    role,
    userId: meData?.user.id ?? storedSession?.user.id,
    patientId: meData?.patient?.id ?? storedSession?.patient?.id,
    ancEnabled: !!modules.anc,
  });

  // The sidebar is the route table filtered to this role — no menu is defined
  // here, so adding a screen means adding one route in lib/roles.ts.
  // Grants from the session render the menu on first paint; the live ones from
  // /auth/me replace them the moment they arrive, so a revoked permission drops
  // out of the sidebar without a re-login.
  const navItems = navRoutesForRole(role, {
    modules,
    patientContext,
    permissions: meData?.permissions ?? storedGrants,
  }).map((route) => ({
    label: routeLabel(route, role),
    href: route.path,
    icon: route.icon,
  }));

  const isActive = (href: string) => pathname === href;

  // Build an href that carries the ?h= param forward so selecting a hospital
  // persists when clicking nav items.
  const navHref = (href: string) =>
    selectedHospitalId ? `${href}?h=${selectedHospitalId}` : href;

  const handleLogout = async () => {
    // Told to the server first: clearing localStorage alone leaves the session
    // live, so a token recovered from a shared machine would keep working for
    // the rest of the refresh window. The local clear happens either way — a
    // failed call must not trap someone in a session they asked to leave.
    try {
      await logoutMutation().unwrap();
    } catch {
      // Offline, or the session was already gone. Nothing to recover from.
    }
    authStorage.clearSession();
    router.push('/login');
  };

  // The stolen-laptop button: ends every session this person holds, this one
  // included. Unlike a plain logout, a failed call must NOT clear the local
  // session — that would tell them their other devices are signed out when
  // the server never heard the request.
  const handleLogoutAll = async () => {
    if (!window.confirm('Sign out on every device, including this one?')) return;
    try {
      await logoutAllMutation().unwrap();
    } catch {
      window.alert('Could not reach the server, so your other devices are still signed in. Please try again.');
      return;
    }
    authStorage.clearSession();
    router.push('/login');
  };

  const SidebarContent = (
    <>
      <div className="flex items-center gap-3 px-6 h-16 border-b border-slate-100">
        {/* The tenant's own mark when they have uploaded one; the platform's
            otherwise, so an unbranded hospital still looks finished. Plain
            <img> for a tenant logo: next/image would need every hospital's
            bucket host in next.config, and these are already small files. */}
        {hospital.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hospital.logoUrl}
            alt={hospital.name}
            className="w-12 h-12 object-contain shrink-0"
          />
        ) : (
          <Image src="/logo/logo-icon.png" alt="Logo" width={50} height={50} className="w-12 h-12 object-contain shrink-0" />
        )}
        <div className="min-w-0">
          <Link href="/dashboard" style={brandText} className="font-bold leading-tight">
            {hospital.name}
          </Link>
          <p className="text-xs text-slate-500 truncate">{role === doctorRole && specialtyText ? specialtyText : portalTitleForRole(role)}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {/* Hospital filter — superadmin only */}
        {role === superadminRole && allHospitals.length > 0 && (
          <div className="mb-3 px-1">
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 px-2">
              Filter by Hospital
            </label>
            <select
              value={selectedHospitalId}
              onChange={(e) => handleHospitalChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-slate-400 focus:bg-white transition"
            >
              <option value="">All Hospitals</option>
              {allHospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </div>
        )}

        {navItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={navHref(item.href)}
              /* The sidebar lists every route the caller may reach — up to 31,
                 all mounted at once — and a prefetch is keyed by the router
                 state tree. Navigating changes that tree, so the whole menu
                 re-prefetches on every page change: five navigations showed up
                 as five copies of each route in the network log. Superadmins pay
                 twice over, since ?h= rewrites all 31 hrefs on hospital switch.

                 Prefetch would be worth it if the route payload were the slow
                 part. It is not — every screen fetches its own data through RTK
                 Query on mount, so the round trip the user waits on happens
                 after navigation either way.

                 In development it also triggers compilation of each uncompiled
                 route (~2s cold vs ~25ms warm).

                 Instead, prefetch the one link the pointer (or keyboard focus)
                 is on. The route payload still costs 0.6–1s from the CDN in
                 production, before the screen can even start its own data
                 fetches, and the gap between hovering and clicking covers most
                 of that — without the whole-menu storm above. */
              prefetch={false}
              onMouseEnter={() => router.prefetch(navHref(item.href))}
              onFocus={() => router.prefetch(navHref(item.href))}
              onClick={() => setOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition',
                // Same brand look every primary action uses (Button's "brand"
                // variant), not a copy of its class string — this nav item
                // keeps its own left-aligned, full-width layout.
                active ? brandGradient : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="w-9 h-9 rounded-full bg-cyan-100 flex items-center justify-center text-cyan-700 font-semibold shrink-0">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{userName}</p>
            <p className="text-xs text-slate-500 capitalize">{role}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-1 w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          Logout
        </button>
        <button
          onClick={handleLogoutAll}
          disabled={loggingOutAll}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-red-600 transition disabled:opacity-50"
        >
          <MonitorSmartphone className="w-4 h-4 shrink-0" />
          {loggingOutAll ? 'Signing out…' : 'Sign out everywhere'}
        </button>
      </div>
    </>
  );

  if (consentGateActive) {
    return (
      <div className="hospital-branded min-h-screen bg-slate-50 flex items-center justify-center p-6" style={brandVars}>
        <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7 text-amber-600" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Action required before you continue</h2>
            <p className="text-sm text-slate-600">
              Your account needs you to agree to {missingRequiredConsents.length} required consent{missingRequiredConsents.length > 1 ? 's' : ''} before you can use the portal. These are legally required to provide your care.
            </p>
          </div>
          <ul className="text-left space-y-1">
            {missingRequiredConsents.map((p) => (
              <li key={p.code} className="flex items-center gap-2 text-sm text-slate-700">
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                {p.label}
              </li>
            ))}
          </ul>
          <Button asChild variant="brand" className="w-full">
            <Link href="/dashboard/profile#consent-section">
              Go to Profile &amp; complete consents
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="hospital-branded min-h-screen bg-slate-50" style={brandVars}>
      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-white border-b border-slate-200 px-4 h-14">
        <button
          onClick={() => setOpen(true)}
          className="p-2 -ml-2 text-slate-600 hover:text-slate-900"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
          {hospital.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hospital.logoUrl} alt={hospital.name} className="w-8 h-8 object-contain" />
          ) : (
            <Image src="/logo/logo-icon.png" alt="Logo" width={30} height={30} className="w-8 h-8 object-contain" />
          )}
          <span style={brandText} className="font-bold">
            {hospital.name}
          </span>
        </div>
        <div className="flex items-center">
          <button
            onClick={() => setCmdOpen(true)}
            className="p-2 text-slate-500 hover:text-slate-900"
            aria-label="Search"
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex">
        {/* Desktop sidebar */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white border-r border-slate-200 h-screen sticky top-0">
          {SidebarContent}
        </aside>

        {/* Mobile drawer */}
        {open && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div
              className="absolute inset-0 bg-black/40"
              onClick={() => setOpen(false)}
            />
            <aside className="absolute left-0 top-0 bottom-0 w-64 bg-white flex flex-col shadow-xl">
              <button
                onClick={() => setOpen(false)}
                className="absolute right-3 top-4 p-1 text-slate-500 hover:text-slate-900"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
              {SidebarContent}
            </aside>
          </div>
        )}

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <header className="hidden lg:flex items-center justify-between bg-white border-b border-slate-200 px-8 h-16">
            <div>
              <h1 className="text-lg font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCmdOpen(true)}
                className="flex items-center gap-2 text-sm text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <Search className="w-4 h-4" />
                <span>Search…</span>
                <kbd className="ml-2 text-[10px] font-sans bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-500">⌘K</kbd>
              </button>
              <span className="text-sm text-slate-600">
                Welcome, <span className="font-semibold text-slate-900">{userName}</span>
              </span>
            </div>
          </header>

          <main className="p-4 sm:p-6 lg:p-8">
            <div className="max-w-6xl mx-auto">
              {loading ? <Spinner variant="block" /> : children}
            </div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        role={role}
        navItems={navItems.map((n) => ({ label: n.label, href: n.href }))}
      />
    </div>
  );
}
