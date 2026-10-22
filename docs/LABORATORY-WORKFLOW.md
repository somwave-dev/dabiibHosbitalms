# Laboratory order & test workflow

Real benches do not live in a straight line. A patient leaves before giving blood,
someone refuses a test, a sample is haemolysed, a tube is lost in transport — and
none of that may ever erase a medical record. This document describes how SEVEN12
records those cases.

The implementation lives in `backend/services/LaboratoryService.php` (rules),
`backend/services/ClinicService.php` (schema guard) and
`frontend/assets/js/pages/clinic-lab.js` (bench screen).

## 1. Test status and order status are different things

An order can hold several tests, and they fail independently.

* **Test status** (`lab_order_items.status`) is moved by the bench.
* **Order status** (`lab_orders.status`) is **always derived** by
  `LaboratoryService::deriveOrderStatus()` — never set by hand — so one lost
  sample can never cancel a whole order.

| Derived order status | When | Reads as |
| --- | --- | --- |
| `ordered` | no test has started | Pending |
| `sample_collected` | at least one sample is collected, nothing on the bench | In progress |
| `processing` | at least one test is processing, postponed or awaiting a new sample | In progress |
| `partially_completed` | some tests completed, others still open | Partially completed |
| `completed` | every test completed | Completed |
| `cancelled` | every test closed without a result (cancelled / refused / left / did not return) | Cancelled |

Example: 1 completed + 1 processing + 1 sample lost + 1 patient refused → the
order reads **Partially completed**, and each test keeps its own outcome.

## 2. Test statuses

| Status | Meaning | Reason required |
| --- | --- | --- |
| `ordered` | ordered, nothing done yet (shown as *Pending*) | no |
| `sample_collected` | sample in hand | no |
| `processing` | on the bench | no |
| `completed` | result released — reachable **only** through Enter result | — |
| `sample_not_collected` | patient was there, no sample could be taken | **yes** |
| `sample_rejected` | insufficient, wrong container, haemolysis, contamination, mislabeled, expired, damaged | **yes** |
| `sample_lost` | sample lost in the laboratory / transport | **yes** |
| `recollection_required` | a new sample has been requested | **yes** |
| `patient_refused` | patient declined the test | **yes** |
| `patient_left` | patient left before collection | **yes** |
| `patient_did_not_return` | patient never came back for the recollection | **yes** |
| `cancelled` | test cancelled (ordered in error, no longer required…) | **yes** |

## 3. Allowed transitions

```
ordered ─┬─▶ sample_collected ─▶ processing ─▶ completed        (via Enter result)
         ├─▶ sample_not_collected ─▶ recollection_required ─▶ sample_collected ─▶ …
         ├─▶ patient_left / patient_refused / patient_did_not_return   (terminal)
         └─▶ cancelled                                                  (terminal)

sample_collected ─▶ sample_rejected ─▶ recollection_required ─▶ sample_collected ─▶ …
sample_collected ─▶ sample_lost     ─▶ recollection_required ─▶ sample_collected ─▶ …
processing       ─▶ sample_rejected / sample_lost ─▶ recollection_required ─▶ …
processing       ─▶ cancelled       (reason required)

completed ─▶ processing   (override only: withdraw a released result)
cancelled ─▶ ordered      (override only: reopen a test)
```

Anything else is refused with HTTP 422. Repeating the current status is refused
too, so a double-clicked button or a retried request cannot produce duplicate
events.

## 4. Recollection never duplicates the order

Requesting a new sample re-uses the **same test row**: the status becomes
`recollection_required`, `recollection_requested_at` is stamped and
`recollection_count` is incremented. The lost / rejected attempt stays in the
order and in the audit trail, and the test continues in the same order — no second
order, no confusing duplicate.

## 5. Audit trail and status history

Every transition is written to the shared `audit_logs` table (action `STATUS`,
`RECOLLECT`, `RESULT`, `CANCEL`), with the old status, the new status, the reason,
the notes, the user and the time. **There is no second history table** —
`LaboratoryService::statusHistory()` reads the audit rows back, and the order
detail page renders them as the *Status history* timeline:

```
27-09-2026 15:30  Processing -> Sample lost
                  Reason: Sample lost in laboratory
                  by Abdishakur Mohamed
27-09-2026 15:45  Recollection requested
                  Reason: Sample lost in laboratory
                  by Lab Technician
```

A test that was cancelled or refused keeps its row, its reason and its released
result (if any). Nothing in this workflow runs `DELETE`.

Cancelling the **whole** order follows the same rule: `POST /lab-orders/{id}/cancel`
refuses an empty reason (422), so an order is never cancelled silently, and the
reason is copied onto every test it closes. Tests that already released a result
are left exactly as they are, and an order whose every test has a result cannot be
cancelled at all — move those individual tests instead.

## 6. Result entry is restricted

`Enter result` is offered (and accepted) only for `ordered`, `sample_collected`
and `processing`. A cancelled, refused, left, lost, rejected,
did-not-return or recollection-required test cannot receive a result — the
laboratory must collect a valid sample first. A test is completed *by* its result,
never by a status change: posting `completed` to the status endpoint is refused
and points the caller at Enter result.

