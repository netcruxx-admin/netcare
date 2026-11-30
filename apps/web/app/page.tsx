'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Shield, Users, Heart, CalendarClock, ClipboardList, CreditCard, Stethoscope, Settings, Clock } from 'lucide-react';
import Image from 'next/image';
import { useActiveHospital } from '@/hooks/useActiveHospital';
import { currentSubdomain } from '@/lib/tenant';
import { SandboxedHtmlFrame } from '@/components/SandboxedHtmlFrame';
import { HospitalLandingPage } from '@/components/hospitals/HospitalLandingPage';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/**
 * The platform's own marketing page — netcare.co.in itself, never a hospital
 * subdomain (see the default export below, which is what actually decides
 * that). Left exactly as it was before subdomains got their own
 * admin-authored landing pages: the tenant-aware branches here (isTenant,
 * hospital.tagline, "Why Choose {hospital.name}") are dead on a subdomain
 * now that subdomains never reach this component, but they're harmless and
 * kept as-is rather than stripped out as part of an unrelated change.
 */
function PlatformLandingPage() {
  const hospital = useActiveHospital();
  // A hospital's own subdomain resolves a real name here; the bare platform
  // host (netcare.co.in itself) never does — see tenant.ts. That's the signal
  // for whether this is a hospital's storefront or the platform's own.
  const isTenant = Boolean(hospital.name);
  const theme = hospital.theme as Record<string, string> | undefined;
  // Same mechanism DashboardShell uses to paint a tenant's brand colors: set
  // the CSS vars .hospital-branded reads, which remaps every cyan-*/teal-*
  // utility already used below to that hospital's own colors.
  const brandVars = isTenant
    ? ({
        '--brand-primary': theme?.primary ?? '#00509f',
        '--brand-primary-dark': theme?.primaryDark ?? '#019695',
      } as React.CSSProperties)
    : undefined;
  return (
    <div className={`min-h-screen flex flex-col ${isTenant ? 'hospital-branded' : ''}`} style={brandVars}>
      {/* Navigation */}
      <nav className="bg-white shadow-lg border-b-2 border-cyan-100">
        <div className="max-w-6xl mx-auto px-6 py-2 flex justify-between items-center">
          <div className="flex items-center">
            {hospital.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hospital.logoUrl} alt={hospital.name} className="w-20 h-20 object-contain" />
            ) : (
              <Image src="/logo/logo-full.png" alt={hospital.name} width={80} height={80} className="w-20 h-20 object-contain" />
            )}
          </div>
          <div className="flex gap-3">
            <Link
              href="/login"
              className="px-6 py-2 text-cyan-600 font-semibold hover:bg-cyan-50 rounded-lg transition border border-cyan-200"
            >
              Sign In
            </Link>
            <Button asChild variant="brand" className="h-auto px-6 py-2">
              <Link href="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="flex-1 bg-gradient-to-br from-cyan-50 via-white to-teal-50 pt-20 pb-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <h2 className="text-5xl md:text-6xl font-bold text-slate-900 leading-tight">
                Your Health,
                <span className="block bg-gradient-to-r from-cyan-600 to-brand-teal bg-clip-text text-transparent">
                  {hospital.tagline || 'Our Priority'}
                </span>
              </h2>
              <p className="text-lg text-slate-600 leading-relaxed">
                {isTenant
                  ? `Book appointments with ${hospital.name}'s doctors, manage your medical records, and stay on top of your health—all in one place.`
                  : 'Book appointments with healthcare professionals, manage your medical records, and stay on top of your health—all in one place.'}
              </p>
              <div className="flex gap-4 pt-4">
                <Button asChild variant="brand" className="h-auto px-8 py-3">
                  <Link href="/register">Start Booking</Link>
                </Button>
                <Link
                  href="/login"
                  className="px-8 py-3 border-2 border-cyan-300 text-cyan-700 font-semibold rounded-lg hover:bg-cyan-50 transition"
                >
                  Sign In
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition border border-cyan-100">
                <div className="w-12 h-12 bg-cyan-100 rounded-lg flex items-center justify-center mb-4">
                  <Calendar className="w-6 h-6 text-cyan-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Easy Booking</h3>
                <p className="text-sm text-slate-600">Schedule appointments in minutes</p>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition border border-teal-100">
                <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-teal-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Secure</h3>
                <p className="text-sm text-slate-600">Your data is protected always</p>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition border border-cyan-100">
                <div className="w-12 h-12 bg-cyan-100 rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-cyan-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Expert Doctors</h3>
                <p className="text-sm text-slate-600">Access qualified professionals</p>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition border border-teal-100">
                <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-4">
                  <Heart className="w-6 h-6 text-teal-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Health Records</h3>
                <p className="text-sm text-slate-600">Keep all your data in one place</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-slate-900 mb-4">
              Why Choose {hospital.name || 'NetCare'}?
            </h2>
            <div className="h-1 w-16 bg-gradient-to-r from-cyan-500 to-brand-teal mx-auto rounded-full"></div>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: 'Smart Appointment System',
                description: 'View real-time availability, choose your preferred time slot, and get instant confirmation.',
                icon: CalendarClock,
                color: 'cyan',
              },
              {
                title: 'Medical Records Management',
                description: 'Access your prescriptions, lab reports, and medical history anytime, anywhere.',
                icon: ClipboardList,
                color: 'teal',
              },
              {
                title: 'Secure Payments',
                description: 'Multiple payment options with secure encryption for peace of mind.',
                icon: CreditCard,
                color: 'cyan',
              },
              {
                title: 'For Doctors',
                description: 'Manage your schedule, view patient history, and provide better care efficiently.',
                icon: Stethoscope,
                color: 'teal',
              },
              {
                title: 'Admin Control',
                description: 'Full oversight of departments, doctors, and system settings.',
                icon: Settings,
                color: 'cyan',
              },
              {
                title: '24/7 Access',
                description: 'Book appointments and manage your health information anytime.',
                icon: Clock,
                color: 'teal',
              },
            ].map((feature, idx) => (
              <div key={idx} className={`bg-white p-8 rounded-xl shadow-md hover:shadow-xl transition border-l-4 ${feature.color === 'cyan' ? 'border-cyan-500' : 'border-teal-500'}`}>
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center mb-4 ${feature.color === 'cyan' ? 'bg-cyan-100' : 'bg-teal-100'}`}>
                  <feature.icon className={`w-6 h-6 ${feature.color === 'cyan' ? 'text-cyan-600' : 'text-teal-600'}`} />
                </div>
                <h3 className="font-semibold text-lg text-slate-900 mb-3">{feature.title}</h3>
                <p className="text-slate-600 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-cyan-500 to-brand-teal">
        <div className="max-w-6xl mx-auto px-6 text-center">
          <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
            Ready to Take Control of Your Health?
          </h2>
          <p className="text-xl text-cyan-100 mb-8">
            Join thousands of patients managing their appointments with {hospital.name || 'NetCare'}
          </p>
          <Link
            href="/register"
            className="inline-block px-10 py-4 bg-white text-teal-600 font-bold rounded-lg hover:shadow-2xl transition text-lg"
          >
            Create Your Account Today
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-brand-navy text-slate-400 py-12">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Image src="/logo/logo-full-white.png" alt={hospital.name} width={100} height={100} className="w-30 h-30 object-contain" />
                {/* <span className="font-bold text-white text-lg">{hospital.name}</span> */}
              </div>
              <p className="text-sm">Your trusted healthcare companion</p>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">For Patients</h4>
              <ul className="space-y-2 text-sm">
                <li><a href="#" className="hover:text-white">Book Appointment</a></li>
                <li><a href="#" className="hover:text-white">Medical Records</a></li>
                <li><a href="#" className="hover:text-white">Prescriptions</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">For Doctors</h4>
              <ul className="space-y-2 text-sm">
                <li><a href="#" className="hover:text-white">Schedule Management</a></li>
                <li><a href="#" className="hover:text-white">Patient Records</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">Company</h4>
              <ul className="space-y-2 text-sm">
                <li><a href="#" className="hover:text-white">About Us</a></li>
                <li><a href="#" className="hover:text-white">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-white">Contact</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 pt-8 text-center text-sm">
            <p>&copy; {new Date().getFullYear()} {hospital.name || 'NetCare'}. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * The real page. Decides between the platform's own marketing page and a
 * hospital subdomain's page — the root domain (netcare.co.in) always gets the
 * former, untouched. A subdomain gets its admin-authored HTML in a sandboxed
 * frame when it has some, and the default branded `HospitalLandingPage`
 * otherwise (it used to get a redirect to /login, behind a blank screen).
 *
 * `isHospitalSubdomain` is deferred through a mount effect rather than
 * computed straight from `currentSubdomain()` in render, for the same reason
 * `login/page.tsx` already does this: `currentSubdomain()` reads
 * `window.location` and is null during SSR by design (see lib/tenant.ts), so
 * branching on it directly would make the server's "no subdomain" answer
 * disagree with a real hospital subdomain's client-side one and React would
 * discard the server-rendered tree on hydration.
 */
export default function Page() {
  const [isHospitalSubdomain, setIsHospitalSubdomain] = useState(false);
  useEffect(() => {
    setIsHospitalSubdomain(!!currentSubdomain());
  }, []);

  const hospital = useActiveHospital();

  if (!isHospitalSubdomain) {
    return <PlatformLandingPage />;
  }

  if (hospital.isLoading) {
    // Nothing tenant-specific is known yet — not the name, not whether this
    // subdomain has its own page — so show that we are waiting rather than
    // guess at the platform page, the iframe or the default.
    return <Spinner variant="page" className="bg-white" />;
  }

  if (!hospital.name) {
    // Done loading with no hospital: the config request failed — an unknown
    // subdomain (404), or the API is unreachable. This used to fall through
    // to a bare white div forever, because the old sign-in redirect only
    // fired once a name had arrived.
    return <HospitalUnavailable />;
  }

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
