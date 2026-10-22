<?php

/**
 * Pharmacy / dispensing layer on top of the ERP core.
 *
 * A prescription is filled from real medicine stock, so the whole flow lives in
 * inventory/sales/accounting core:
 *
 *   Prescription -> FEFO batch selection -> InventoryService issue
 *   -> pharmacy_dispensing records -> SalesService invoice (no double issue)
 *   -> optional PaymentService payment -> accounting (existing pipeline)
 *
 * FEFO = First Expire, First Out: the batch with the nearest expiry date is
 * consumed first. Inventory is the single source of truth.
 */
class PharmacyService
{
    private InventoryService $inventory;
    private SalesService $sales;
    private PaymentService $payments;

    public function __construct()
    {
        $this->inventory = new InventoryService();
        $this->sales = new SalesService();
        $this->payments = new PaymentService();
    }

    /**
     * Stock rows for a product at a store in FEFO order (First Expire, First
     * Out). Rows without a batch are placed last. Only rows with on-hand
     * available quantity are returned.
     */
    public function batches(int $productId, ?int $locationId = null): array
    {
        ClinicService::ensureSchema();
        $locationId = $locationId ?: Context::locationId();
        if (!$locationId) {
            return [];
        }
        return DB::fetchAll(
            'SELECT sb.id AS balance_id, sb.batch_id, sb.location_id, sb.available_quantity,
                    sb.avg_cost, b.batch_no, b.expiry_date, b.manufactured_date,
                    DATEDIFF(b.expiry_date, CURDATE()) AS days_to_expiry
             FROM stock_balances sb
             LEFT JOIN batches b ON b.id = sb.batch_id
             WHERE sb.company_id = ? AND sb.location_id = ? AND sb.product_id = ?
               AND sb.variant_id IS NULL AND sb.available_quantity > 0
             ORDER BY (b.expiry_date IS NULL), b.expiry_date ASC, sb.id ASC',
            [Context::companyId(), $locationId, $productId]
        );
    }

    /**
     * Build the dispensing worksheet for a prescription: each item with its
     * remaining quantity, current stock and FEFO batch suggestions.
     */
    public function prepare(int $prescriptionId, ?int $locationId = null): array
    {
        ClinicService::ensureSchema();
        $locationId = $locationId ?: Context::locationId();
        $rx = (new PrescriptionService())->get($prescriptionId);
        $items = [];
        foreach ($rx['items'] as $item) {
            $remaining = max(0, (float) $item['quantity'] - (float) $item['dispensed_quantity']);
            $batches = $this->batches((int) $item['product_id'], $locationId);
            $available = 0.0;
            foreach ($batches as $b) {
                $available += (float) $b['available_quantity'];
            }
            $item['remaining_quantity'] = Money::round($remaining);
            $item['available_quantity'] = Money::round($available);
            $item['batches'] = $batches;
            $items[] = $item;
        }
        $rx['items'] = $items;
        $rx['location_id'] = $locationId;
        // What has already been billed from this prescription, with the reason
        // each bill can (or cannot) still be corrected in place. The screen uses
        // this instead of offering a second "Dispense" that would raise a second
        // invoice for the same medicines.
        $rx['dispensings'] = $this->history($prescriptionId);
        return $rx;
    }

    /**
     * Every dispensing of a prescription, decorated with its editability, so a
     * correction edits the existing bill instead of creating another one.
     */
    public function history(int $prescriptionId): array
    {
        $rows = DB::fetchAll(
            'SELECT d.id, d.dispensing_no, d.dispensing_date, d.status, d.total_amount,
                    d.payment_id, d.sales_invoice_id, d.location_id,
                    si.invoice_no, si.status AS invoice_status, si.paid_amount
             FROM pharmacy_dispensings d
             LEFT JOIN sales_invoices si ON si.id = d.sales_invoice_id
             WHERE d.prescription_id = ? AND d.company_id = ?
             ORDER BY d.id DESC',
            [$prescriptionId, Context::companyId()]
        );
        foreach ($rows as $i => $row) {
            $state = $this->editState($row);
            $rows[$i]['can_edit'] = $state['can_edit'];
            $rows[$i]['edit_blocked_reason'] = $state['reason'];
        }
        return $rows;
    }

