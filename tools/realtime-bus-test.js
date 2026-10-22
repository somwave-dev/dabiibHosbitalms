/**
 * Unit test for the Realtime bus (frontend/assets/js/core/realtime.js).
 *
 *   node tools/realtime-bus-test.js
 *
 * The bus is the one piece of the sync stack that cannot be exercised from PHP:
 * subscription matching, scope filtering, cursor dedupe, the gap/pending paths and
 * the SSE→poll fallback. It runs here against stubbed DOM + EventSource, so a
 * regression is caught without two browsers and a live server.
 */

const fs = require('fs');
const path = require('path');

/* ------------------------------------------------------------------ *
 * Stubs
 * ------------------------------------------------------------------ */

const docListeners = {};
let modalOpen = false;

global.window = {};
global.document = {
  hidden: false,
  addEventListener: (type, fn) => {
    (docListeners[type] = docListeners[type] || []).push(fn);
  },
  querySelectorAll: () => (modalOpen ? [{}] : []),
  getElementById: () => null,
  contains: () => true,
};

/** Poll responses the stubbed AppAPI hands out, in order. */
let pollQueue = [];
global.AppAPI = {
  base: 'http://localhost:8080/seven12/api/v1',
  get: async () => ({ data: pollQueue.length ? pollQueue.shift() : { cursor: 0, head: 0, events: [] } }),
};

class FakeEventSource {
  constructor(url) {
    this.url = url;
    this.events = {};
    this.closed = false;
    FakeEventSource.last = this;
    FakeEventSource.all.push(this);
  }

  addEventListener(type, fn) {
    (this.events[type] = this.events[type] || []).push(fn);
  }

  emit(type, payload) {
    (this.events[type] || []).forEach((fn) => fn(payload));
  }

  close() {
    this.closed = true;
  }
}
FakeEventSource.all = [];
global.EventSource = FakeEventSource;
global.window.EventSource = FakeEventSource;

// Load the bus exactly as the browser does (its last line assigns window.Realtime).
eval(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'assets', 'js', 'core', 'realtime.js'), 'utf8'));
const Realtime = global.window.Realtime;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(label, ok, detail) {
  console.log((ok ? '  PASS ' : '  FAIL ') + label + (detail !== undefined ? ' — ' + detail : ''));
  if (!ok) failures += 1;
}

const evt = (id, event, topic, scope) => ({
  id,
  event,
  topic,
  family: event.split('.')[0],
  entity: event.split('.')[0],
  entity_type: event.split('.')[0],
  entity_id: (scope && (scope.patient_id || scope.product_id)) || null,
  action: 'CREATE',
  scope: scope || {},
  user_id: 1,
  at: '2026-09-27 01:00:00',
});

const frame = (payload) => ({ data: JSON.stringify(payload) });

/* ------------------------------------------------------------------ *
 * Checks
 * ------------------------------------------------------------------ */

