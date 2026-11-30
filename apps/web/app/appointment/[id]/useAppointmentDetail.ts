'use client';

// Data loading and mutations for the appointment detail page. The page renders
// from this.
//
// Access is no longer decided here. The API returns 404 for an appointment the
// caller isn't a party to (scope "own" is enforced server-side), so the checks
// this hook used to do against the mock store are gone — they compared the
// wrong data and could only ever hide the UI, not the records.
import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { toast } from 'sonner';
import { authStorage, hasPermission } from '@/lib/auth';
import { apiError } from '@/lib/apiError';
import {
  useDeleteAppointmentMutation,
  useGetAppointmentQuery,
  useGetPatientQuery,
  useListDepartmentsQuery,
  useListInjectionOrdersQuery,
  useListMedicalRecordsQuery,
  useListSpecialtyEncountersPagedQuery,
  useListSpecialtyTemplatesQuery,
  useListMedicinesQuery,
  useListPrescriptionsQuery,
  useListTestOrdersQuery,
  useListTestResultsQuery,
  useListVitalsQuery,
  useUpdateAppointmentMutation,
} from '@/store/api';
import { today } from './appointmentSchemas';

export type ConfirmAction = null | 'complete' | 'cancel' | 'delete';

export function useAppointmentDetail() {
  const router = useRouter();
  const params = useParams();
  const appointmentId = params.id as string;

  const [session] = useState(() => authStorage.getSession());
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const appointmentQ = useGetAppointmentQuery(appointmentId, { skip: !appointmentId });
  const appointment = appointmentQ.data;
  const appointmentError = appointmentQ.error;

  // The lists are keyed on the appointment id, which the URL already gives, so
  // they start alongside the appointment rather than after it — waiting cost a
  // whole extra round trip before any section could fill. The server scopes
  // each list itself; an appointment the caller can't see just comes back empty.
  const noId = !appointmentId;
  const prescriptionsQ = useListPrescriptionsQuery({ appointmentId }, { skip: noId });
  const medicalRecordsQ = useListMedicalRecordsQuery({ appointmentId }, { skip: noId });
  const vitalsQ = useListVitalsQuery({ appointmentId }, { skip: noId });
  const ordersQ = useListTestOrdersQuery({ appointmentId }, { skip: noId });
  const injectionOrdersQ = useListInjectionOrdersQuery({ appointmentId }, { skip: noId });
  const prescriptions = prescriptionsQ.data ?? [];
  const medicalRecords = medicalRecordsQ.data ?? [];
  const vitals = vitalsQ.data ?? [];
  const orders = ordersQ.data ?? [];
  const injectionOrders = injectionOrdersQ.data ?? [];

  // These genuinely need the appointment's own fields.
  const ready = Boolean(appointment);
  const patientQ = useGetPatientQuery(appointment?.patientId ?? '', { skip: !ready });
  const patient = patientQ.data;
  // Only the results belonging to this appointment's orders — the endpoint
  // takes a comma-separated list, so it stays one request.
  const orderIds = orders.map((o) => o.id).join(',');
  const resultsQ = useListTestResultsQuery({ orderId: orderIds }, { skip: !orderIds });
  const allResults = resultsQ.data ?? [];

  // What the sections below fetch for themselves, requested here with the
  // same arguments so they share one cache entry: the page's loading state can
  // then cover them, and a section mounts with its data instead of appearing
  // (or re-laying itself out) a moment after everything else. Mirrors
  // useDepartmentFields and SpecialtyVisitSection — keep the arguments in step.
  const canReadSpecialty = hasPermission(session, 'specialty_encounters.read');
  const departmentId = appointment?.departmentId;
  const departmentsQ = useListDepartmentsQuery(undefined, { skip: !departmentId && !canReadSpecialty });
  const specialty = departmentsQ.data?.find((d) => d.id === departmentId)?.specialty ?? '';
  const templatesQ = useListSpecialtyTemplatesQuery(undefined, { skip: !canReadSpecialty || !specialty });
  const hasTemplate = !!templatesQ.data?.some((t) => t.id === specialty);
  const encounterQ = useListSpecialtyEncountersPagedQuery(
    { appointmentId, limit: 1 },
    { skip: !canReadSpecialty || !hasTemplate },
  );

  const [updateAppointment] = useUpdateAppointmentMutation();
  const [deleteAppointment] = useDeleteAppointmentMutation();

  // Results are fetched once and attached to their order, rather than one
  // request per order.
  const testOrders = orders.map((order) => ({
    ...order,
    results: allResults.filter((result) => result.orderId === order.id),
  }));

  const details = {
    appointment: appointment ?? null,
    patient: patient ?? null,
    prescriptions,
    medicalRecords,
    vitals,
    testOrders,
    injectionOrders,
  };

  const runConfirm = async () => {
    try {
      if (confirmAction === 'complete') {
        await updateAppointment({ id: appointmentId, body: { status: 'completed' } }).unwrap();
        toast.success('Appointment marked complete');
        // Back to the list: a finished consultation is done being looked at,
        // and the next one is on that page. `push` rather than `back()` — the
        // route here may have been reached from a patient chart or a search,
        // and "complete" should land somewhere predictable either way.
        setConfirmAction(null);
        router.push('/dashboard/appointments');
        return;
      } else if (confirmAction === 'cancel') {
        await updateAppointment({ id: appointmentId, body: { status: 'cancelled' } }).unwrap();
        toast.success('Appointment cancelled');
      } else if (confirmAction === 'delete') {
        await deleteAppointment({ id: appointmentId }).unwrap();
        setConfirmAction(null);
        router.back();
        return;
      }
    } catch (err) {
      toast.error(apiError(err, 'Could not update the appointment'));
    }
    setConfirmAction(null);
  };

  // The name comes from the record itself — PatientOut embeds the user.
  const patientName = patient?.user?.name ?? 'Patient';

  const role = session?.user.role;
  const isPatient = role === 'patient';
  const isAdmin = role === 'admin';
  // A doctor reaching this page at all means the API accepted them as a party to
  // it, so "can manage" is about the UI's affordances rather than authorization.
  const isOwningDoctor = role === 'doctor';
  const canManage = isAdmin || isOwningDoctor;

  // Deletion split off from canManage: clinical staff amend their records, the
  // platform owner is the one who can erase them. Each row is its own
  // capability because each hits a different endpoint. See x9y0z1a2b3c4.
  const canDeletePrescription = hasPermission(session, 'prescriptions.delete');
  const canDeleteVitals = hasPermission(session, 'vitals.delete');
  const canDeleteTestOrder = hasPermission(session, 'lab_orders.delete');
  // Ordering a shot is its own grant — a role can prescribe without it, or
  // hold it without prescribing — so it is not folded into canManage.
  const canOrderInjection = canManage && hasPermission(session, 'injection_orders.manage');
  // Writing a diagnosis is the doctor's, not the admin's — admin holds no
  // medical_records.manage, so the clinical-notes button is gated on the real
  // grant rather than on canManage (which an admin passes).
  const canManageClinicalNotes = canManage && hasPermission(session, 'medical_records.manage');

  const isPast = !!appointment && appointment.date < today;
  const notCancelled = appointment?.status !== 'cancelled';
  // Rescheduling PUTs the appointment, which needs appointments.manage —
  // canManage-only, unlike cancel below. A patient can cancel their own
  // upcoming booking (appointments.create/read scope "own" covers that
  // through cancel's own endpoint) but never holds appointments.manage, so a
  // reschedule button offered to them would only ever 403.
  const canReschedule = !!appointment && notCancelled && appointment.status !== 'completed' && canManage;
  const canComplete = canManage && appointment?.status === 'scheduled';
  const canCancel =
    !!appointment && notCancelled && appointment.status !== 'completed' && (canManage || (isPatient && !isPast));
  // Unlike the appointment boards' Schedule Follow-Up action (offered
  // regardless of status), this detail page only offers it once the visit
  // this appointment represents has actually happened — booking the next
  // visit before this one is even done doesn't fit "follow-up".
  const canFollowUp = canManage && appointment?.status === 'completed';

  // Only prescribers need the medicine catalog, and only they can read it.
  const medicinesQ = useListMedicinesQuery(undefined, { skip: !canManage });
  const medicineOptions = (medicinesQ.data ?? []).map((m) => ({
    value: m.name,
    label: `${m.name}${m.strength ? ` — ${m.strength}` : ''}`,
  }));

  // First load only: the page holds its loading state until every section has
  // what it needs, so nothing shifts as requests land one by one. Refetches
  // after a save keep their data and so never put the page back to loading.
  // `isUninitialized` covers the render where a query has just been un-skipped
  // but not yet started — without it the gate opens for one frame between,
  // say, the orders arriving and their results being requested.
  const pending = (q: { isLoading: boolean; isUninitialized: boolean }, skipped: boolean) =>
    !skipped && (q.isLoading || q.isUninitialized);
  const loading =
    pending(appointmentQ, noId) ||
    (!appointmentError && (
      pending(prescriptionsQ, noId) ||
      pending(medicalRecordsQ, noId) ||
      pending(vitalsQ, noId) ||
      pending(ordersQ, noId) ||
      pending(injectionOrdersQ, noId) ||
      pending(patientQ, !ready) ||
      pending(resultsQ, !orderIds) ||
      pending(departmentsQ, !departmentId && !canReadSpecialty) ||
      pending(templatesQ, !canReadSpecialty || !specialty) ||
      pending(encounterQ, !canReadSpecialty || !hasTemplate) ||
      pending(medicinesQ, !canManage)
    ));

  return {
    appointmentId,
    session,
    loading,
    error: appointmentError ? 'This appointment is not available to you.' : '',
    details,
    confirmAction,
    setConfirmAction,
    runConfirm,
    // Mutations invalidate their cache tags, so the page refreshes itself.
    refreshAppointment: () => {},
    reloadDetails: () => {},
    patientName,
    role,
    isPatient,
    isAdmin,
    canManage,
    canOrderInjection,
    canManageClinicalNotes,
    canDeletePrescription,
    canDeleteVitals,
    canDeleteTestOrder,
    canReschedule,
    canComplete,
    canCancel,
    canFollowUp,
    medicineOptions,
  };
}
