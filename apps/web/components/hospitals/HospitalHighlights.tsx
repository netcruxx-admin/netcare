import { CalendarClock, HeartPulse, ShieldCheck } from 'lucide-react';

/**
 * The three lines a hospital's signed-out pages say about it — on the tenant
 * login page's brand panel and on the default landing page a subdomain shows
 * when the hospital has not published its own HTML. One copy, so the two
 * pages never tell a visitor different things.
 *
 * Written in the cyan-/teal- utilities on purpose: inside a `.hospital-branded`
 * wrapper those repaint in the hospital's own colours (see app/globals.css).
 */
export function HospitalHighlights({ hospitalName }: { hospitalName: string }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-cyan-100 flex items-center justify-center shrink-0">
          <CalendarClock className="w-5 h-5 text-cyan-600" />
        </div>
        <p className="text-slate-600 text-sm">Appointments, prescriptions and lab results in one place</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-teal-100 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5 text-teal-600" />
        </div>
        <p className="text-slate-600 text-sm">Your records are private to {hospitalName} alone</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-cyan-100 flex items-center justify-center shrink-0">
          <HeartPulse className="w-5 h-5 text-cyan-600" />
        </div>
        <p className="text-slate-600 text-sm">Built for the whole care team, front desk to doctor</p>
      </div>
    </div>
  );
}
