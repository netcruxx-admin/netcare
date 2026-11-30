'use client';

/**
 * The admission-creation flow — one component shared by admin, doctor and
 * receptionist, the same multi-role reuse AdminBook already has for booking.
 * A doctor holds admissions.create at "own" scope, so their doctor field is
 * locked to their own record rather than offered as a picker, mirroring how
 * a patient's own id is locked (not offered) in the booking flow's own-scope
 * case.
 *
 * Someone who may register patients (users.manage or patients.manage — the
 * same pair POST /users accepts) can also admit a patient who is not on the
 * books yet: the form takes just what an account needs, registers it, then
 * admits it. Everything else on the record can be filled in from the patient
 * chart afterwards.
 */

import { useRouter, useSearchParams } from 'next/navigation';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import { AlertCircle, Hospital } from 'lucide-react';
import { toast } from 'sonner';
import { apiError } from '@/lib/apiError';
import { hasPermission } from '@/lib/auth';
import { requireEmailOrPhone } from '@/lib/contactMethod';
import { doctorRole, patientRole, permissionScope } from '@/lib/roles';
import type { RoleViewProps } from '@/components/RoleView';
import { DashboardShell } from '@/components/DashboardShell';
import { FormField } from '@/components/form/FormField';
import { PhoneField, withPrefix } from '@/components/form/PhoneField';
import {
  GENDER_OPTIONS,
  emptyPatientProfile,
  patientProfilePayload,
} from '@/components/patients/patientProfile';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import {
  useCreateAdmissionMutation,
  useCreateUserMutation,
  useGetDoctorByUserQuery,
  useLazyGetPatientByUserQuery,
  useListBedsPagedQuery,
  useListDoctorsQuery,
  useListPatientsQuery,
  useListWardsPagedQuery,
} from '@/store/api';

type PatientMode = 'existing' | 'new';

// The fields an account cannot be created without — the same rules
// AddPatientModal applies at the counter: a name, a way to sign in (email or
// phone), and a date of birth.
const newPatientSchema = Yup.object({
  name: Yup.string().trim().required('Full name is required'),
  email: requireEmailOrPhone(Yup.string().trim().email('Enter a valid email')),
  phone: Yup.string().test('phone', 'Enter a valid 10-digit mobile number', (v) => !v || /^\d{10}$/.test(v)),
  dateOfBirth: Yup.string().required('Date of birth is required'),
  gender: Yup.string(),
});

const emptyNewPatient = { name: '', email: '', phone: '', dateOfBirth: '', gender: '' };

/** Staff-created accounts are flagged must-change-password by the server, so
 *  this is only ever a placeholder: nobody is told it, and the patient gets a
 *  real one through Users → Reset password if they want the portal. Random
 *  rather than a shared default, so an unclaimed account can't be guessed into. */
function temporaryPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/[^A-Za-z0-9]/g, '').slice(0, 20) + 'a1';
}

const admitSchema = Yup.object({
  patientMode: Yup.string().oneOf(['existing', 'new']).required(),
  patientId: Yup.string().when('patientMode', {
    is: 'existing',
    then: (schema) => schema.required('Select a patient'),
  }),
  newPatient: Yup.object().when('patientMode', {
    is: 'new',
    then: () => newPatientSchema,
  }),
  doctorId: Yup.string().required('Select the admitting doctor'),
  // Ward is a picker-level filter only — the API takes bed_id alone and
  // derives the ward from it, so the two can never be sent disagreeing.
  wardId: Yup.string().required('Select a ward'),
  bedId: Yup.string().required('Select a bed'),
  admissionType: Yup.string().required(),
  provisionalDiagnosis: Yup.string(),
  billingMode: Yup.string().oneOf(['advance', 'credit']).required(),
  // Required and positive on an advance, and refused outright on a credit
  // admission — the API rejects a stray amount rather than dropping it, so the
  // form must not be able to send one.
  advanceAmount: Yup.number()
    .transform((v, original) => (original === '' ? undefined : v))
    .when('billingMode', {
      is: 'advance',
      then: (schema) =>
        schema
          .typeError('Enter the advance amount')
          .required('Enter the advance amount')
          .moreThan(0, 'The advance must be greater than zero'),
      otherwise: (schema) => schema.strip(),
    }),
});

