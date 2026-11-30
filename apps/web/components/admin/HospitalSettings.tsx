'use client';

import { useRef, useState } from 'react';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import {
  Building2, MapPin, Phone, UserCog, BedDouble, Clock, Image as ImageIcon,
   Upload, Trash2, Palette, Receipt, Globe,
  ShieldCheck, FileText, CreditCard, Lock, Smartphone, CheckCircle2, Eye, EyeOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { DashboardShell } from '@/components/DashboardShell';
import { FormField } from '@/components/form/FormField';
import { AddressSearch } from '@/components/form/AddressSearch';
import { LetterheadCropModal } from '@/components/admin/LetterheadCropModal';
import { LetterheadMarginPicker } from '@/components/admin/LetterheadMarginPicker';
import { FormattedDate } from '@/components/ui/FormattedDate';
import { SandboxedHtmlFrame } from '@/components/SandboxedHtmlFrame';
import { apiError } from '@/lib/apiError';
import { hasPermission } from '@/lib/auth';
import type { RoleViewProps } from '@/components/RoleView';
import {
  useGetMyHospitalSettingsQuery,
  useUpdateMyHospitalSettingsMutation,
  useUploadMyHospitalLogoMutation,
  useRemoveMyHospitalLogoMutation,
  useUploadMyLetterheadMutation,
  useRemoveMyLetterheadMutation,
  useGetRazorpaySettingsQuery,
  useUpdateRazorpaySettingsMutation,
  type HospitalSelfUpdateBody,
  type LetterheadMargins,
} from '@/store/api';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';

const schema = Yup.object({
  name: Yup.string().trim().required('Hospital name is required'),
  pincode: Yup.string()
    .trim()
    .matches(/^[1-9][0-9]{5}$/, { message: 'PIN code must be 6 digits and cannot start with 0', excludeEmptyString: true }),
  email: Yup.string().trim().email('Invalid email'),
  appointmentSlotMinutes: Yup.number().min(5, 'At least 5 minutes').max(240, 'At most 240 minutes'),
  bedCount: Yup.number().min(0, 'Cannot be negative'),
  icuBeds: Yup.number().min(0, 'Cannot be negative'),
  nicuBeds: Yup.number().min(0, 'Cannot be negative'),
  emergencyBeds: Yup.number().min(0, 'Cannot be negative'),
  operationTheatres: Yup.number().min(0, 'Cannot be negative'),
  ambulanceCount: Yup.number().min(0, 'Cannot be negative'),
});

const FACILITIES: { key: keyof HospitalSelfUpdateBody; label: string }[] = [
  { key: 'hasPharmacy', label: 'Pharmacy' },
  { key: 'hasLab', label: 'Laboratory' },
  { key: 'hasRadiology', label: 'Radiology' },
  { key: 'hasBloodBank', label: 'Blood bank' },
  { key: 'hasEmergency', label: 'Emergency' },
  { key: 'hasAmbulance', label: 'Ambulance' },
];

function Section({
  icon: Icon, title, blurb, children,
}: {
  icon: typeof Building2; title: string; blurb?: string; children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-start gap-3 mb-5">
        <div className="p-2 bg-cyan-50 rounded-lg shrink-0">
          <Icon className="w-5 h-5 text-cyan-600" />
        </div>
        <div>
          <h2 className="font-semibold text-slate-800">{title}</h2>
          {blurb && <p className="text-sm text-slate-500">{blurb}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** A fact the hospital cannot change here, shown anyway.
 *
 *  Being unable to edit the GSTIN is not a reason to be unable to read it —
 *  noticing it is wrong is the first step to asking for it to be fixed. */
function ReadOnly({ label, value }: { label: string; value?: string | number | null }) {
  const blank = value === null || value === undefined || value === '';
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-1 text-sm break-words ${blank ? 'text-slate-400' : 'text-slate-900'}`}>
        {blank ? '—' : value}
      </dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bill field configuration — live previews of a sample injectable/lab bill,
// mirroring the column logic in app/print/invoice/[paymentId]/page.tsx so
// what the admin sees here is what actually prints.
// ---------------------------------------------------------------------------

type InjectableFieldConfig = {
  showSerialNumber: boolean;
  showName: boolean;
  showPrice: boolean;
  showDiscount: boolean;
  showTotal: boolean;
};

function InjectableBillPreview({ config }: { config: InjectableFieldConfig }) {
  const sample = { name: 'Inj. Ceftriaxone 1g', qty: 1, price: 500, discount: 50 };
  const total = sample.price * sample.qty - sample.discount;
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Preview</p>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-slate-300 text-left text-slate-500">
            {config.showSerialNumber && <th className="py-1 pr-2 font-medium">S.No</th>}
            {config.showName && <th className="py-1 pr-2 font-medium">Injectable</th>}
            <th className="py-1 pr-2 text-right font-medium">Qty</th>
            {config.showPrice && <th className="py-1 pr-2 text-right font-medium">Price</th>}
            {config.showDiscount && <th className="py-1 pr-2 text-right font-medium">Discount</th>}
            {config.showTotal && <th className="py-1 text-right font-medium">Total</th>}
          </tr>
        </thead>
        <tbody>
          <tr className="text-slate-700">
            {config.showSerialNumber && <td className="py-1.5 pr-2">1</td>}
            {config.showName && <td className="py-1.5 pr-2">{sample.name}</td>}
            <td className="py-1.5 pr-2 text-right">{sample.qty}</td>
            {config.showPrice && <td className="py-1.5 pr-2 text-right">₹{sample.price.toFixed(2)}</td>}
            {config.showDiscount && <td className="py-1.5 pr-2 text-right">₹{sample.discount.toFixed(2)}</td>}
            {config.showTotal && <td className="py-1.5 text-right font-semibold">₹{total.toFixed(2)}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

type LabFieldConfig = { showGst: boolean; splitGst: boolean; gstRate: number };

function LabBillPreview({ config }: { config: LabFieldConfig }) {
  const subtotal = 1200;
  const rate = Number(config.gstRate) || 0;
  const gstAmount = config.showGst ? Math.round(subtotal * rate) / 100 : 0;
  const total = subtotal + gstAmount;
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Preview</p>
      <table className="w-full text-xs mb-2">
        <thead>
          <tr className="border-b border-slate-300 text-left text-slate-500">
            <th className="py-1 pr-2 font-medium">Description</th>
            <th className="py-1 pr-2 text-right font-medium">Qty</th>
            <th className="py-1 pr-2 text-right font-medium">Rate</th>
            <th className="py-1 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-slate-700">
            <td className="py-1.5 pr-2">CBC</td>
            <td className="py-1.5 pr-2 text-right">1</td>
            <td className="py-1.5 pr-2 text-right">₹700.00</td>
            <td className="py-1.5 text-right">₹700.00</td>
          </tr>
          <tr className="text-slate-700">
            <td className="py-1.5 pr-2">Lipid Profile</td>
            <td className="py-1.5 pr-2 text-right">1</td>
            <td className="py-1.5 pr-2 text-right">₹500.00</td>
            <td className="py-1.5 text-right">₹500.00</td>
          </tr>
        </tbody>
      </table>
      <div className="space-y-0.5 text-xs text-slate-700">
        {config.showGst && (
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
        )}
        {config.showGst &&
          (config.splitGst ? (
            <>
              <div className="flex justify-between">
                <span>CGST</span>
                <span>₹{(gstAmount / 2).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST</span>
                <span>₹{(gstAmount / 2).toFixed(2)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span>GST ({rate}%)</span>
              <span>₹{gstAmount.toFixed(2)}</span>
            </div>
          ))}
        <div className="flex justify-between font-semibold text-slate-900 pt-1 border-t border-slate-300">
          <span>Total</span>
          <span>₹{total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Razorpay settings section (independent form — separate save cycle)
// ---------------------------------------------------------------------------

function RazorpaySettingsSection({ canEdit }: { canEdit: boolean }) {
  const { data: current, isLoading } = useGetRazorpaySettingsQuery();
  const [save, { isLoading: isSaving }] = useUpdateRazorpaySettingsMutation();
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError('');
    if (!keyId.trim() || !keySecret.trim()) {
      setError('Both Key ID and Key Secret are required');
      return;
    }
    if (!keyId.trim().startsWith('rzp_')) {
      setError('Key ID should start with rzp_test_ or rzp_live_');
      return;
    }
    try {
      await save({ keyId: keyId.trim(), keySecret: keySecret.trim() }).unwrap();
      toast.success('Razorpay settings saved');
      setKeyId('');
      setKeySecret('');
    } catch (err) {
      const message = apiError(err, 'Could not save Razorpay settings');
      setError(message);
      toast.error(message);
    }
  };

  return (
    <Section
      icon={Smartphone}
      title="Payment gateway (Razorpay)"
      blurb="Connect your hospital's own Razorpay account. Payments from patients will go directly to your account."
    >
      {isLoading ? (
        <Spinner variant="block" />
      ) : (
        <div className="space-y-4">
          {/* Current status */}
          {current?.keyId ? (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm">
              <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
              <div>
                <p className="font-medium text-green-800">Razorpay connected</p>
                <p className="text-green-700 font-mono text-xs mt-0.5">{current.keyId}</p>
                <p className="text-green-600 text-xs">
                  Secret: {current.hasSecret ? '●●●●●●●●●●●● (configured)' : 'not set'}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-sm text-slate-500">
              No Razorpay account connected yet.
              {' '}Payments currently fall back to the platform keys.
            </div>
          )}

          {/* Update form */}
          {canEdit && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Key ID<span className="text-red-500 ml-0.5">*</span>{' '}
                  <span className="text-xs text-slate-400">(rzp_test_… or rzp_live_…)</span>
                </label>
                <input
                  type="text"
                  value={keyId}
                  onChange={(e) => setKeyId(e.target.value)}
                  placeholder={current?.keyId ? 'Enter new Key ID to rotate' : 'rzp_live_xxxxxxxxxxxx'}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Key Secret<span className="text-red-500 ml-0.5">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={keySecret}
                    onChange={(e) => setKeySecret(e.target.value)}
                    placeholder={current?.hasSecret ? 'Enter new secret to rotate' : 'Your Razorpay key secret'}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {canEdit && (
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !keyId || !keySecret}
                variant="brand"
              >
                {isSaving ? <Spinner size="sm" label="Saving…" /> : current?.keyId ? 'Update keys' : 'Connect Razorpay'}
              </Button>
            </div>
          )}

          <p className="text-xs text-slate-400">
            Get your API keys from the{' '}
            <span className="font-medium">Razorpay Dashboard → Settings → API Keys</span>.
            The secret is stored encrypted and is never shown again after saving.
          </p>
        </div>
      )}
    </Section>
  );
}

export function HospitalSettings({ session }: RoleViewProps) {
  const { data, isLoading } = useGetMyHospitalSettingsQuery();
  const [save, { isLoading: isSaving }] = useUpdateMyHospitalSettingsMutation();
  const [uploadLogo, { isLoading: isUploading }] = useUploadMyHospitalLogoMutation();
  const [removeLogo] = useRemoveMyHospitalLogoMutation();
  const [uploadLetterhead, { isLoading: isUploadingLetterhead }] = useUploadMyLetterheadMutation();
  const [removeLetterhead] = useRemoveMyLetterheadMutation();
  const logoInput = useRef<HTMLInputElement>(null);
  const letterheadInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [showLandingPreview, setShowLandingPreview] = useState(false);
  const canEdit = hasPermission(session, 'hospital.profile.manage');

  const hospital = data?.hospital;
  const profile = data?.profile;

  // The letterhead setup flow. 'crop' → 'margins' → save. `src` is the image as
  // it was picked, kept so "Back to crop" works after a crop. 'adjust' re-opens
  // the margin picker over the already-stored letterhead to change margins only.
  type LhSrc = { file: File; url: string };
  const [lhEditor, setLhEditor] = useState<
    | { mode: 'crop'; src: LhSrc }
    | { mode: 'margins'; file: File; url: string; src: LhSrc }
    | { mode: 'adjust' }
    | null
  >(null);
  const [lhSaving, setLhSaving] = useState(false);

  const currentMargins: LetterheadMargins = {
    top: profile?.letterheadMarginTopMm ?? 48,
    bottom: profile?.letterheadMarginBottomMm ?? 32,
    left: profile?.letterheadMarginLeftMm ?? 18,
    right: profile?.letterheadMarginRightMm ?? 18,
  };

  const initialValues = {
    name: hospital?.name ?? '',
    tagline: hospital?.tagline ?? '',
    addressLine1: profile?.addressLine1 ?? '',
    addressLine2: profile?.addressLine2 ?? '',
    city: profile?.city ?? '',
    district: profile?.district ?? '',
    state: profile?.state ?? '',
    pincode: profile?.pincode ?? '',
    country: profile?.country ?? 'India',
    phonePrimary: profile?.phonePrimary ?? '',
    phoneSecondary: profile?.phoneSecondary ?? '',
    phoneEmergency: profile?.phoneEmergency ?? '',
    email: profile?.email ?? '',
    website: profile?.website ?? '',
    ownerName: profile?.ownerName ?? '',
    ownerPhone: profile?.ownerPhone ?? '',
    ownerEmail: profile?.ownerEmail ?? '',
    medicalDirectorName: profile?.medicalDirectorName ?? '',
    medicalDirectorRegNo: profile?.medicalDirectorRegNo ?? '',
    medicalDirectorCouncil: profile?.medicalDirectorCouncil ?? '',
    medicalDirectorQualification: profile?.medicalDirectorQualification ?? '',
    bedCount: profile?.bedCount ?? 0,
    icuBeds: profile?.icuBeds ?? 0,
    nicuBeds: profile?.nicuBeds ?? 0,
    emergencyBeds: profile?.emergencyBeds ?? 0,
    operationTheatres: profile?.operationTheatres ?? 0,
    ambulanceCount: profile?.ambulanceCount ?? 0,
    hasPharmacy: profile?.hasPharmacy ?? false,
    hasLab: profile?.hasLab ?? false,
    hasRadiology: profile?.hasRadiology ?? false,
    hasBloodBank: profile?.hasBloodBank ?? false,
    hasEmergency: profile?.hasEmergency ?? false,
    hasAmbulance: profile?.hasAmbulance ?? false,
    timezone: profile?.timezone ?? 'Asia/Kolkata',
    appointmentSlotMinutes: profile?.appointmentSlotMinutes ?? 15,
    lunchBreakStart: profile?.lunchBreakStart ?? '12:00',
    lunchBreakEnd: profile?.lunchBreakEnd ?? '14:00',
    patientBookingWindowStart: profile?.patientBookingWindowStart ?? '',
    patientBookingWindowEnd: profile?.patientBookingWindowEnd ?? '',
    signatureUrl: profile?.signatureUrl ?? '',
    notes: profile?.notes ?? '',
    landingPageHtml: profile?.landingPageHtml ?? '',
    billFieldConfig: {
      injectable: {
        showSerialNumber: profile?.billFieldConfig?.injectable?.showSerialNumber ?? true,
        showName: profile?.billFieldConfig?.injectable?.showName ?? true,
        showPrice: profile?.billFieldConfig?.injectable?.showPrice ?? true,
        showDiscount: profile?.billFieldConfig?.injectable?.showDiscount ?? true,
        showTotal: profile?.billFieldConfig?.injectable?.showTotal ?? true,
      },
      lab: {
        showGst: profile?.billFieldConfig?.lab?.showGst ?? true,
        splitGst: profile?.billFieldConfig?.lab?.splitGst ?? false,
        gstRate: profile?.billFieldConfig?.lab?.gstRate ?? 18,
      },
    },
    theme: {
      primary: hospital?.theme?.primary ?? '#00509f',
      primaryDark: hospital?.theme?.primaryDark ?? '#019695',
    },
  };

  const pickLogo = async (files: FileList | null) => {
    // Copy before the reset below: `files` is a live FileList owned by the
    // input, and clearing `value` empties it.
    const file = Array.from(files ?? [])[0];
    if (logoInput.current) logoInput.current.value = '';
    if (!file) return;
    try {
      await uploadLogo(file).unwrap();
      toast.success('Logo updated');
    } catch (err) {
      toast.error(apiError(err, 'Could not upload the logo'));
    }
  };

  const dropLogo = async () => {
    try {
      await removeLogo().unwrap();
      toast.success('Logo removed');
    } catch (err) {
      toast.error(apiError(err, 'Could not remove the logo'));
    }
  };

  const pickLetterhead = (files: FileList | null) => {
    const file = Array.from(files ?? [])[0];
    if (letterheadInput.current) letterheadInput.current.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalWidth / img.naturalHeight;
      const alreadyA4 =
        img.naturalWidth <= img.naturalHeight &&
        Math.abs(ratio - 210 / 297) <= 0.03 &&
        img.naturalWidth >= 1000 &&
        img.naturalHeight >= 1414;
      // A ready-made A4 page skips the crop step; anything else gets cropped
      // in-app rather than bounced back to an image editor.
      setLhEditor(
        alreadyA4
          ? { mode: 'margins', file, url, src: { file, url } }
          : { mode: 'crop', src: { file, url } },
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error('Could not read that image.');
    };
    img.src = url;
  };

  const closeLhEditor = () => {
    if (lhEditor && lhEditor.mode !== 'adjust') {
      URL.revokeObjectURL(lhEditor.src.url);
      if (lhEditor.mode === 'margins' && lhEditor.url !== lhEditor.src.url) {
        URL.revokeObjectURL(lhEditor.url);
      }
    }
    setLhEditor(null);
  };

  const onCropped = (croppedFile: File, croppedUrl: string) => {
    setLhEditor((prev) =>
      prev && prev.mode === 'crop'
        ? { mode: 'margins', file: croppedFile, url: croppedUrl, src: prev.src }
        : prev,
    );
  };

  const backToCrop = () => {
    setLhEditor((prev) => {
      if (!prev || prev.mode !== 'margins') return prev;
      if (prev.url !== prev.src.url) URL.revokeObjectURL(prev.url);
      return { mode: 'crop', src: prev.src };
    });
  };

  const saveLetterhead = async (margins: LetterheadMargins) => {
    if (!lhEditor || lhEditor.mode === 'crop') return;
    const isNew = lhEditor.mode === 'margins';
    setLhSaving(true);
    try {
      if (isNew) {
        await uploadLetterhead(lhEditor.file).unwrap();
      }
      await save({
        letterheadMarginTopMm: margins.top,
        letterheadMarginBottomMm: margins.bottom,
        letterheadMarginLeftMm: margins.left,
        letterheadMarginRightMm: margins.right,
      }).unwrap();
      toast.success(isNew ? 'Letterhead updated' : 'Printable area updated');
      closeLhEditor();
    } catch (err) {
      toast.error(apiError(err, 'Could not save the letterhead'));
    } finally {
      setLhSaving(false);
    }
  };

  const dropLetterhead = async () => {
    try {
      await removeLetterhead().unwrap();
      toast.success('Letterhead removed');
    } catch (err) {
      toast.error(apiError(err, 'Could not remove the letterhead'));
    }
  };

  const submit = async (values: typeof initialValues) => {
    setError('');
    if (values.lunchBreakStart >= values.lunchBreakEnd) {
      setError('Break end time must be after start time');
      return;
    }
    const bookingStart = values.patientBookingWindowStart;
    const bookingEnd = values.patientBookingWindowEnd;
    if (Boolean(bookingStart) !== Boolean(bookingEnd)) {
      setError('Set both an opening and closing time for online booking, or leave both blank');
      return;
    }
    if (bookingStart && bookingEnd && bookingStart >= bookingEnd) {
      setError('Online booking closing time must be after the opening time');
      return;
    }
    try {
      await save(values as HospitalSelfUpdateBody).unwrap();
      toast.success('Settings saved');
    } catch (err) {
      const message = apiError(err, 'Could not save settings');
      setError(message);
      toast.error(message);
    }
  };

  return (
    <DashboardShell
      role={session.user.role}
      userName={session.user.name}
      title="Hospital Settings"
      subtitle={hospital?.name ?? 'Your hospital'}
    >
      {isLoading || !data ? (
        <Spinner variant="block" />
      ) : (
        <div className="max-w-4xl space-y-6">
          {/* ---- Registered identity: read-only, and said so plainly ---- */}
          <Section
            icon={ShieldCheck}
            title="Registered identity"
            blurb="Verified by NetCare against your uploaded documents. Contact us to change any of these."
          >
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
              <ReadOnly label="Legal name" value={hospital?.legalName} />
              <ReadOnly label="Entity type" value={hospital?.entityType} />
              <ReadOnly label="Registration no." value={hospital?.registrationNo} />
              <ReadOnly label="PAN" value={hospital?.pan} />
              <ReadOnly label="GSTIN" value={hospital?.gstin} />
              <ReadOnly label="HFR ID" value={hospital?.hfrId} />
              <ReadOnly label="NABH" value={hospital?.nabhStatus} />
              <ReadOnly label="Subdomain" value={hospital?.subdomain} />
              <ReadOnly label="Category" value={hospital?.category?.replace('-', ' ')} />
              <ReadOnly label="Status" value={hospital?.status} />
              <ReadOnly label="Onboarding" value={hospital?.onboardingStatus} />
              <ReadOnly
                label="Verified"
                value={hospital?.verifiedAt ? new Date(hospital.verifiedAt).toLocaleDateString() : ''}
              />
            </dl>
          </Section>

          {/* Outside the form on purpose: a file uploads the moment it is
              chosen, so pairing it with a Save button would be a lie about
              when the change lands. */}
          <Section
            icon={ImageIcon}
            title="Logo"
            blurb="Shown in the sidebar and on your hospital's login page."
          >
            <div className="flex flex-wrap items-center gap-5">
              <div className="w-24 h-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                {profile?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.logoUrl} alt="Hospital logo" className="w-full h-full object-contain" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-300" />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => pickLogo(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={!canEdit || isUploading}
                    onClick={() => logoInput.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
                  >
                    <Upload className="w-4 h-4" />
                    {isUploading ? <Spinner size="sm" label="Uploading…" /> : profile?.logoUrl ? 'Replace' : 'Upload logo'}
                  </button>
                  {profile?.logoUrl && canEdit && (
                    <button
                      type="button"
                      onClick={dropLogo}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-500 hover:text-red-600 hover:border-red-200 transition"
                    >
                      <Trash2 className="w-4 h-4" /> Remove
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  PNG, JPEG or WebP. A square image around 512&times;512 works best —
                  it is displayed small, so fine detail will not survive.
                </p>
              </div>
            </div>
          </Section>

          <Section
            icon={FileText}
            title="Letterhead"
            blurb="A full-page A4 design that bills and reports print on top of. Without one, they show your name and address as text."
          >
            <div className="flex flex-wrap items-center gap-5">
              <div className="h-32 w-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                {profile?.letterheadUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.letterheadUrl} alt="Letterhead" className="w-full h-full object-contain" />
                ) : (
                  <FileText className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={letterheadInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => pickLetterhead(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={!canEdit || isUploadingLetterhead}
                    onClick={() => letterheadInput.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
                  >
                    <Upload className="w-4 h-4" />
                    {isUploadingLetterhead
                      ? 'Uploading…'
                      : profile?.letterheadUrl ? 'Replace' : 'Upload letterhead'}
                  </button>
                  {profile?.letterheadUrl && canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => setLhEditor({ mode: 'adjust' })}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                      >
                        Adjust printable area
                      </button>
                      <button
                        type="button"
                        onClick={dropLetterhead}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-500 hover:text-red-600 hover:border-red-200 transition"
                      >
                        <Trash2 className="w-4 h-4" /> Remove
                      </button>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  PNG, JPEG or WebP. You crop it to A4 and mark where your header and footer end, so
                  printed content stays clear of them. Best results from a design at least
                  1240&thinsp;&times;&thinsp;1754&thinsp;px.
                </p>
              </div>
            </div>
          </Section>

          {lhEditor?.mode === 'crop' && (
            <LetterheadCropModal
              imageUrl={lhEditor.src.url}
              fileName={lhEditor.src.file.name}
              onCancel={closeLhEditor}
              onCropped={onCropped}
            />
          )}

          {lhEditor?.mode === 'margins' && (
            <LetterheadMarginPicker
              imageUrl={lhEditor.url}
              initial={currentMargins}
              busy={lhSaving}
              onBack={backToCrop}
              onCancel={closeLhEditor}
              onSave={saveLetterhead}
            />
          )}

          {lhEditor?.mode === 'adjust' && profile?.letterheadUrl && (
            <LetterheadMarginPicker
              imageUrl={profile.letterheadUrl}
              initial={currentMargins}
              busy={lhSaving}
              onCancel={closeLhEditor}
              onSave={saveLetterhead}
            />
          )}

          <Formik initialValues={initialValues} validationSchema={schema} onSubmit={submit} enableReinitialize>
            {({ values, setFieldValue, dirty }) => (
              <Form className="space-y-6">
                <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-70">
                  <Section icon={Building2} title="Name & branding" blurb="How your hospital appears to patients and staff.">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="name" label="Hospital name" required />
                      <FormField name="tagline" label="Tagline" placeholder="Care, close to home" />
                    </div>
                  </Section>

                  <Section
                    icon={Palette}
                    title="Brand color"
                    blurb="Colours the sidebar, header and buttons across your hospital's dashboard."
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Primary colour</label>
                        <div className="flex items-center gap-2 h-9">
                          <input
                            type="color"
                            value={values.theme.primary}
                            onChange={(e) => setFieldValue('theme.primary', e.target.value)}
                            className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                          />
                          <span className="text-xs font-mono text-slate-500">{values.theme.primary}</span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Accent colour</label>
                        <div className="flex items-center gap-2 h-9">
                          <input
                            type="color"
                            value={values.theme.primaryDark}
                            onChange={(e) => setFieldValue('theme.primaryDark', e.target.value)}
                            className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                          />
                          <span className="text-xs font-mono text-slate-500">{values.theme.primaryDark}</span>
                        </div>
                      </div>
                    </div>
                    <div
                      className="mt-4 h-12 rounded-lg"
                      style={{ backgroundImage: `linear-gradient(to right, ${values.theme.primary}, ${values.theme.primaryDark})` }}
                    />
                  </Section>

                  <Section icon={MapPin} title="Address">
                    <div className="space-y-4">
                      <AddressSearch />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField name="addressLine1" label="Address line 1" placeholder="Building, street" />
                        <FormField name="addressLine2" label="Address line 2" />
                        <FormField name="city" label="City" />
                        <FormField name="district" label="District" />
                        <FormField name="state" label="State" />
                        <FormField name="pincode" label="PIN code" />
                        <FormField name="country" label="Country" />
                      </div>
                    </div>
                  </Section>

                  <Section icon={Phone} title="Contact">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="phonePrimary" label="Primary phone" />
                      <FormField name="phoneSecondary" label="Secondary phone" />
                      <FormField name="phoneEmergency" label="Emergency phone" />
                      <FormField name="email" label="Email" />
                      <FormField name="website" label="Website" />
                    </div>
                  </Section>

                  <Section icon={UserCog} title="Owner & medical director">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="ownerName" label="Owner name" />
                      <FormField name="ownerPhone" label="Owner phone" />
                      <FormField name="ownerEmail" label="Owner email" />
                      <FormField name="medicalDirectorName" label="Medical director" />
                      <FormField name="medicalDirectorRegNo" label="Director registration no." />
                      <FormField name="medicalDirectorCouncil" label="Medical council" />
                      <FormField name="medicalDirectorQualification" label="Qualification" />
                    </div>
                  </Section>

                  <Section icon={BedDouble} title="Facilities & capacity">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <FormField name="bedCount" label="Total beds" type="number" min="0" />
                      <FormField name="icuBeds" label="ICU beds" type="number" min="0" />
                      <FormField name="nicuBeds" label="NICU beds" type="number" min="0" />
                      <FormField name="emergencyBeds" label="Emergency beds" type="number" min="0" />
                      <FormField name="operationTheatres" label="Operation theatres" type="number" min="0" />
                      <FormField name="ambulanceCount" label="Ambulances" type="number" min="0" />
                    </div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      {FACILITIES.map(({ key, label }) => (
                        <label
                          key={key}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition ${
                            values[key as keyof typeof values]
                              ? 'border-cyan-400 bg-cyan-50 text-slate-900'
                              : 'border-slate-200 text-slate-500'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(values[key as keyof typeof values])}
                            onChange={(e) => setFieldValue(key as string, e.target.checked)}
                            className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </Section>

                  <Section icon={Clock} title="Scheduling" blurb="Slots inside the break window are blocked for all bookings.">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="appointmentSlotMinutes" label="Slot length (minutes)" type="number" min="5" max="240" />
                      <FormField name="timezone" label="Timezone" />
                      <FormField name="lunchBreakStart" label="Break starts" type="time" />
                      <FormField name="lunchBreakEnd" label="Break ends" type="time" />
                    </div>
                  </Section>

                  <Section
                    icon={Clock}
                    title="Online booking hours"
                    blurb="Limits only when a patient books themselves. Reception can still book any open slot for a walk-in."
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="patientBookingWindowStart" label="Booking opens" type="time" />
                      <FormField name="patientBookingWindowEnd" label="Booking closes" type="time" />
                    </div>
                  </Section>

                  <Section icon={ImageIcon} title="Branding assets" blurb="Used on reports and letterheads.">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField name="signatureUrl" label="Signature URL" />
                      <FormField name="notes" label="Internal notes" />
                    </div>
                  </Section>

                  <Section
                    icon={Globe}
                    title="Landing page"
                    blurb={`Write the complete page shown at ${hospital?.subdomain ? `${hospital.subdomain}.` : 'your subdomain.'}netcare.co.in — this replaces the default page (your name, logo and colours, with Sign In and Register) visitors get when this is left empty. Include your own link to /login (or /register) so people can still reach it.`}
                  >
                    <div className="space-y-3">
                      <FormField name="landingPageHtml" label="Page HTML" as="textarea" rows={14} placeholder='<a href="/login" target="_top">Sign In</a>' />
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">
                          Renders in an isolated frame, so any link meant to leave this page (like
                          Sign In) needs <code>target=&quot;_top&quot;</code> or it will try to open
                          inside the frame instead. In exchange, nothing here can read anyone&apos;s
                          sign-in session — only the page itself.
                        </p>
                        {values.landingPageHtml && (
                          <button
                            type="button"
                            onClick={() => setShowLandingPreview((v) => !v)}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-600 hover:text-cyan-700 shrink-0 ml-4"
                          >
                            {showLandingPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            {showLandingPreview ? 'Hide preview' : 'Preview'}
                          </button>
                        )}
                      </div>
                      {showLandingPreview && values.landingPageHtml && (
                        <SandboxedHtmlFrame
                          html={values.landingPageHtml}
                          title="Landing page preview"
                          className="w-full h-[32rem] rounded-lg border border-slate-200"
                        />
                      )}
                    </div>
                  </Section>

                  <Section
                    icon={Receipt}
                    title="Bill field configuration"
                    blurb="What a printed injectable or lab bill shows. Applies to bills raised after you save — a bill already billed keeps the settings it was printed under."
                  >
                    <div className="space-y-6">
                      <div>
                        <p className="text-sm font-medium text-slate-700 mb-2">Injectable bills</p>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="flex flex-wrap content-start gap-2">
                            {(
                              [
                                ['showSerialNumber', 'Serial number'],
                                ['showName', 'Injectable name'],
                                ['showPrice', 'Price'],
                                ['showDiscount', 'Discount'],
                                ['showTotal', 'Total'],
                              ] as const
                            ).map(([key, label]) => (
                              <label
                                key={key}
                                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition h-fit ${
                                  values.billFieldConfig.injectable[key]
                                    ? 'border-cyan-400 bg-cyan-50 text-slate-900'
                                    : 'border-slate-200 text-slate-500'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={values.billFieldConfig.injectable[key]}
                                  onChange={(e) =>
                                    setFieldValue(`billFieldConfig.injectable.${key}`, e.target.checked)
                                  }
                                  className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                                />
                                {label}
                              </label>
                            ))}
                          </div>
                          <InjectableBillPreview config={values.billFieldConfig.injectable} />
                        </div>
                      </div>

                      <div className="pt-5 border-t border-slate-100">
                        <p className="text-sm font-medium text-slate-700 mb-2">Lab bills</p>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="space-y-3">
                            <label
                              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition w-fit ${
                                values.billFieldConfig.lab.showGst
                                  ? 'border-cyan-400 bg-cyan-50 text-slate-900'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={values.billFieldConfig.lab.showGst}
                                onChange={(e) => setFieldValue('billFieldConfig.lab.showGst', e.target.checked)}
                                className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                              />
                              Include GST
                            </label>
                            {values.billFieldConfig.lab.showGst && (
                              <>
                                <div className="max-w-40">
                                  <FormField
                                    name="billFieldConfig.lab.gstRate"
                                    label="GST rate (%)"
                                    type="number"
                                    min="0"
                                    max="100"
                                  />
                                </div>
                                <label
                                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition w-fit ${
                                    values.billFieldConfig.lab.splitGst
                                      ? 'border-cyan-400 bg-cyan-50 text-slate-900'
                                      : 'border-slate-200 text-slate-500'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={values.billFieldConfig.lab.splitGst}
                                    onChange={(e) =>
                                      setFieldValue('billFieldConfig.lab.splitGst', e.target.checked)
                                    }
                                    className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                                  />
                                  Split into CGST / SGST
                                </label>
                              </>
                            )}
                          </div>
                          <LabBillPreview config={values.billFieldConfig.lab} />
                        </div>
                      </div>
                    </div>
                  </Section>
                </fieldset>

                {error && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                {canEdit ? (
                  <div className="sticky bottom-0 bg-slate-50 py-4 flex justify-end border-t border-slate-200">
                    <Button
                      type="submit"
                      disabled={isSaving || !dirty}
                      variant="brand"
                    >
                      {isSaving ? <Spinner size="sm" label="Saving…" /> : 'Save changes'}
                    </Button>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-xs text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                    You can view these settings but not change them.
                  </p>
                )}
              </Form>
            )}
          </Formik>

          {/* ---- The rest of the record: read-only ---- */}
          <Section icon={FileText} title="Licences & documents" blurb="Recorded during onboarding. Contact us to file a renewal.">
            {data.licences.length === 0 && data.documents.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing recorded yet.</p>
            ) : (
              <div className="space-y-4">
                {data.licences.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-4 text-sm border-b border-slate-100 pb-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">{l.type}</p>
                      <p className="text-xs text-slate-500">{l.number || '—'}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500">
                        Expires <FormattedDate iso={l.expiresOn} />
                      </p>
                      <p className="text-xs text-slate-400">{l.status}</p>
                    </div>
                  </div>
                ))}
                {data.documents.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-4 text-sm">
                    <span className="truncate text-slate-700">{d.title || d.fileName}</span>
                    {d.fileUrl && (
                      <a
                        href={d.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-cyan-600 hover:underline shrink-0"
                      >
                        Open
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section>

          {data.subscription && (
            <Section icon={CreditCard} title="Plan" blurb="Your subscription with NetCare.">
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4">
                <ReadOnly label="Plan" value={data.subscription.plan} />
                <ReadOnly label="Status" value={data.subscription.status} />
                <ReadOnly label="Max users" value={data.subscription.maxUsers} />
                <ReadOnly label="Max doctors" value={data.subscription.maxDoctors} />
              </dl>
            </Section>
          )}

          <RazorpaySettingsSection canEdit={canEdit} />
        </div>
      )}
    </DashboardShell>
  );
}
