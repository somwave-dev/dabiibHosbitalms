# Real-time sync (global change feed)

Every open browser tab stays in step with the database without a page reload, over
one shared connection per tab. This document is the contract: the wire format, the
event catalogue, the permission rules, and how to extend it.

- Backend: `backend/services/RealtimeService.php`, `backend/controllers/SyncController.php`
- Config: `realtime` block in `backend/config/settings.php` (overridable per host in `settings.local.php`)
- Frontend: `frontend/assets/js/core/realtime.js` (the bus), `app.js` (status pill, badge),
  `core/datatables.js` (list auto-refresh), `pages/pages.js` (`Pages.live` / `Pages.liveReload`),
  `pages/clinic.js` (scoped patient/visit/appointment/doctor views)

## 1. Why there is no message broker

The stack is classic Apache + mod_php: no long-lived worker process, no queue. But
every mutation in the app already calls `AuditService::log()`, and `audit_logs.id`
is an app-assigned/`AUTO_INCREMENT` primary key. That makes the audit trail a
monotonic, gap-free **event log for free**:

* ordering is the id order,
* `id > cursor` is an index range scan (cheap even at millions of rows),
* a client cannot miss a row between two reads, which a `created_at`
  (second-resolution) cursor cannot promise,
* writes stay single-round-trip: nothing extra happens on the hot path.

A browser holds `cursor = <last audit id it saw>` and asks for the delta. That is the
whole transport.

## 2. Endpoints

Both endpoints return **the same payload**; only the framing differs. A client may use
either one and sees identical events.

### 2.1 `GET /api/v1/sync/changes` — JSON cursor poll

| param | meaning |
| --- | --- |
| `since` | resume after this audit id. **Omitted = start at the current head** (a fresh page load replays nothing). `since=0` replays from the beginning (debugging / backfill). |
| `topics` | optional allowlist, e.g. `topics=clinic,sales`. Rows in other families are consumed silently (the cursor still advances) so a client that only cares about one module gets a smaller payload. |

```jsonc
{
  "cursor": 2487,          // safe resume point: everything <= this is accounted for
  "head": 2487,            // newest row this session may know about
  "pending": false,        // true → rows are waiting, ask again immediately
  "gap": false,            // true → you fell behind; refresh everything instead
  "since": 2480,           // the since this response actually used
  "topics": ["clinic"],    // coarse families present in `events`
  "events": [ /* see 2.3 */ ],
  "unread": 3,             // notification badge count for the current user
  "realtime": { "enabled": true, "sse": true, "poll_ms": 4000, "tick_ms": 1500,
                "lifetime": 25, "heartbeat": 10, "batch": 200 },
  "server_time": "2026-09-27T01:41:12+03:00"
}
```

`cursor` only ever advances over rows that were actually examined, so a batch clipped
by `realtime.batch` is read on the next call (`pending` says "ask again now") instead
of being skipped. If a client is more than `MAX_REPLAY` rows behind (2 000), the
response jumps the cursor to `head` and sets `gap: true`; the client then refreshes
broadly rather than replaying a stale backlog.

### 2.2 `GET /api/v1/realtime/stream` — Server-Sent Events

Same payload, pushed. Requires `realtime.enabled` and `realtime.sse`; otherwise the
endpoint answers `409` with a JSON error and the client falls back to polling.

```
retry: 4000                       ← reconnect delay hint the browser honours

id: 2487                          ← Last-Event-ID = the cursor
event: changes
data: {"cursor":2487,"head":2487,"pending":false,"gap":false, ...}

: ping 2487 1758933671            ← comment keep-alive (never moves the cursor)

event: bye
data: {"reason":"lifetime","cursor":2487}
```

* The **baseline frame** is sent immediately, so a client knows where it stands
  without waiting for a write.
* `id:` carries the cursor. On a dropped connection the browser re-sends it as
  `Last-Event-ID`, and the server resumes exactly there — no gap, no duplicates.
* Idle connections get a `: ping` comment every `realtime.heartbeat` seconds.
* The stream closes itself after `realtime.lifetime` seconds (default 25) and sends
  `bye` first. Each open stream occupies one Apache worker, so recycling is
  deliberate: the client reconnects at once and workers never pile up behind a
  long-idle tab. `lifetime` is capped at 120 s per request.
* The session lock is released (`session_write_close()`), so the same tab can keep
  writing through normal API calls while its stream is open.