(async () => {
  console.log('== subscription matching ==');
  const seenTopics = [];
  const seenPatient = [];
  const seenProduct = [];
  const offTopics = Realtime.subscribe('clinic catalog', (t) => {
    // `fn(topics, meta)` — flatten so the assertions can use includes().
    seenTopics.push(...(Array.isArray(t) ? t : [t]));
  });
  const offPatient = Realtime.subscribe(
    { events: ['appointment.*', 'visit.*'], scope: { patient_id: 12 } },
    (events, meta) => seenPatient.push([events, meta])
  );
  const offProduct = Realtime.subscribe({ events: ['product.*'], scope: { product_id: [5, 6] } }, (events) => seenProduct.push(events));

  check('exact event matches', Realtime.matches({ events: ['appointment.created'], topics: new Set(['*']), scope: null }, evt(1, 'appointment.created', 'clinic', { patient_id: 12 })));
  check('wildcard event matches', Realtime.matches({ events: ['appointment.*'], topics: new Set(['*']), scope: null }, evt(1, 'appointment.updated', 'clinic', {})));
  check('scope mismatch rejected', !Realtime.matches({ events: ['appointment.*'], topics: new Set(['*']), scope: { patient_id: 99 } }, evt(1, 'appointment.created', 'clinic', { patient_id: 12 })));
  check('missing scope key rejected', !Realtime.matches({ events: ['appointment.*'], topics: new Set(['*']), scope: { patient_id: 12 } }, evt(1, 'appointment.created', 'clinic', {})));
  check('scope array accepted', Realtime.matches({ events: ['product.*'], topics: new Set(['*']), scope: { product_id: [5, 6] } }, evt(2, 'product.updated', 'catalog', { product_id: 6 })));
  check('topic subscriber shape', Realtime.matches({ events: [], topics: new Set(['clinic']) }, evt(1, 'appointment.created', 'clinic', {})));

  console.log('\n== SSE transport, dispatch, dedupe ==');
  Realtime.start();
  const es = FakeEventSource.last;
  check('stream URL targets the SSE endpoint', es.url.includes('/realtime/stream?'), es.url);
  check('baseline connect carries no since', !es.url.includes('since='), es.url);
  es.emit('open');
  es.emit('changes', frame({ cursor: 100, head: 100, pending: false, gap: false, topics: [], events: [], unread: 0, realtime: { sse: true, poll_ms: 4000 } }));
  await sleep(700);
  check('state is live after open', Realtime.state === 'live', Realtime.state);
  check('nothing dispatched for an empty baseline', seenTopics.length === 0 && seenPatient.length === 0);

  es.emit('changes', frame({
    cursor: 102,
    head: 102,
    pending: false,
    gap: false,
    unread: 2,
    topics: ['clinic', 'catalog'],
    events: [
      evt(101, 'appointment.created', 'clinic', { patient_id: 12, appointment_id: 7 }),
      evt(102, 'product.updated', 'catalog', { product_id: 6 }),
    ],
  }));
  await sleep(700);
  check('topic subscriber got both families', seenTopics.join(',') === 'clinic,catalog', seenTopics.join(','));
  check('scoped subscriber got its own event only', seenPatient.length === 1 && seenPatient[0][0].length === 1, JSON.stringify(seenPatient));
  check('resource subscriber matched its id', seenProduct.length === 1 && (seenProduct[0][0] || {}).id === 102, JSON.stringify(seenProduct));
  check('cursor advanced to the frame cursor', Realtime.cursor === 102 && Realtime.lastId === 102, `cursor=${Realtime.cursor} lastId=${Realtime.lastId}`);

  es.emit('changes', frame({ cursor: 102, head: 102, pending: false, gap: false, topics: ['clinic'], events: [evt(102, 'product.updated', 'catalog', { product_id: 6 })] }));
  await sleep(700);
  check('replayed frame is deduped by id', seenTopics.join(',') === 'clinic,catalog' && seenProduct.length === 1, seenTopics.join(','));

  console.log('\n== gap ==');
  es.emit('changes', frame({ cursor: 500, head: 500, pending: false, gap: true, topics: [], events: [] }));
  await sleep(700);
  const gapCall = seenPatient[seenPatient.length - 1];
  check('gap hands event subscribers null', gapCall[0] === null && gapCall[1].gap === true, JSON.stringify(gapCall));
  check('gap refreshes topic subscribers broadly', seenTopics.includes('*'));
  check('gap counter recorded', Realtime.gaps === 1, String(Realtime.gaps));

  console.log('\n== quiet window ==');
  seenTopics.length = 0;
  Realtime.quiet(600);
  es.emit('changes', frame({ cursor: 501, head: 501, pending: false, gap: false, topics: ['clinic'], events: [evt(501, 'visit.created', 'clinic', { patient_id: 12, visit_id: 9 })] }));
  await sleep(300);
  check('nothing dispatched inside the quiet window', seenTopics.length === 0, seenTopics.join(','));
  await sleep(800);
  check('queued change replayed after the window', seenTopics.includes('clinic'), seenTopics.join(','));

  console.log('\n== modal guard ==');
  seenTopics.length = 0;
  modalOpen = true;
  (docListeners['show.bs.modal'] || []).forEach((fn) => fn());
  es.emit('changes', frame({ cursor: 502, head: 502, pending: false, gap: false, topics: ['clinic'], events: [evt(502, 'visit.updated', 'clinic', { patient_id: 12 })] }));
  await sleep(600);
  check('dispatch deferred while a modal is open', seenTopics.length === 0, seenTopics.join(','));
  modalOpen = false;
  (docListeners['hidden.bs.modal'] || []).forEach((fn) => fn());
  await sleep(1600);
  check('deferred change flushed after the modal closed', seenTopics.includes('clinic'), seenTopics.join(','));

  console.log('\n== bye / reconnect ==');
  const before = FakeEventSource.all.length;
  es.emit('bye');
  await sleep(500);
  const next = FakeEventSource.last;
  check('a new stream was opened after bye', FakeEventSource.all.length === before + 1);
  check('reconnect resumes from the cursor', next.url.includes('since=502'), next.url);

  console.log('\n== poll fallback ==');
  Realtime.setTransport('poll');
  check('transport switched to poll', Realtime.transport === 'poll' && Realtime.state === 'polling', `${Realtime.transport}/${Realtime.state}`);
  check('the stream was closed', FakeEventSource.last.closed === true);
  pollQueue = [{
    cursor: 503, head: 503, pending: false, gap: false, unread: 1, topics: ['clinic'],
    events: [evt(503, 'prescription.created', 'clinic', { patient_id: 12, visit_id: 9 })],
    realtime: { sse: true, poll_ms: 1000 },
  }];
  seenTopics.length = 0;
  await sleep(1500);
  check('poll response was ingested and dispatched', seenTopics.includes('clinic'), seenTopics.join(','));
  check('poll interval adopted from the server payload', Realtime.base === 1000, String(Realtime.base));
  check('cursor advanced by the poll', Realtime.cursor === 503, String(Realtime.cursor));

  console.log('\n== status snapshot ==');
  const status = Realtime.status();
  check('status exposes transport/state/cursor', status.transport === 'poll' && status.state === 'polling' && status.cursor === 503, JSON.stringify({ t: status.transport, s: status.state, c: status.cursor }));
  check('status counts subscribers', status.subscribers.total === 3 && status.subscribers.events === 2, JSON.stringify(status.subscribers));
  check('events plus polls were counted', status.eventsSeen >= 3 && status.polls >= 2, JSON.stringify({ events: status.eventsSeen, polls: status.polls }));

  console.log('\n== teardown ==');
  offTopics();
  offPatient();
  offProduct();
  check('unsubscribe empties the registry', Realtime.status().subscribers.total === 0);
  Realtime.stop();
  check('stop resets cursor + state', Realtime.cursor === null && Realtime.state === 'stopped');

  console.log('\n' + (failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'));
  process.exit(failures === 0 ? 0 : 1);
})();