export function AdmitPatientForm({ session }: RoleViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patient') ?? '';

  const isOwnScope = permissionScope(session.permissions, 'admissions.create') === 'own';
  const { data: ownDoctor } = useGetDoctorByUserQuery(session.user.id, {
    skip: session.user.role !== doctorRole,
  });

  const { data: patients = [], isLoading: loadingPatients } = useListPatientsQuery();
  const { data: doctors = [], isLoading: loadingDoctors } = useListDoctorsQuery();
  const { data: wardPage } = useListWardsPagedQuery({ limit: 100 });
  const wards = wardPage?.items ?? [];
  const { data: bedPage, isLoading: loadingBeds } = useListBedsPagedQuery({
    limit: 200,
    status: 'vacant',
  });
  const vacantBeds = bedPage?.items ?? [];
  const [createAdmission] = useCreateAdmissionMutation();
  const [createUser] = useCreateUserMutation();
  const [getPatientByUser] = useLazyGetPatientByUserQuery();
  // The two grants POST /users accepts for a patient account. A role without
  // either (a doctor, typically) still admits existing patients as before.
  const canRegisterPatient =
    hasPermission(session, 'users.manage') || hasPermission(session, 'patients.manage');

  const patientOptions = patients.map((p) => ({
    value: p.id,
    label: p.user ? `${p.user.name} (${p.user.email})` : p.id,
  }));
  const doctorOptions = doctors.map((d) => ({
    value: d.id,
    label: `Dr. ${d.user?.name ?? 'Doctor'}`,
  }));
  // Only wards that actually have a free bed: offering one with none would
  // lead straight to an empty bed picker with nothing to explain it.
  const wardOptions = wards
    .filter((w) => vacantBeds.some((b) => b.wardId === w.id))
    .map((w) => ({ value: w.id, label: w.name }));
  const bedOptionsFor = (wardId: string) =>
    vacantBeds
      .filter((b) => b.wardId === wardId)
      .map((b) => ({
        value: b.id,
        label: `Bed ${b.bedNumber} (₹${b.dailyRate.toLocaleString('en-IN')}/night)`,
      }));

  const loading = loadingPatients || loadingDoctors || loadingBeds;

  return (
    <DashboardShell
      role={session.user.role}
      userName={session.user.name}
      title="Admit Patient"
      subtitle="Open a new in-patient stay"
    >
      <div className="max-w-2xl">
        {loading ? (
          <Spinner variant="block" />
        ) : vacantBeds.length === 0 ? (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            <Hospital className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-600 font-medium">No vacant beds right now.</p>
            <p className="text-sm text-slate-400 mt-1">
              Free up a bed or add one from Wards &amp; Beds before admitting a patient.
            </p>
          </div>
        ) : (
          <Formik
            initialValues={{
              patientMode: 'existing' as PatientMode,
              patientId: preselectedPatientId,
              newPatient: emptyNewPatient,
              doctorId: isOwnScope ? ownDoctor?.id ?? '' : '',
              wardId: '',
              bedId: '',
              admissionType: 'planned',
              provisionalDiagnosis: '',
              billingMode: 'credit' as 'advance' | 'credit',
              advanceAmount: '',
            }}
            enableReinitialize
            validationSchema={admitSchema}
            onSubmit={async (values, { setSubmitting, setStatus, setFieldValue }) => {
              // wardId is deliberately not sent: AdmissionCreate takes bed_id
              // and reads the ward off the bed. The patient fields are this
              // form's own and never reach the admission either.
              const {
                advanceAmount,
                wardId: _wardId,
                patientMode,
                newPatient,
                patientId: chosenPatientId,
                ...rest
              } = values;
              let patientId = chosenPatientId;
              if (patientMode === 'new') {
                try {
                  const user = await createUser({
                    name: newPatient.name.trim(),
                    email: newPatient.email.trim(),
                    phone: withPrefix(newPatient.phone),
                    password: temporaryPassword(),
                    role: patientRole,
                    ...patientProfilePayload({
                      ...emptyPatientProfile,
                      dateOfBirth: newPatient.dateOfBirth,
                      gender: newPatient.gender,
                    }),
                  }).unwrap();
                  // POST /users answers with the account; the admission needs
                  // the patient record that was created alongside it.
                  patientId = (await getPatientByUser(user.id).unwrap()).id;
                } catch (err) {
                  setStatus(apiError(err, 'Could not register the patient'));
                  setSubmitting(false);
                  return;
                }
                // The patient exists from here on, whatever happens to the
                // admission. Switch the form over to them so that fixing a
                // problem below and pressing Admit again admits this patient
                // instead of registering a duplicate.
                await setFieldValue('patientId', patientId, false);
                await setFieldValue('patientMode', 'existing', false);
                await setFieldValue('newPatient', emptyNewPatient, false);
                toast.success(`${newPatient.name.trim()} registered`);
              }
              try {
                const admission = await createAdmission({
                  ...rest,
                  patientId,
                  // Only ever sent on an advance stay: the API refuses a stray
                  // amount on a credit one rather than ignoring it.
                  ...(values.billingMode === 'advance'
                    ? { advanceAmount: Number(advanceAmount) }
                    : {}),
                }).unwrap();
                toast.success(
                  values.billingMode === 'advance'
                    ? `Patient admitted — ₹${Number(advanceAmount).toLocaleString('en-IN')} advance recorded`
                    : 'Patient admitted',
                );
                router.push(`/dashboard/ipd/${admission.id}`);
              } catch (err) {
                setStatus(apiError(err, 'Could not admit the patient'));
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {({ isSubmitting, status, errors, touched, values, setFieldValue }) => (
              <Form className="bg-white rounded-xl shadow p-6 space-y-5">
                {status && (
                  <p className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {status}
                  </p>
                )}

                {canRegisterPatient && (
                  <div>
                    <span className="block text-sm font-medium text-slate-700 mb-1">Patient</span>
                    <div role="radiogroup" aria-label="Patient" className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                      {([
                        ['existing', 'Existing patient'],
                        ['new', 'New patient'],
                      ] as const).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          role="radio"
                          aria-checked={values.patientMode === mode}
                          onClick={() => setFieldValue('patientMode', mode)}
                          className={cn(
                            'px-3 py-1.5 text-sm font-medium rounded-md transition',
                            values.patientMode === mode
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700',
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {values.patientMode === 'new' ? (
                  <fieldset className="space-y-4 rounded-lg border border-slate-200 p-4">
                    <legend className="px-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Register the patient
                    </legend>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <FormField name="newPatient.name" label="Full Name" placeholder="e.g. Anita Desai" required />
                      <PhoneField name="newPatient.phone" label="Phone" />
                      <FormField name="newPatient.email" label="Email" type="email" placeholder="patient@email.com" />
                      <FormField name="newPatient.dateOfBirth" label="Date of Birth" type="date" required />
                      <FormField
                        name="newPatient.gender"
                        label="Gender"
                        as="select"
                        placeholder="Select…"
                        options={GENDER_OPTIONS}
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      An email or a phone number is needed. Address, allergies, next of kin and
                      the rest can be added from the patient&apos;s chart after admission.
                    </p>
                  </fieldset>
                ) : (
                  <FormField
                    name="patientId"
                    label={canRegisterPatient ? 'Existing patient' : 'Patient'}
                    as="select"
                    placeholder="Select a patient"
                    options={patientOptions}
                    required
                  />
                )}

                {isOwnScope ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Admitting doctor</label>
                    <p className="text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      Dr. {session.user.name} (you)
                    </p>
                    {!ownDoctor && (
                      <p className="text-xs text-red-500 mt-1">
                        Your doctor profile could not be found — you cannot admit under your own
                        name until it is.
                      </p>
                    )}
                  </div>
                ) : (
                  <FormField
                    name="doctorId"
                    label="Admitting Doctor"
                    as="select"
                    placeholder="Select a doctor"
                    options={doctorOptions}
                    required
                  />
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <FormField
                    name="wardId"
                    label="Ward"
                    as="select"
                    placeholder="Select a ward"
                    options={wardOptions}
                    onValueChange={() => {
                      // A bed from the previous ward would no longer be in the
                      // list the picker is showing.
                      if (values.bedId) setFieldValue('bedId', '');
                    }}
                    required
                  />
                  <FormField
                    name="bedId"
                    label="Bed"
                    as="select"
                    placeholder={values.wardId ? 'Select a vacant bed' : 'Pick a ward first'}
                    options={bedOptionsFor(values.wardId)}
                    required
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <FormField
                    name="admissionType"
                    label="Admission Type"
                    as="select"
                    options={[
                      { value: 'planned', label: 'Planned' },
                      { value: 'emergency', label: 'Emergency' },
                    ]}
                    required
                  />
                  <FormField
                    name="billingMode"
                    label="Billing"
                    as="select"
                    options={[
                      { value: 'credit', label: 'Credit (settled later)' },
                      { value: 'advance', label: 'Advance (paid now)' },
                    ]}
                    onValueChange={(mode) => {
                      // A stale amount left behind by switching to credit
                      // would be refused by the API, which rejects a stray
                      // advance rather than ignoring it.
                      if (mode !== 'advance') setFieldValue('advanceAmount', '');
                    }}
                    required
                  />
                </div>

                {values.billingMode === 'advance' && (
                  <div>
                    <FormField
                      name="advanceAmount"
                      label="Advance Amount (₹)"
                      type="number"
                      min="0"
                      placeholder="e.g. 10000"
                      required
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Recorded as a deposit against the stay, so it counts toward the bill
                      straight away.
                    </p>
                  </div>
                )}

                <FormField
                  name="provisionalDiagnosis"
                  label="Provisional Diagnosis"
                  as="textarea"
                  placeholder="Reason for admission"
                />

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting || (isOwnScope && !ownDoctor)}
                    className="bg-cyan-600 text-white text-sm font-semibold px-5 py-2.5 rounded-lg hover:bg-cyan-700 transition disabled:opacity-60"
                  >
                    {isSubmitting ? <Spinner size="sm" label="Admitting…" /> : 'Admit Patient'}
                  </button>
                </div>
              </Form>
            )}
          </Formik>
        )}
      </div>
    </DashboardShell>
  );
}