* Output buffering must be off. This deployment has `output_buffering=0`,
  `zlib.output_compression=Off`, `implicit_flush=On` and no `mod_deflate` rule, and
  the controller also calls `ob_end_flush()` + `flush()` per frame. On a host that
  buffers responses (some shared hosts, `mod_deflate` on `text/event-stream`, a CDN),
  set `realtime.sse => false`: the client then polls and nothing else changes.
* Auth is the session cookie (EventSource cannot send headers); CSRF is not required
  for GET.

### 2.3 Event shape

```jsonc
{
  "id": 2486,                     // audit_logs.id — also the SSE event id
  "event": "appointment.created", // <family>.<verb> — stable, addressable name
  "topic": "clinic",              // coarse family for list pages
  "family": "appointment",        // singular, plural-proof key
  "entity": "appointment",        // raw audit entity_type (kept for compatibility)
  "entity_type": "appointment",
  "entity_id": 1,
  "action": "CREATE",             // raw audit action
  "scope": {                      // routing hints, enriched from the row + parents
    "branch_id": 1, "patient_id": 1, "doctor_id": 1, "appointment_id": 1
  },
  "user_id": 1,
  "at": "2026-09-27 01:39:58"
}
```

`scope` is what lets one component on a page repaint without the page re-rendering:
the patient profile listens for `scope.patient_id`, the visit page for
`scope.visit_id`, the doctor board for `scope.doctor_id`. It is built from a
**whitelist** of foreign-key columns (`RealtimeService::SCOPE_KEYS`) on the changed
row, then recursively from its parents (two hops, `SCOPE_DEPTH`), e.g.

```
prescription_items#12  →  {prescription_item_id:12, prescription_id:157, visit_id:88,
                           patient_id:12, doctor_id:3, branch_id:1, customer_id:114}
```

A row whose table cannot be enriched still carries `branch_id`. Nothing else from the
row is ever echoed, and a row whose `company_id` differs from the caller's is
dropped. Enrichment costs at most a handful of primary-key lookups per event and is
cached per request; disable it with `realtime.enrich => false` if a deployment ever
needs the leanest possible feed (consumers then fall back to topic-level refresh).

## 3. Event catalogue

`verb` is derived from the audit action: `CREATE→created`, `UPDATE→updated`,
`DELETE→deleted`, `POST→posted`, `VOID→voided`, `APPROVE→approved`,
`APPROVE_COMPLETE→completed`, `CLOSE→closed`, `RESTORE→restored`,
`ADJUSTMENT→adjusted`, `ALLOCATE→allocated`, `DISPENSE→dispensed`, `PAYMENT→paid`,
`RESULT→result_recorded`, `TRANSFER→transferred`, `COST_UPDATE→cost_updated`,
`RETURN_STOCK→stock_returned`, `REVERSE_DRAFT→reverted`, `LOGIN→login`,
`LOGOUT→logout`. Anything new falls back to its own lowercase name, so adding an
audit action never breaks the feed.

Plural audit entity types fold onto the singular family (`customers` → `customer`,
`sales_invoices` → `sales_invoice`), so both spellings produce one event name.

| audit entity_type | family | topic | scope keys resolved | example events |
| --- | --- | --- | --- | --- |
| `patient` | patient | clinic | patient_id, customer_id, branch_id | `patient.created/updated/deleted` |
| `patient_allergy` | patient_allergy | clinic | allergy_id, patient_id | `patient_allergy.created/deleted` |
| `patient_history` | patient_history | clinic | history_id, patient_id | `patient_history.created/deleted` |
| `doctor` | doctor | clinic | doctor_id, branch_id, department_id | `doctor.created/updated/deleted` |
| `appointment` | appointment | clinic | appointment_id, patient_id, doctor_id, branch_id | `appointment.created/updated/deleted` |
| `visit` | visit | clinic | visit_id, patient_id, doctor_id, appointment_id | `visit.created/updated` |
| `visit_vitals` | visit_vital | clinic | vital_id, visit_id, patient_id, doctor_id | `visit_vital.created` |
| `diagnosis` | diagnosis | clinic | diagnosis_id, visit_id, patient_id | `diagnosis.created/deleted` |
| `prescription` | prescription | clinic | prescription_id, visit_id, patient_id, doctor_id | `prescription.created/updated` |
| `prescription_items` | prescription_item | clinic | prescription_item_id, prescription_id, visit_id, patient_id | `prescription_item.created/updated/deleted` |
| `pharmacy_dispensings` | dispensing | clinic | dispensing_id, prescription_id, patient_id, invoice_id | `dispensing.created/dispensed` |
| `lab_test` | lab_test | clinic | lab_test_id | `lab_test.created/updated` |
| `lab_orders` | lab_order | clinic | lab_order_id, visit_id, patient_id, doctor_id | `lab_order.created/updated/cancel` |
| `lab_order_items` | lab_order_item | clinic | lab_order_item_id, lab_order_id, visit_id, patient_id | `lab_order_item.updated/result_recorded/status/recollect` |