    /**
     * Can this dispensing still be corrected in place?
     *
     * Once money is allocated to the bill (a pharmacy payment or a part-paid
     * invoice) the medicines cannot simply be re-priced, so the pharmacist is
     * told to reverse the payment first instead of being refused mid-edit.
     */
    public function editState(array $row): array
    {
        if ((string) ($row['status'] ?? '') === 'cancelled') {
            return ['can_edit' => false, 'reason' => 'This dispensing was cancelled.'];
        }
        if (!empty($row['payment_id'])) {
            return ['can_edit' => false, 'reason' => 'A payment is recorded against this bill. Reverse the payment in Sales first, then edit it.'];
        }
        $invoiceId = (int) ($row['sales_invoice_id'] ?? 0);
        if ($invoiceId > 0) {
            $inv = DB::fetch(
                'SELECT invoice_no, status, paid_amount FROM sales_invoices WHERE id = ? AND company_id = ?',
                [$invoiceId, Context::companyId()]
            );
            if ($inv) {
                if ((string) $inv['status'] === 'void') {
                    return ['can_edit' => false, 'reason' => 'Sales invoice ' . $inv['invoice_no'] . ' is void.'];
                }
                if ((float) ($inv['paid_amount'] ?? 0) > 0.0001
                    || in_array((string) $inv['status'], ['paid', 'partial'], true)) {
                    return ['can_edit' => false, 'reason' => 'Sales invoice ' . $inv['invoice_no'] . ' is already paid or part-paid. Reverse the payment first.'];
                }
            }
        }
        return ['can_edit' => true, 'reason' => ''];
    }