## 7. Who may do what

| Permission | Grants |
| --- | --- |
| `laborders.view` | read the order, its tests and the status history |
| `laborders.process` | collect samples, process, enter results, change statuses, request recollection |
| `laborders.create` | raise an order, cancel a whole order |
| `laborders.override` | move a **finished** test (withdraw a released result, reopen a cancelled test) |

`laborders.override` is a separate grant on purpose: a released result may only be
changed by someone who was explicitly given that right, and the picklist hides
override-only targets from everyone else.

## 8. Money is never touched here

A lost, rejected, refused or cancelled test does **not** refund, reverse or
rewrite any charge: `lab_orders.total_amount` / `discount_amount` stay exactly as
billed, no invoice or journal entry is created or changed, and the status modal
says so. Test status and payment status are separate decisions; a laboratory
refund is a management action, not a side effect of a bench status.

## 9. Real-time

Every mutation writes an audit row, which is also the event stream
(`docs/REALTIME-SYNC.md`). The detail page subscribes with
`scope: { lab_order_id: N }` and repaints its payload in place:

* test status, order status, action buttons, result availability,
* the summary counters (`counts`) and the *Status history* panel,
* the orders list (via the `clinic` topic) on any other open screen.

No browser refresh is ever required, and the page suppresses the echo of its own
write so one action repaints once.

## 10. Schema additions

`ClinicService::ensureSchema()` adds, idempotently:

* `lab_orders`: `status_reason`, `status_notes`, `status_at`, `status_by`
* `lab_order_items`: `status_reason`, `status_notes`, `status_at`, `status_by`,
  `recollection_requested_at`, `recollection_count`
* index `lab_order_items.idx_loi_status` (the Pending / Exceptions lists filter on it)

All of it is additive: no column is renamed, dropped or rewritten, and existing
orders keep working.

## 11. Request screen and printed slip

The picker groups tests into one card per category. Each category card can be
collapsed from its header, and its chip keeps the *selected / available* count.
The catalogue registration form uses the same idea: category is a card grid
(including **Uncategorized**), not a dropdown — the native select stays in the
form only so `FormData` and the shared quick-add keep working. Specimen and unit
are searchable picklists backed by `lab_catalog_options`; the **+ Add New** panel
posts to `/lab-specimens` or `/lab-units`, selects the returned row and never
rewrites the specimen/unit text stored on an existing test.

`Print` builds an A4 request with the clinic logo, a draft-summary QR that
contains no patient identifiers, patient details, the referring doctor when one
was selected, bordered item lines, and subtotal / discount / tax / total
calculated in integer cents.
The pre-submit slip opens the window before fetching the logo or QR (so the
browser counts it as a user gesture) and prints once the images resolve or after
a short timeout. Its QR is a human-readable request summary because the order
does not exist yet.

A saved order also has **Print request** on its detail page and in the order
list. That slip carries the real order number, `qr_token`, requesting doctor and
a QR that opens the authenticated order through `UI.frontendAppUrl()`.

## 12. Final results report

**Print report** (order detail, results-entry screen, test-details modal and
completed rows in the order list) builds the *result* document — never the
request slip:

* configured hospital logo/header from `UI.docHeader` and `UI.companyInfo()`,
* patient name, MRN, age/sex, phone and blood group,
* order number, order date/time, doctor (or **Not assigned**), visit, priority,
  derived order status,
* specimen type(s) and collection date/time from the saved rows,
* one row per test with its saved result, unit, reference range, flag, status
  and result comments,
* `H` / `L` flags only when both the result and the reference range are numeric;
  an out-of-range value is a clinical finding and is **saved**, not rejected by
  the entry form,
* explicit **Pending** for tests without a saved result,
* laboratory/clinical notes, performed/verified/released signature lines and
  the report generation timestamp,
* a QR deep link into the authenticated order; no patient data is encoded in
  the QR, and the server still enforces company and permission checks.

The final report deliberately omits prices: charges live on the request slip and
the billing documents, not on the clinical result.

## 13. Checking it

```bash
php tools/lab-status-check.php          # 66 checks, runs in a rolled-back transaction
node tools/clinic-lab-newtest-check.js  # 121 checks, drives the bench UI
node tools/_lab-entry-render-check.js   # results entry, QR deep link and final report
node tools/_lab-order-render-check.js   # request form and request slip
node tools/lab-order-ui-check.js        # 84 checks, real Chrome against the live app
```

`lab-status-check.php` also proves the database is untouched: it opens a
transaction, drives every case and always rolls back, so no order, result or audit
row survives the run. `lab-order-ui-check.js` goes further — it creates an order
through the real form, then collects the sample, marks it lost with a reason,
accepts the recollection prompt, collects the new sample and finally provokes three
refusals (a status and a cancel without a reason, `completed` without a result) to
show that the rules hold over HTTP as well as in the service. It removes everything
it created and reports the table counts afterwards.