`lab_order_item` is the exception workflow: `status` fires on every bench status
change (sample collected, processing, sample lost/rejected, patient left/refused,
cancelled, override), `recollect` when a new sample is requested, and
`result_recorded` when a result is released. A laboratory detail page subscribes
with `scope: { lab_order_id: N }`, so it repaints only for its own order while the
orders list reloads on the `clinic` topic.
| `product` | product | catalog | product_id, branch_id | `product.created/updated/deleted/restored/cost_updated` |
| `product_images` | product_image | catalog | product_image_id, product_id | `product_image.created/deleted/updated` |
| `customers` | customer | sales | customer_id, branch_id | `customer.created/updated` |
| `suppliers` | supplier | purchasing | supplier_id, branch_id | `supplier.created/updated` |
| `employees` | employee | admin | employee_id, branch_id, department_id | `employee.updated` |
| `sales_order` | sales_order | sales | sales_order_id, customer_id, branch_id | `sales_order.created/updated/approved` |
| `sales_invoice` / `sales_invoices` | sales_invoice | sales | invoice_id, customer_id, sales_order_id, branch_id | `sales_invoice.created/updated/posted/voided` |
| `sales_return` | sales_return | sales | sales_return_id, customer_id, branch_id | `sales_return.posted/voided` |
| `delivery` | delivery | purchasing | delivery_id, customer_id | `delivery.posted` |
| `purchase_requests` | purchase_request | purchasing | purchase_request_id, branch_id | `purchase_request.created/updated` |
| `purchase_order` | purchase_order | purchasing | purchase_order_id, supplier_id, branch_id | `purchase_order.created/updated/approved/completed` |
| `goods_receipt` | goods_receipt | purchasing | goods_receipt_id, purchase_order_id, supplier_id | `goods_receipt.created/posted` |
| `purchase_invoice` | purchase_invoice | purchasing | purchase_invoice_id, supplier_id, branch_id | `purchase_invoice.created/posted/voided` |
| `purchase_return` | purchase_return | purchasing | purchase_return_id, supplier_id | `purchase_return.posted/voided` |
| `stock_adjustment` | stock_adjustment | inventory | adjustment_id, branch_id, location_id | `stock_adjustment.created/approved/adjusted/voided` |
| `stock_count` | stock_count | inventory | stock_count_id, branch_id, location_id | `stock_count.created/posted` |
| `stock_transfer` | stock_transfer | inventory | transfer_id, branch_id, location_id | `stock_transfer.created/approved/transferred` |
| `batches` | batch | inventory | batch_id, product_id, branch_id, location_id | `batch.created/updated` |
| `inventory_transactions` | inventory_transaction | inventory | inventory_transaction_id, product_id, branch_id, location_id | `inventory_transaction.created` |
| `journal_entry` | journal_entry | accounting | journal_entry_id, branch_id | `journal_entry.posted/voided` |
| `expense` | expense | accounting | expense_id, branch_id | `expense.created/updated` |
| `money_account` | money_account | accounting | money_account_id, branch_id | `money_account.created/updated` |
| `money_account_txns` | money_transaction | accounting | money_transaction_id, money_account_id | `money_transaction.created` |
| `money_account_transfers` | money_transfer | accounting | transfer_id, money_account_id | `money_transfer.created/voided` |
| `cash_session` | cash_session | accounting | cash_session_id, branch_id, location_id | `cash_session.created/closed` |
| `payment` | payment | sales | payment_id, customer_id, invoice_id | `payment.paid/voided/allocated` |
| `notification` | notification | alerts | notification_id, user_id | `notification.created` |
| `import` | import | admin | — | `import.created` |
| `settings` | settings | admin | — | `settings.updated` |
| `password_reset` | password_reset | admin | user_id | `password_reset.created` |

Unknown entity types are not an error: they get `family = <lowercased type>`,
`topic = other`, and their events still arrive (`<family>.<verb>`) — a new module only
becomes *richly* addressable once its family is added to `RealtimeService::FAMILIES`
(one array entry: table, own scope key, parent hops).

## 4. Permissions and tenancy

Every payload is scoped twice, server-side; the browser can ask for less but never more.

1. **Tenant + branch.** Rows come from `company_id = <session company>`, and a
   branch-scoped user additionally only sees rows of their branch plus the
   company-wide rows that carry no branch. `head`/`cursor` are computed with the same
   filter, so a branch user's cursor converges on their own branch's newest row.