    /**
     * Dispense a prescription. Each line may specify the quantity to give now
     * and an optional batch_id; without a batch, FEFO is applied per line.
     *
     * This is the single place where medicines leave inventory: it issues real
     * stock through InventoryService, records the dispensing, then raises the
     * sales invoice / payment through the existing ERP pipeline.
     */
    public function dispense(int $prescriptionId, array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($prescriptionId, $data) {
            $cid = Context::companyId();
            $rx = (new PrescriptionService())->get($prescriptionId);
            if (in_array($rx['status'], ['cancelled', 'completed'], true)) {
                throw new AppException('This prescription is ' . $rx['status'] . ' and cannot be dispensed', 422);
            }
            $branchId = (int) ($data['branch_id'] ?? $rx['branch_id'] ?? Context::branchId());
            AuthorizationService::assertBranch($branchId);
            $locationId = (int) ($data['location_id'] ?? Context::locationId());
            if ($locationId <= 0) {
                throw new AppException('Select the pharmacy store', 422);
            }
            AuthorizationService::assertLocation($locationId);

            $lines = $data['items'] ?? [];
            if (!is_array($lines) || !$lines) {
                throw new AppException('Nothing to dispense', 422);
            }

            // Index the pharmacist's requested lines by prescription_item_id.
            $requested = [];
            foreach ($lines as $line) {
                $itemId = (int) ($line['prescription_item_id'] ?? 0);
                $qty = (float) ($line['quantity'] ?? 0);
                if ($itemId <= 0 || $qty <= 0) {
                    continue;
                }
                $requested[$itemId] = [
                    'quantity' => $qty,
                    'batch_id' => !empty($line['batch_id']) ? (int) $line['batch_id'] : null,
                ];
            }
            if (!$requested) {
                throw new AppException('Enter a quantity to dispense', 422);
            }

            $rxItems = [];
            foreach ($rx['items'] as $item) {
                $rxItems[(int) $item['id']] = $item;
            }

            // The bill this prescription already carries. A draft prepared in
            // Sales is superseded by this dispensing (one bill per dispense); a
            // posted bill is refused, because these medicines would be invoiced
            // a second time.
            $customerId = (int) ($rx['customer_id'] ?? 0);
            if ($customerId <= 0) {
                $patient = DB::fetch('SELECT customer_id FROM patients WHERE id = ?', [(int) $rx['patient_id']]);
                $customerId = (int) ($patient['customer_id'] ?? 0);
            }
            $draftId = (int) ($rx['draft_sales_invoice_id'] ?? 0);
            $linkedInvoice = $draftId > 0
                ? DB::fetch('SELECT id, invoice_no, status FROM sales_invoices WHERE id = ? AND company_id = ?', [$draftId, $cid])
                : null;
            if ($customerId > 0 && $linkedInvoice
                && !in_array((string) $linkedInvoice['status'], ['draft', 'void'], true)) {
                throw new AppException(
                    'Sales invoice ' . $linkedInvoice['invoice_no'] . ' is already ' . $linkedInvoice['status']
                    . ' for this prescription. Reverse it to draft (or edit that bill) before dispensing, otherwise the medicines are billed twice.',
                    422
                );
            }

            $no = DocumentNumber::next($cid, 'DISP', 'DISP-');
            $dispenseId = DB::insert('pharmacy_dispensings', [
                'company_id' => $cid,
                'branch_id' => $branchId,
                'location_id' => $locationId,
                'prescription_id' => $prescriptionId,
                'patient_id' => (int) $rx['patient_id'],
                'dispensing_no' => $no,
                'dispensing_date' => !empty($data['dispensing_date']) ? $data['dispensing_date'] : date('Y-m-d'),
                'status' => 'dispensed',
                'total_amount' => 0,
                'notes' => trim((string) ($data['notes'] ?? '')) ?: null,
                'dispensed_by' => Context::userId(),
            ]);

            $applied = $this->applyLines(
                $dispenseId,
                $rxItems,
                $requested,
                $locationId,
                $branchId,
                $no,
                (string) $rx['prescription_no']
            );
            $invoiceItems = $applied['items'];
            $total = $applied['total'];
            if (!$invoiceItems) {
                throw new AppException('Nothing to dispense', 422);
            }
            DB::update('pharmacy_dispensings', ['total_amount' => Money::round($total)], 'id = ?', [$dispenseId]);

            // Raise the sales invoice through the existing ERP pipeline. The
            // invoice carries no location_id so it does NOT issue stock again â€”
            // inventory was already moved above, batch by batch.
            $invoiceId = null;
            $paymentId = null;
            if ($customerId > 0) {
                // One bill per dispensing: the cashier's whole-prescription draft
                // is superseded here, instead of being left behind (and later
                // posted) as a second invoice for the same medicines.
                if ($linkedInvoice && (string) $linkedInvoice['status'] === 'draft') {
                    $this->sales->deleteDraft('invoices', (int) $linkedInvoice['id']);
                    DB::update('prescriptions', ['draft_sales_invoice_id' => null], 'id = ?', [$prescriptionId]);
                }
                $invoice = $this->sales->createInvoice([
                    'branch_id' => $branchId,
                    'customer_id' => $customerId,
                    'date' => date('Y-m-d'),
                    'invoice_type' => 'standard',
                    'notes' => 'Pharmacy dispensing ' . $no . ' (Rx ' . $rx['prescription_no'] . ')',
                    'items' => $invoiceItems,
                ]);
                $invoiceId = (int) $invoice['id'];
                // Link the invoice before posting: postInvoice() uses this link
                // to know the stock was already issued by the dispensing.
                DB::update('pharmacy_dispensings', ['sales_invoice_id' => $invoiceId], 'id = ?', [$dispenseId]);
                $posted = $this->sales->postInvoice($invoiceId, false);

                $methodId = (int) ($data['payment_method_id'] ?? 0);
                if ($methodId > 0) {
                    $pay = [
                        'branch_id' => $branchId,
                        'party_type' => 'customer',
                        'customer_id' => $customerId,
                        'payment_method_id' => $methodId,
                        'amount' => $posted['total_amount'],
                        'payment_date' => $posted['invoice_date'],
                        'allocations' => [['invoice_id' => $invoiceId, 'amount' => $posted['total_amount']]],
                        'notes' => 'Pharmacy ' . $no,
                        'purpose' => 'medicine',
                    ];
                    if (!empty($data['money_account_id'])) {
                        $pay['money_account_id'] = (int) $data['money_account_id'];
                    }
                    $payment = $this->payments->createAndPost($pay);
                    $paymentId = (int) $payment['id'];
                    DB::update('pharmacy_dispensings', ['payment_id' => $paymentId], 'id = ?', [$dispenseId]);
                }
            }

            $status = PrescriptionService::refreshStatus($prescriptionId);
            AuditService::log('DISPENSE', 'prescription', $prescriptionId, null, [
                'dispensing_no' => $no,
                'total' => Money::round($total),
                'status' => $status,
            ]);
            $out = $this->get($dispenseId);
            $out['prescription_status'] = $status;
            return $out;
        });
    }

    /**
     * The single place where a dispensing bill's lines touch stock.
     *
     * Every requested line is converted to base units, allocated across batches
     * (FEFO, or the batch the pharmacist picked), issued through InventoryService
     * and recorded on the dispensing plus the prescription item. Both a new
     * dispense and an edit of an existing one go through here, so a correction
     * can never take a different path than the original bill.
     *
     * @return array{items: array, total: float}
     */
    private function applyLines(
        int $dispenseId,
        array $rxItems,
        array $requested,
        int $locationId,
        int $branchId,
        string $no,
        string $rxNo
    ): array {
        $cid = Context::companyId();
        $invoiceItems = [];
        $total = 0.0;
        foreach ($requested as $itemId => $req) {
            if (!isset($rxItems[$itemId])) {
                continue;
            }
            $item = $rxItems[$itemId];
            $remaining = max(0, (float) $item['quantity'] - (float) $item['dispensed_quantity']);
            $give = min($req['quantity'], $remaining);
            if ($give <= 0.0001) {
                continue;
            }
            $productId = (int) $item['product_id'];
            $unitId = (int) ($item['unit_id'] ?? 0);
            if ($unitId <= 0) {
                $product = DB::fetch('SELECT unit_id FROM products WHERE id = ?', [$productId]);
                $unitId = (int) ($product['unit_id'] ?? 0);
            }
            $baseQty = $this->inventory->convertToBase($productId, $unitId, $give);
            $price = (float) ($item['sale_price'] ?? 0);

            // Allocate this line across batches (FEFO or the chosen batch).
            $allocations = $this->allocateBatches(
                $productId,
                $locationId,
                $baseQty,
                $req['batch_id'],
                $item
            );
            $lineCost = 0.0;
            foreach ($allocations as $alloc) {
                $this->inventory->issueStock([
                    'company_id' => $cid,
                    'branch_id' => $branchId,
                    'location_id' => $locationId,
                    'product_id' => $productId,
                    'batch_id' => $alloc['batch_id'],
                    'quantity' => $alloc['quantity'],
                    'unit_cost' => $alloc['unit_cost'],
                    'reference_type' => 'pharmacy_dispensing',
                    'reference_id' => $dispenseId,
                    'reference_no' => $no,
                    'txn_type' => 'dispense',
                    'notes' => 'Rx ' . $rxNo,
                ]);
                DB::insert('pharmacy_dispensing_items', [
                    'dispensing_id' => $dispenseId,
                    'prescription_item_id' => $itemId,
                    'product_id' => $productId,
                    'batch_id' => $alloc['batch_id'],
                    'quantity' => Money::round($alloc['quantity']),
                    'unit_price' => Money::round($price),
                    'line_total' => Money::round($alloc['quantity'] * $price),
                ]);
                $lineCost += $alloc['quantity'] * $alloc['unit_cost'];
            }
            // Update dispensed quantity on the prescription item.
            $newDispensed = (float) $item['dispensed_quantity'] + $give;
            DB::update('prescription_items', [
                'dispensed_quantity' => Money::round($newDispensed),
            ], 'id = ?', [$itemId]);

            $total += $give * $price;
            $avgUnitCost = $baseQty > 0 ? $lineCost / $baseQty : 0;
            $invoiceItems[] = [
                'product_id' => $productId,
                'unit_id' => $unitId,
                'quantity' => $give,
                'unit_price' => $price,
                'unit_cost' => Money::round($avgUnitCost),
            ];
        }
        return ['items' => $invoiceItems, 'total' => $total];
    }

    /**
     * Put back exactly the stock this dispensing took, batch by batch.
     *
     * Read from the inventory ledger (not recomputed from the Rx), so an edit
     * reverses the real movements, including a batch that has been emptied since.
     */
    private function restoreStock(int $dispenseId, int $branchId, string $no): void
    {
        $cid = Context::companyId();
        $txns = DB::fetchAll(
            "SELECT product_id, batch_id, location_id, quantity, unit_cost
             FROM inventory_transactions
             WHERE company_id = ? AND reference_type = 'pharmacy_dispensing'
               AND reference_id = ? AND txn_type = 'dispense' AND quantity < 0
             ORDER BY id ASC",
            [$cid, $dispenseId]
        );
        foreach ($txns as $txn) {
            $qty = abs((float) $txn['quantity']);
            if ($qty <= 0.0001) {
                continue;
            }
            $this->inventory->receiveStock([
                'company_id' => $cid,
                'branch_id' => $branchId,
                'location_id' => (int) $txn['location_id'],
                'product_id' => (int) $txn['product_id'],
                'batch_id' => $txn['batch_id'] !== null ? (int) $txn['batch_id'] : null,
                'quantity' => $qty,
                'unit_cost' => (float) $txn['unit_cost'],
                'reference_type' => 'pharmacy_dispensing_edit',
                'reference_id' => $dispenseId,
                'reference_no' => $no,
                'txn_type' => 'dispense_edit_reverse',
                'notes' => 'Returned to stock before editing ' . $no,
            ]);
        }
    }

    /**
     * The edit worksheet for one dispensing: the quantities it currently holds,
     * what other bills already took, and how much may be given now.
     */
    public function prepareEdit(int $dispensingId): array
    {
        ClinicService::ensureSchema();
        $dispensing = $this->get($dispensingId);
        $rx = (new PrescriptionService())->get((int) $dispensing['prescription_id']);
        $rxItems = [];
        foreach ($rx['items'] as $item) {
            $rxItems[(int) $item['id']] = $item;
        }
        // Base-unit quantity held by this bill, per prescription line.
        $heldBase = [];
        foreach ($dispensing['items'] as $line) {
            $itemId = (int) $line['prescription_item_id'];
            $heldBase[$itemId] = ($heldBase[$itemId] ?? 0) + (float) $line['quantity'];
        }
        $items = [];
        foreach ($heldBase as $itemId => $baseQty) {
            $rxItem = $rxItems[$itemId] ?? null;
            if (!$rxItem) {
                continue;
            }
            $unitId = (int) ($rxItem['unit_id'] ?? 0);
            $factor = $unitId > 0
                ? $this->inventory->convertToBase((int) $rxItem['product_id'], $unitId, 1)
                : 1.0;
            if ($factor <= 0) {
                $factor = 1.0;
            }
            $given = Money::round($baseQty / $factor);
            $otherBills = max(0, (float) $rxItem['dispensed_quantity'] - $given);
            $maxNow = max(0, (float) $rxItem['quantity'] - $otherBills);
            $batches = $this->batches((int) $rxItem['product_id'], (int) $dispensing['location_id']);
            $availableBase = $baseQty;
            foreach ($batches as $batch) {
                $availableBase += (float) $batch['available_quantity'];
            }
            $items[] = [
                'prescription_item_id' => (int) $itemId,
                'product_id' => (int) $rxItem['product_id'],
                'product_name' => $rxItem['product_name'],
                'sku' => $rxItem['sku'] ?? '',
                'unit_id' => $unitId,
                'unit_name' => $rxItem['unit_name'] ?? '',
                'unit_price' => (float) ($rxItem['sale_price'] ?? 0),
                'prescribed_quantity' => Money::round((float) $rxItem['quantity']),
                'given_quantity' => $given,
                'other_bills_quantity' => Money::round($otherBills),
                'max_quantity' => Money::round($maxNow),
                // This bill's own stock comes back before the new lines are issued.
                'available_quantity' => Money::round($availableBase / $factor),
                'batches' => $batches,
            ];
        }
        return [
            'dispensing' => $dispensing,
            'prescription' => [
                'id' => (int) $rx['id'],
                'prescription_no' => $rx['prescription_no'],
                'patient_name' => $rx['patient_name'],
                'mrn' => $rx['mrn'] ?? '',
                'doctor_name' => $rx['doctor_name'] ?? '',
            ],
            'location_id' => (int) $dispensing['location_id'],
            'items' => $items,
            'can_edit' => (bool) $dispensing['can_edit'],
            'edit_blocked_reason' => (string) $dispensing['edit_blocked_reason'],
        ];
    }


    /**
     * Correct an existing dispensing in place.
     *
     * A wrong quantity must not become a second bill: the stock this bill took is
     * put back, its sales invoice is reversed to draft, the corrected lines are
     * issued, and the SAME invoice is rewritten and re-posted. Inventory, the
     * prescription, the bill and the ledger therefore still describe one sale.
     */
    public function update(int $dispensingId, array $data): array
    {
        ClinicService::ensureSchema();
        return DB::transaction(function () use ($dispensingId, $data) {
            $cid = Context::companyId();
            $row = DB::fetch(
                'SELECT * FROM pharmacy_dispensings WHERE id = ? AND company_id = ? FOR UPDATE',
                [$dispensingId, $cid]
            );
            if (!$row) {
                throw new AppException('Dispensing record not found', 404);
            }
            $state = $this->editState($row);
            if (!$state['can_edit']) {
                throw new AppException($state['reason'], 422);
            }
            $prescriptionId = (int) $row['prescription_id'];
            $branchId = (int) $row['branch_id'];
            $locationId = (int) ($data['location_id'] ?? $row['location_id']);
            if ($locationId <= 0) {
                throw new AppException('Select the pharmacy store', 422);
            }
            AuthorizationService::assertBranch($branchId);
            AuthorizationService::assertLocation($locationId);

            $lines = $data['items'] ?? [];
            if (!is_array($lines)) {
                $lines = [];
            }
            $requested = [];
            foreach ($lines as $line) {
                $itemId = (int) ($line['prescription_item_id'] ?? 0);
                $qty = (float) ($line['quantity'] ?? 0);
                if ($itemId <= 0 || $qty <= 0) {
                    continue;
                }
                $requested[$itemId] = [
                    'quantity' => $qty,
                    'batch_id' => !empty($line['batch_id']) ? (int) $line['batch_id'] : null,
                ];
            }
            if (!$requested) {
                throw new AppException('Enter the corrected quantity — to take the bill away entirely, reverse it in Sales.', 422);
            }

            $no = (string) $row['dispensing_no'];
            $invoiceId = (int) ($row['sales_invoice_id'] ?? 0);
            $invoice = $invoiceId > 0
                ? DB::fetch('SELECT id, invoice_no, status FROM sales_invoices WHERE id = ? AND company_id = ?', [$invoiceId, $cid])
                : null;
            if ($invoice && !in_array((string) $invoice['status'], ['draft', 'posted'], true)) {
                throw new AppException('Sales invoice ' . $invoice['invoice_no'] . ' is ' . $invoice['status'] . ' and cannot be re-priced.', 422);
            }
            // A posted bill must be reopened before its lines can change; a bill
            // the cashier already returned to draft only needs its lines rewritten.
            $reopenInvoice = $invoice && (string) $invoice['status'] === 'posted';
            $rewriteInvoice = $invoice !== null && (string) $invoice['status'] === 'draft';
            $needsInvoiceRights = $invoice !== null;

            // The prescription lines as they were BEFORE this bill is unwound.
            $rx = (new PrescriptionService())->get($prescriptionId);
            $beforeItems = [];
            foreach ($rx['items'] as $item) {
                $beforeItems[(int) $item['id']] = $item;
            }
            $oldLines = DB::fetchAll('SELECT * FROM pharmacy_dispensing_items WHERE dispensing_id = ? ORDER BY id ASC', [$dispensingId]);
            $heldBase = [];
            foreach ($oldLines as $oldLine) {
                $itemId = (int) $oldLine['prescription_item_id'];
                $heldBase[$itemId] = ($heldBase[$itemId] ?? 0) + (float) $oldLine['quantity'];
            }

            if ($needsInvoiceRights && !AuthorizationService::can('sales.invoice')) {
                throw new AppException(
                    'Correcting this bill rewrites sales invoice ' . $invoice['invoice_no']
                    . '. Ask a user with sales-invoice rights, or reverse the payment first.',
                    403
                );
            }


            // 1. Undo this bill: stock back to the shelves, quantities off the Rx.
            $this->restoreStock($dispensingId, $branchId, $no);
            foreach ($heldBase as $itemId => $baseQty) {
                $item = $beforeItems[$itemId] ?? null;
                if (!$item) {
                    continue;
                }
                $unitId = (int) ($item['unit_id'] ?? 0);
                $factor = $unitId > 0
                    ? $this->inventory->convertToBase((int) $item['product_id'], $unitId, 1)
                    : 1.0;
                if ($factor <= 0) {
                    $factor = 1.0;
                }
                $back = $baseQty / $factor;
                DB::update('prescription_items', [
                    'dispensed_quantity' => Money::round(max(0, (float) $item['dispensed_quantity'] - $back)),
                ], 'id = ?', [$itemId]);
            }
            DB::execute('DELETE FROM pharmacy_dispensing_items WHERE dispensing_id = ?', [$dispensingId]);

            // 2. Reopen the bill, so its lines can be replaced instead of added to.
            if ($reopenInvoice) {
                $this->sales->reverseInvoiceToDraft($invoiceId);
            }

            // 3. Issue the corrected lines against fresh Rx balances.
            $fresh = (new PrescriptionService())->get($prescriptionId);
            $rxItems = [];
            foreach ($fresh['items'] as $item) {
                $rxItems[(int) $item['id']] = $item;
            }
            $applied = $this->applyLines(
                $dispensingId,
                $rxItems,
                $requested,
                $locationId,
                $branchId,
                $no,
                (string) $fresh['prescription_no']
            );
            if (!$applied['items']) {
                throw new AppException(
                    'Nothing to dispense — no prescription line has that quantity left. Nothing was changed.',
                    422
                );
            }
            $update = [
                'location_id' => $locationId,
                'total_amount' => Money::round($applied['total']),
            ];
            if (array_key_exists('notes', $data)) {
                $update['notes'] = trim((string) $data['notes']) ?: null;
            }
            if (!empty($data['dispensing_date'])) {
                $update['dispensing_date'] = $data['dispensing_date'];
            }
            DB::update('pharmacy_dispensings', $update, 'id = ?', [$dispensingId]);

            // 4. Rewrite the same invoice: no second bill, no second issue. A
            // posted bill is re-priced and posted again; one already returned to
            // draft stays a draft so the cashier keeps control of payment.
            if ($reopenInvoice || $rewriteInvoice) {
                $this->sales->replaceDraftInvoiceLines(
                    $invoiceId,
                    $applied['items'],
                    'Pharmacy dispensing ' . $no . ' (Rx ' . $fresh['prescription_no'] . ')'
                );
                if ($reopenInvoice) {
                    $this->sales->postInvoice($invoiceId, false);
                }
            }

            $status = PrescriptionService::refreshStatus($prescriptionId);
            AuditService::log('UPDATE', 'prescription', $prescriptionId, [
                'dispensing_no' => $no,
                'items' => array_map(fn ($line) => [
                    'prescription_item_id' => (int) $line['prescription_item_id'],
                    'quantity' => (float) $line['quantity'],
                ], $oldLines),
            ], [
                'dispensing_no' => $no,
                'total' => Money::round($applied['total']),
                'invoice_id' => $invoiceId ?: null,
                'status' => $status,
            ]);
            $out = $this->get($dispensingId);
            $out['prescription_status'] = $status;
            return $out;
        });
    }


    public function get(int $id): array
    {
        ClinicService::ensureSchema();
        $row = DB::fetch(
            'SELECT d.*, p.full_name AS patient_name, p.mrn,
                    r.prescription_no, u.full_name AS dispensed_by_name,
                    si.invoice_no, si.status AS invoice_status, si.paid_amount
             FROM pharmacy_dispensings d
             JOIN patients p ON p.id = d.patient_id
             JOIN prescriptions r ON r.id = d.prescription_id
             LEFT JOIN users u ON u.id = d.dispensed_by
             LEFT JOIN sales_invoices si ON si.id = d.sales_invoice_id
             WHERE d.id = ? AND d.company_id = ?',
            [$id, Context::companyId()]
        );
        if (!$row) {
            throw new AppException('Dispensing record not found', 404);
        }
        $row['items'] = DB::fetchAll(
            'SELECT di.*, pr.name AS product_name, pr.sku, b.batch_no, b.expiry_date
             FROM pharmacy_dispensing_items di
             JOIN products pr ON pr.id = di.product_id
             LEFT JOIN batches b ON b.id = di.batch_id
             WHERE di.dispensing_id = ? ORDER BY di.id ASC',
            [$id]
        );
        // Whether this bill can still be corrected in place (and why not).
        $state = $this->editState($row);
        $row['can_edit'] = $state['can_edit'];
        $row['edit_blocked_reason'] = $state['reason'];
        return $row;
    }

    public function list(array $q): array
    {
        ClinicService::ensureSchema();
        $where = ['d.company_id = ?'];
        $params = [Context::companyId()];
        if (!empty($q['from']) && !empty($q['to'])) {
            $where[] = 'd.dispensing_date BETWEEN ? AND ?';
            $params[] = $q['from'];
            $params[] = $q['to'];
        }
        $search = trim((string) ($q['search'] ?? ($q['q'] ?? '')));
        if ($search !== '') {
            $where[] = '(d.dispensing_no LIKE ? OR p.full_name LIKE ? OR r.prescription_no LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }
        $sqlWhere = implode(' AND ', $where);
        $page = max(1, (int) ($q['page'] ?? 1));
        $per = min(200, max(10, (int) ($q['per_page'] ?? 25)));
        $total = (int) (DB::fetch(
            'SELECT COUNT(*) c FROM pharmacy_dispensings d
             JOIN patients p ON p.id = d.patient_id
             JOIN prescriptions r ON r.id = d.prescription_id
             WHERE ' . $sqlWhere,
            $params
        )['c'] ?? 0);
        $offset = ($page - 1) * $per;
        $rows = DB::fetchAll(
            'SELECT d.*, p.full_name AS patient_name, p.mrn, r.prescription_no
             FROM pharmacy_dispensings d
             JOIN patients p ON p.id = d.patient_id
             JOIN prescriptions r ON r.id = d.prescription_id
             WHERE ' . $sqlWhere . '
             ORDER BY d.id DESC LIMIT ' . $per . ' OFFSET ' . $offset,
            $params
        );
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    /**
     * Consume the requested base quantity from batches in FEFO order. When a
     * specific batch is requested and has enough stock, only that batch is used.
     * Returns [['batch_id','quantity','unit_cost'], ...].
     */
    private function allocateBatches(int $productId, int $locationId, float $baseQty, ?int $batchId, array $item): array
    {
        $rows = $this->batches($productId, $locationId);
        if ($batchId) {
            $rows = array_values(array_filter($rows, fn ($r) => (int) $r['batch_id'] === $batchId));
        }
        $need = $baseQty;
        $allocations = [];
        foreach ($rows as $row) {
            if ($need <= 0.0001) {
                break;
            }
            $avail = (float) $row['available_quantity'];
            if ($avail <= 0) {
                continue;
            }
            $take = min($avail, $need);
            $allocations[] = [
                'batch_id' => $row['batch_id'] !== null ? (int) $row['batch_id'] : null,
                'quantity' => Money::round($take),
                'unit_cost' => (float) ($row['avg_cost'] ?? 0),
            ];
            $need -= $take;
        }
        if ($need > 0.0001) {
            $name = (string) ($item['product_name'] ?? ('Product #' . $productId));
            throw new AppException(
                $name . ' â€” only ' . Money::round($baseQty - $need) . ' in stock, cannot dispense ' . Money::round($baseQty) . '.',
                422,
                ['product_id' => $productId, 'requested' => $baseQty, 'available' => Money::round($baseQty - $need)]
            );
        }
        return $allocations;
    }
}
