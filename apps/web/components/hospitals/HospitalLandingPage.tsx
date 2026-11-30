'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  Baby,
  BedDouble,
  CalendarClock,
  ClipboardList,
  CreditCard,
  FlaskConical,
  Pill,
  Video,
  type LucideIcon,
} from 'lucide-react';
import type { HospitalPublicConfig } from '@/store/api';
import { Button } from '@/components/ui/button';
import { HospitalHighlights } from '@/components/hospitals/HospitalHighlights';

/**
 * What a hospital subdomain's `/` shows when the hospital has not published
 * landing-page HTML of its own — every new tenant, until someone writes one.
 *
 * Built only from `GET /hospitals/current`, the public config the login page
 * already reads: name, tagline, logo, theme colours and enabled modules. It
 * deliberately does not show an address or phone number — those live on
 * `hospital_profiles` behind sign-in, and widening the public endpoint to
 * carry them is a decision for its own change, not a side effect of this one.
 *
 * The layout is the login page's brand panel and the platform landing page's
 * nav, hero and feature cards, painted through `.hospital-branded` the same
 * way (see app/globals.css) — not a second visual language.
 */

interface Service {
  /** The module that has to be switched on for the tile to show; null means
   *  every hospital offers it. Same "missing means off" rule as the nav
   *  (`navRoutesForRole` in lib/roles.ts). */
  module: string | null;
  title: string;
  description: string;
  icon: LucideIcon;
}

const SERVICES: Service[] = [
  {
    module: null,
    title: 'Appointments',
    description: 'See which doctors are available and book a time that suits you.',
    icon: CalendarClock,
  },
  {
    module: 'telemedicine',
    title: 'Video consultations',
    description: 'Talk to your doctor over a secure video call, without the trip.',
    icon: Video,
  },
  {
    module: 'lab',
    title: 'Lab tests & reports',
    description: 'Tests ordered by your doctor, with results you can view online.',
    icon: FlaskConical,
  },
  {
    module: 'pharmacy',
    title: 'Pharmacy',
    description: 'Prescriptions filled by the hospital’s own pharmacy.',
    icon: Pill,
  },
  {
    module: 'anc',
    title: 'Maternity care',
    description: 'Antenatal visits, delivery and newborn follow-up, all on one record.',
    icon: Baby,
  },
  {
    module: 'ipd',
    title: 'Inpatient care',
    description: 'Admissions, ward stays and discharge, coordinated by one team.',
    icon: BedDouble,
  },
  {
    module: 'medicalRecords',
    title: 'Medical records',
    description: 'Your visits, prescriptions and history, kept in one place.',
    icon: ClipboardList,
  },
  {
    module: 'payments',
    title: 'Online payments',
    description: 'Settle your bills securely, with a receipt for every payment.',
    icon: CreditCard,
  },
];

export function HospitalLandingPage({ hospital }: { hospital: HospitalPublicConfig }) {
  const theme = hospital.theme as Record<string, string> | undefined;
  // Same CSS vars, and the same fallbacks, as the login and register pages.
  const brandVars = {
    '--brand-primary': theme?.primary ?? '#00509f',
    '--brand-primary-dark': theme?.primaryDark ?? '#019695',
  } as React.CSSProperties;

  const modules = hospital.modules ?? {};
  const services = SERVICES.filter((s) => s.module === null || modules[s.module]);

  return (
    <div className="min-h-screen flex flex-col hospital-branded bg-white" style={brandVars}>
      {/* Navigation — the platform landing page's bar, with this hospital's mark */}
      <nav className="bg-white shadow-md border-b-2 border-cyan-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex justify-between items-center gap-3">
          <Link href="/" className="hover:opacity-80 transition shrink-0">
            {hospital.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hospital.logoUrl} alt={hospital.name} className="w-16 h-16 sm:w-20 sm:h-20 object-contain" />
            ) : (
              <Image
                src="/logo/logo-full.png"
                alt={hospital.name}
                width={80}
                height={80}
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain"
              />
            )}
          </Link>
          <div className="flex gap-2 sm:gap-3">
            <Link
              href="/login"
              className="px-4 sm:px-6 py-2 text-cyan-600 font-semibold hover:bg-cyan-50 rounded-lg transition border border-cyan-200"
            >
              Sign In
            </Link>
            <Button asChild variant="brand" className="h-auto px-4 sm:px-6 py-2 text-base">
              <Link href="/register">Register</Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero — the login page's "Welcome back" panel, opened up */}
      <section className="flex-1 bg-gradient-to-br from-cyan-50 via-white to-teal-50 py-12 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-10 md:gap-12 items-center">
          <div className="space-y-6">
            <h1 className="text-4xl md:text-5xl font-bold text-slate-900 leading-tight">
              Welcome to{' '}
              <span className="bg-gradient-to-r from-cyan-600 to-brand-teal bg-clip-text text-transparent">
                {hospital.name}
              </span>
            </h1>
            {hospital.tagline && <p className="text-xl text-slate-700 font-medium">{hospital.tagline}</p>}
            <p className="text-lg text-slate-600 leading-relaxed">
              Book appointments with {hospital.name}&apos;s doctors, keep track of your prescriptions
              and reports, and stay on top of your care — all in one place.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-2">
              <Button asChild variant="brand" className="h-auto px-8 py-3 text-base">
                <Link href="/login">Sign In</Link>
              </Button>
              <Link
                href="/register"
                className="px-8 py-3 text-center border-2 border-cyan-300 text-cyan-700 font-semibold rounded-lg hover:bg-cyan-50 transition"
              >
                Create an account
              </Link>
            </div>
          </div>

          <div className="w-full bg-white rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 border border-cyan-100">
            <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-600 to-brand-teal bg-clip-text text-transparent">
              Your care, online
            </h2>
            <HospitalHighlights hospitalName={hospital.name} />
          </div>
        </div>
      </section>

      {/* Services — the platform page's feature cards, limited to what this
          hospital has actually switched on */}
      <section className="py-16 md:py-20 bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-10 md:mb-14">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">Services at {hospital.name}</h2>
            <div className="h-1 w-16 bg-gradient-to-r from-cyan-500 to-brand-teal mx-auto rounded-full" />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((service, idx) => {
              const cyan = idx % 2 === 0;
              return (
                <div
                  key={service.title}
                  className={`bg-white p-6 rounded-xl shadow-md hover:shadow-xl transition border-l-4 ${cyan ? 'border-cyan-500' : 'border-teal-500'}`}
                >
                  <div className={`w-12 h-12 rounded-lg flex items-center justify-center mb-4 ${cyan ? 'bg-cyan-100' : 'bg-teal-100'}`}>
                    <service.icon className={`w-6 h-6 ${cyan ? 'text-cyan-600' : 'text-teal-600'}`} />
                  </div>
                  <h3 className="font-semibold text-lg text-slate-900 mb-2">{service.title}</h3>
                  <p className="text-slate-600 leading-relaxed text-sm">{service.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-cyan-100 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-slate-500">
          <p>&copy; {new Date().getFullYear()} {hospital.name}. All rights reserved.</p>
          <p>Powered by NetCare</p>
        </div>
      </footer>
    </div>
  );
}