2. **Module permission** (`realtime.filter_topics => true`). A whole topic is dropped
   when the session lacks any of its permissions:

   | topic | permission accepted (any) |
   | --- | --- |
   | catalog | `products.view` |
   | sales | `sales.view`, `pos.use`, `customers.view` |
   | purchasing | `purchases.view`, `suppliers.view` |
   | inventory | `inventory.view`, `products.view` |
   | accounting | `accounting.view`, `money.view`, `reports.view`, `payments.manage` |
   | clinic | `patients.view`, `visits.view`, `appointments.view`, `prescriptions.view`, `laborders.view`, `pharmacy.view` |
   | admin | `users.manage`, `settings.manage`, `employees.view`, `audit.view` |
   | alerts | `notifications.view` |
   | other | `audit.view` |

   Admins hold `*` and are never filtered. Dropped rows are *consumed* (the cursor
   advances past them) so a filtered user never re-reads them and never learns what
   they contained.

| `user` | user | admin | user_id, employee_id | `user.created/updated/login/logout` |

## 5. Configuration

```php
'realtime' => [
    'enabled' => true,      // master switch: off → clients get an empty feed, no polling
    'sse' => true,          // false → clients poll /sync/changes instead of streaming
    'tick_ms' => 1500,      // how often an open stream re-checks for new rows
    'lifetime' => 25,       // seconds before a stream closes itself (Apache worker recycling)
    'heartbeat' => 10,      // seconds between keep-alive comments on an idle stream
    'poll_ms' => 4000,      // poll interval for the JSON fallback (and SSE retry hint)
    'batch' => 200,         // max rows per response/frame
    'enrich' => true,       // resolve parent foreign keys into `scope`
    'filter_topics' => true,// hide module families the user cannot view
],
```

Sizing notes: each open SSE stream holds one Apache worker, so plan
`MaxRequestWorkers > concurrent tabs`. With `lifetime = 25` and a 3 s reconnect a tab
occupies a worker ~90% of the time. `tick_ms` sets the worst-case latency (1.5 s
default) and costs two cheap queries per tick per stream (`MAX(id)`, plus a range scan
when rows exist). For a handful of clinic stations that is negligible; for hundreds of
tabs, raise `tick_ms`/`lifetime`, reduce `batch`, or set `sse => false` and let
everyone poll every few seconds.

## 6. Frontend API

```js
// Coarse (list pages): any change in a module family.
const off = Realtime.on('catalog inventory', (topics, meta) => dt.ajax.reload(null, false));

// Precise (detail pages): one record, one component.
Pages.live(
  { events: ['appointment.*', 'visit.*'], scope: { patient_id: 12 } },
  (events, meta) => {
    if (!events || meta.gap) return reloadEverything();   // null/gap → refresh all
    repaintAppointments();
  }
);

Realtime.status();        // { state, transport, cursor, lastId, subscribers, … }
Realtime.onStatus(fn);    // 'live' | 'polling' | 'connecting' | 'reconnecting' | 'offline'
Realtime.reconnect();     // force a new connection (the topbar pill calls this)
Realtime.quiet(3000);     // ignore changes for 3 s after this tab's own write
Realtime.configure(cfg);  // adopt { sse, poll_ms, … } from the server payload
```

* `subscribe({ topics, events, scope }, fn)` — `events` accepts exact names,
  `family.*` and `*`; `scope` matches every requested key against the event's scope
  (`{ patient_id: 12 }`, `{ doctor_id: [3, 4] }`, `null` = "any value"), and an event
  missing that key never matches.
* Topic-only subscribers receive `(topics, meta)`; event subscribers receive
  `(events, meta)` — or `(null, { gap: true })` when the tab fell too far behind.
* Bursts are coalesced (`coalesce` = 400 ms), events are deduped by id (`lastId`), and
  dispatch is deferred while a modal is open, then replayed once it closes.
* One connection per tab: SSE when available, automatic fallback to polling after two
  stream errors, with an SSE retry every 5 minutes. Hidden tabs hold no connection and
  resume from the cursor when they become visible again.
* `Pages.live()` registers page-scoped subscriptions that the router unsubscribes on
  navigation; `Pages.liveReload(loader)` re-renders a whole detail view safely
  (unsubscribe → debounce → render), which is what the appointment, visit and doctor
  pages use. The patient profile instead repaints individual blocks (see
  `PATIENT_SECTION_MAP` in `pages/clinic.js`).
