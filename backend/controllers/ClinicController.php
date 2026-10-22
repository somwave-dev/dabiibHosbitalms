<?php

/**
 * Clinic / pharmacy REST endpoints. Thin controllers that validate access and
 * delegate to the ClinicService domain layer. Routes are registered in
 * routes/api.php.
 */
class ClinicController
{
    // ================= PATIENTS =================

    public function patients(Request $req): void
    {
        if (!AuthorizationService::can('patients.view') && !AuthorizationService::can('customers.view')) {
            AuthorizationService::requirePermission('patients.view');
        }
        Response::success((new PatientService())->list($req->all()));
    }

    public function patientShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.view');
        Response::success((new PatientService())->get((int) $p['id']));
    }

    public function patientStore(Request $req): void
    {
        AuthorizationService::requirePermission('patients.create');
        Response::success((new PatientService())->create($req->all()), 'Patient registered', 201);
    }

    public function patientUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.update');
        Response::success((new PatientService())->update((int) $p['id'], $req->all()), 'Patient updated');
    }

    public function patientDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.delete');
        (new PatientService())->delete((int) $p['id']);
        Response::success(null, 'Patient archived');
    }

    public function patientAllergyStore(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.update');
        Response::success((new PatientService())->addAllergy((int) $p['id'], $req->all()), 'Allergy recorded', 201);
    }

    public function patientAllergyDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.update');
        (new PatientService())->deleteAllergy((int) $p['id'], (int) $p['allergyId']);
        Response::success(null, 'Allergy removed');
    }

    public function patientHistoryStore(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.update');
        Response::success((new PatientService())->addHistory((int) $p['id'], $req->all()), 'History recorded', 201);
    }

    public function patientHistoryDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('patients.update');
        (new PatientService())->deleteHistory((int) $p['id'], (int) $p['historyId']);
        Response::success(null, 'History removed');
    }

    // ================= DOCTORS =================

    public function doctors(Request $req): void
    {
        AuthorizationService::requirePermission('doctors.view');
        Response::success((new DoctorService())->list($req->all()));
    }

    public function doctorShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('doctors.view');
        Response::success((new DoctorService())->get((int) $p['id']));
    }

    public function doctorDashboard(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('doctors.view');
        Response::success((new DoctorService())->dashboard((int) $p['id']));
    }

    public function doctorStore(Request $req): void
    {
        AuthorizationService::requirePermission('doctors.manage');
        Response::success((new DoctorService())->create($req->all()), 'Doctor created', 201);
    }

    public function doctorUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('doctors.manage');
        Response::success((new DoctorService())->update((int) $p['id'], $req->all()), 'Doctor updated');
    }

    public function doctorDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('doctors.manage');
        (new DoctorService())->delete((int) $p['id']);
        Response::success(null, 'Doctor archived');
    }

    // ================= APPOINTMENTS =================

    public function appointments(Request $req): void
    {
        AuthorizationService::requirePermission('appointments.view');
        Response::success((new AppointmentService())->list($req->all()));
    }

    public function appointmentShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.view');
        Response::success((new AppointmentService())->get((int) $p['id']));
    }

    public function appointmentStore(Request $req): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        Response::success((new AppointmentService())->create($req->all()), 'Appointment booked', 201);
    }

    public function appointmentUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        Response::success((new AppointmentService())->update((int) $p['id'], $req->all()), 'Appointment updated');
    }

    public function appointmentStatus(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        Response::success((new AppointmentService())->setStatus((int) $p['id'], (string) $req->input('status')), 'Appointment updated');
    }

    /** Raise (or reuse) the consultation invoice for a booking, so money can settle it. */
    public function appointmentInvoice(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        Response::success((new AppointmentService())->invoiceFor((int) $p['id']), 'Consultation invoiced');
    }

    /** Hand back what was paid for a booking that will not happen. */
    public function appointmentRefund(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        Response::success((new AppointmentService())->refund((int) $p['id']), 'Refund recorded');
    }

    /**
     * Consultation fees still to be collected for a customer (payment form and
     * appointment page). Cashiers and front desk both read this, so it accepts
     * the payment/accounting permissions as well.
     */
    public function appointmentFees(Request $req): void
    {
        if (
            !AuthorizationService::can('appointments.view')
            && !AuthorizationService::can('payments.manage')
            && !AuthorizationService::can('accounting.view')
        ) {
            AuthorizationService::requirePermission('appointments.view');
        }
        Response::success(['rows' => (new AppointmentService())->openFees((int) $req->input('customer_id'))]);
    }

    /** What a booking form needs: the general fee and whether it is paid up-front. */
    public function clinicBookingSettings(Request $req): void
    {
        if (
            !AuthorizationService::can('appointments.view')
            && !AuthorizationService::can('visits.consult')
            && !AuthorizationService::can('settings.manage')
        ) {
            AuthorizationService::requirePermission('appointments.view');
        }
        $s = ClinicService::settings();
        Response::success([
            'consultation_fee' => $s['consultation_fee'],
            'booking_advance' => $s['booking_advance'],
        ]);
    }

    public function clinicBookingSettingsSave(Request $req): void
    {
        AuthorizationService::requirePermission('settings.manage');
        $saved = ClinicService::saveSettings($req->all());
        Response::success([
            'consultation_fee' => $saved['consultation_fee'],
            'booking_advance' => $saved['booking_advance'],
        ], 'Clinic settings saved');
    }

    public function appointmentDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('appointments.manage');
        (new AppointmentService())->delete((int) $p['id']);
        Response::success(null, 'Appointment deleted');
    }

    // ================= VISITS / CONSULTATIONS =================

    public function visits(Request $req): void
    {
        AuthorizationService::requirePermission('visits.view');
        Response::success((new VisitService())->list($req->all()));
    }

    public function visitShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.view');
        Response::success((new VisitService())->get((int) $p['id']));
    }

    public function visitStore(Request $req): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->create($req->all()), 'Consultation opened', 201);
    }

    public function visitUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->update((int) $p['id'], $req->all()), 'Consultation saved');
    }

    public function visitComplete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->complete((int) $p['id'], $req->all()), 'Consultation completed');
    }

    public function visitCancel(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->cancel((int) $p['id']), 'Consultation cancelled');
    }

    public function visitVitals(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->addVitals((int) $p['id'], $req->all()), 'Vitals recorded', 201);
    }

    public function visitDiagnosisStore(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        Response::success((new VisitService())->addDiagnosis((int) $p['id'], $req->all()), 'Diagnosis recorded', 201);
    }

    public function visitDiagnosisDelete(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('visits.consult');
        (new VisitService())->deleteDiagnosis((int) $p['id'], (int) $p['diagnosisId']);
        Response::success(null, 'Diagnosis removed');
    }

    // ================= CLINICAL CATALOGUES =================

    /** Searchable examination findings used by the consultation multi-select. */
    public function clinicalFindings(Request $req): void
    {
        AuthorizationService::requirePermission('visits.view');
        Response::success((new ClinicalFindingService())->list($req->all()));
    }

    /** Add a custom finding to the catalogue (or return the existing match). */
    public function clinicalFindingStore(Request $req): void
    {
        AuthorizationService::requirePermission('visits.consult');
        $result = (new ClinicalFindingService())->create($req->all());
        Response::success(
            $result,
            $result['existing'] ? 'Finding already in the list — selected' : 'Examination finding saved',
            $result['existing'] ? 200 : 201
        );
    }

    // ================= PRESCRIPTIONS =================

    public function prescriptions(Request $req): void
    {
        AuthorizationService::requirePermission('prescriptions.view');
        Response::success((new PrescriptionService())->list($req->all()));
    }

    public function prescriptionShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('prescriptions.view');
        Response::success((new PrescriptionService())->get((int) $p['id']));
    }

    public function prescriptionStore(Request $req): void
    {
        AuthorizationService::requirePermission('prescriptions.create');
        Response::success((new PrescriptionService())->create($req->all()), 'Prescription created', 201);
    }

    public function prescriptionCancel(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('prescriptions.create');
        Response::success((new PrescriptionService())->cancel((int) $p['id']), 'Prescription cancelled');
    }

    public function prescriptionSalesDraft(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('prescriptions.view');
        Response::success(
            (new PrescriptionService())->createSalesDraft((int) $p['id']),
            'Draft invoice ready'
        );
    }

    // ================= PHARMACY =================

    public function pharmacyQueue(Request $req): void
    {
        AuthorizationService::requirePermission('pharmacy.view');
        Response::success((new PrescriptionService())->queue($req->all()));
    }

    public function pharmacyPrepare(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('pharmacy.view');
        Response::success((new PharmacyService())->prepare((int) $p['id'], $req->input('location_id') ? (int) $req->input('location_id') : null));
    }

    public function pharmacyDispense(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('pharmacy.dispense');
        Response::success((new PharmacyService())->dispense((int) $p['id'], $req->all()), 'Medicines dispensed');
    }

    public function pharmacyDispensings(Request $req): void
    {
        AuthorizationService::requirePermission('pharmacy.view');
        Response::success((new PharmacyService())->list($req->all()));
    }

    public function pharmacyDispensingShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('pharmacy.view');
        Response::success((new PharmacyService())->get((int) $p['id']));
    }

    /** The edit worksheet for a bill: what it holds now and what may be given. */
    public function pharmacyDispensingEdit(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('pharmacy.dispense');
        Response::success((new PharmacyService())->prepareEdit((int) $p['id']));
    }

    /** Correct an existing dispensing in place (same bill, same invoice). */
    public function pharmacyDispensingUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('pharmacy.dispense');
        Response::success((new PharmacyService())->update((int) $p['id'], $req->all()), 'Dispensing updated');
    }

    // ================= LABORATORY =================

    public function labTests(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.view');
        Response::success((new LaboratoryService())->tests($req->all()));
    }

    public function labTestCategories(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.view');
        Response::success(['rows' => (new LaboratoryService())->categories()]);
    }

    public function labTestCategoryStore(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.manage');
        Response::success((new LaboratoryService())->saveCategory($req->all()), 'Category created', 201);
    }

    public function labSpecimens(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.view');
        Response::success((new LabCatalogService())->list('specimen', $req->all()));
    }

    public function labSpecimenStore(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.manage');
        $row = (new LabCatalogService())->create('specimen', $req->all());
        Response::success(
            $row,
            $row['existing'] ? 'Specimen already exists' : 'Specimen added',
            $row['existing'] ? 200 : 201
        );
    }

    public function labUnits(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.view');
        Response::success((new LabCatalogService())->list('unit', $req->all()));
    }

    public function labUnitStore(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.manage');
        $row = (new LabCatalogService())->create('unit', $req->all());
        Response::success(
            $row,
            $row['existing'] ? 'Test unit already exists' : 'Test unit added',
            $row['existing'] ? 200 : 201
        );
    }

    public function labTestStore(Request $req): void
    {
        AuthorizationService::requirePermission('labtests.manage');
        Response::success((new LaboratoryService())->saveTest(null, $req->all()), 'Test created', 201);
    }

    public function labTestUpdate(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('labtests.manage');
        Response::success((new LaboratoryService())->saveTest((int) $p['id'], $req->all()), 'Test updated');
    }

    public function labOrdersSummary(Request $req): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success((new LaboratoryService())->ordersSummary());
    }

    public function labOrders(Request $req): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success((new LaboratoryService())->orders($req->all()));
    }

    public function labOrderStart(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.process');
        Response::success((new LaboratoryService())->startOrder((int) $p['id']), 'Lab order started');
    }

    public function labOrderShow(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success((new LaboratoryService())->getOrder((int) $p['id']));
    }

    public function labOrderStore(Request $req): void
    {
        AuthorizationService::requirePermission('laborders.create');
        Response::success((new LaboratoryService())->createOrder($req->all()), 'Lab order created', 201);
    }

    public function labOrderItemStatus(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.process');
        Response::success(
            (new LaboratoryService())->setItemStatus((int) $p['id'], (int) $p['itemId'], (string) $req->input('status'), $req->all()),
            'Lab test status updated'
        );
    }

    /**
     * Request a new sample for a lost / rejected / uncollectable one. The test
     * itself is kept — its history records the failed attempt.
     */
    public function labOrderRecollect(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.process');
        Response::success(
            (new LaboratoryService())->requestRecollection((int) $p['id'], (int) $p['itemId'], $req->all()),
            'Recollection requested'
        );
    }

    /** Full status history of an order: status, reason, notes, user, time. */
    public function labOrderHistory(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success(['rows' => (new LaboratoryService())->statusHistory((int) $p['id'])]);
    }

    public function labOrderResult(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.process');
        Response::success((new LaboratoryService())->saveResult((int) $p['id'], (int) $p['itemId'], $req->all()), 'Result saved');
    }

    /** Correct an already-released result (audited, `laborders.override`). */
    public function labOrderResultAmend(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.process');
        Response::success(
            (new LaboratoryService())->amendResult((int) $p['id'], (int) $p['itemId'], $req->all()),
            'Result amended'
        );
    }

    /** Resolve a printed QR / tube label to its order (company-scoped). */
    public function labOrderScan(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success((new LaboratoryService())->resolveScan((string) ($p['token'] ?? '')));
    }

    public function labOrderCancel(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.create');
        Response::success((new LaboratoryService())->cancelOrder((int) $p['id'], $req->all()), 'Lab order cancelled');
    }

    public function patientLabResults(Request $req, array $p): void
    {
        AuthorizationService::requirePermission('laborders.view');
        Response::success(['rows' => (new LaboratoryService())->resultsForPatient((int) $p['id'])]);
    }
}