* List pages need no code: `DT.server()` registers the table with the bus and reloads
  it (keeping page, order and filters) when its topics change.
* The topbar pill (`#rtStatus`) shows Live / Polling / Reconnecting / Offline plus the
  cursor, and clicking it forces a reconnect.


## 7. Testing

`tools/sync-probe.php` is the end-to-end harness (read-only for the schema; it only
creates/removes a throwaway `sync_probe` user and probe-tagged audit rows):

```bash
php tools/sync-probe.php map 8        # catalogue dry-run over the newest audit rows
php tools/sync-probe.php topics       # RBAC matrix per canned permission set
php tools/sync-probe.php setup        # create the probe user (password SyncProbe2026)
php tools/sync-probe.php poll         # HTTP: baseline, delta, topics allowlist, stale gap
php tools/sync-probe.php stream       # HTTP: SSE frames, mid-stream write, bye, Last-Event-ID resume
php tools/sync-probe.php touch appointment CREATE   # inject a simulated write
php tools/sync-probe.php cleanup      # remove probe user + injected/logged rows (idempotent)
php tools/sync-probe.php verify       # assert nothing was left behind (exit 1 while anything is)
```

`poll` and `stream` log in over real HTTP, so each run also writes `sync_probe` LOGIN
audit rows and login attempts. Finish a session with `cleanup` (safe to repeat — it
reports `probe_total: 0` and exits 0 when there is nothing to do), then `verify`:
it exits 0 only when every probe artifact is gone, and prints a `WARN` (without
failing) for orphan grant rows, which can predate the probe. Running the HTTP modes
against the live database is fine — they never touch business rows, only probe-owned
ones.

The browser-side bus has its own runnable test (stubbed DOM + EventSource, no server
needed) covering subscription/scope matching, id dedupe, the gap path, the quiet and
modal guards, `bye`/reconnect resume and the SSE→poll fallback:

```bash
node tools/realtime-bus-test.js
```

Manual two-browser check (the acceptance test for a new module):

1. Window A: open a patient profile. Window B (another user): book an appointment for
   that patient. A repaints the appointments table + stat cards only — the page does
   not reload and the scroll position survives.
2. B checks the patient in / starts the consultation → A's visit table (and the visit
   page, if open) update.
3. B records a payment on the patient's invoice → A's billing block updates.
4. Receive stock in window B → the inventory list and the product page in A update.
5. Take A's network down for a minute, make changes in B, bring it back: A resumes
   from its cursor (no gap) or, if it fell further than `MAX_REPLAY`, gets
   `gap: true` and refreshes.

## 8. Troubleshooting

| symptom | cause / fix |
| --- | --- |
| Pill stuck on "Polling" | SSE unavailable: check `realtime.sse`, a proxy/CDN buffering `text/event-stream`, or `mod_deflate`. Polling still keeps everything in sync. |
| Pill "Offline" | The poll/stream is erroring (401 → the app returns to login). Check the API base and the session. |
| Nothing updates in a second browser | The user under test lacks the module permission (`filter_topics`) or is branch-scoped to another branch. Compare with `php tools/sync-probe.php topics`. |
| One component stopped updating | Its scope key is missing from the event; run `php tools/sync-probe.php touch <entity> <ACTION> <id>` and inspect the `scope` it prints. |
| Updates arrive but a modal is open | By design: dispatch is deferred until the modal closes so a half-filled form is never reloaded underneath the user. |
| Feed feels laggy | Lower `tick_ms` (SSE) or `poll_ms` (poll). |

## 9. Adding a module to the feed

1. Make sure the mutation calls `AuditService::log('<ACTION>', '<entity_type>', $id, …)`.
   Nothing else is required — topic, event name and cursor handling are automatic.
2. If the new entity should be *richly* addressable (scoped to a patient/visit/order),
   add one line to `RealtimeService::FAMILIES`:
   `'my_entity' => ['my_table', 'my_entity_id', [['parent_id', 'parent_family']]],`
   and, if it introduces a new foreign key, add it to `SCOPE_KEYS`.
3. If it is a new module family, add a prefix rule to `TOPIC_PREFIXES` and a
   permission entry to `TOPIC_PERMISSIONS` (otherwise it lands in `other`, visible only
   to `audit.view` holders).
4. Frontend: list pages need nothing; for a detail page subscribe with `Pages.live()`
   (scoped) or `Pages.liveReload()` (whole page), and for a single panel use
   `Pages.live({ events: 'my_family.*', scope: { my_entity_id: id } }, …)`.
5. Re-run `php tools/sync-probe.php map` to see the new entity in the catalogue, then
   do the two-browser check.


