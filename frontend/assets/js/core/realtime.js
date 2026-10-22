/**
 * Realtime — one shared, visibility-aware sync bus per browser tab.
 *
 * The backend has no long-lived process (classic Apache + mod_php), so liveness
 * comes from a cursor read of `audit_logs.id`. This object owns that cursor and
 * turns it into UI events. Exactly one connection exists per tab, no matter how
 * many widgets are watching, and it stops entirely while the tab is hidden.
 *
 * Transports (chosen automatically from what the server advertises):
 *   • SSE   GET /api/v1/realtime/stream   pushed frames, `Last-Event-ID` resume
 *   • poll  GET /api/v1/sync/changes      JSON cursor poll (SSE unavailable)
 * Both deliver the same payload, so consumers never care which one is live.
 *
 * Two ways to subscribe:
 *
 *   // coarse: any change in a module family (what list pages use)
 *   const off = Realtime.on('catalog inventory', () => dt.ajax.reload(null, false));
 *
 *   // precise: one event, scoped to one record (what detail pages use)
 *   const off = Realtime.subscribe(
 *     { events: ['appointment.created', 'appointment.updated', 'appointment.deleted'],
 *       scope: { patient_id: 12 } },
 *     (events, meta) => { if (!events) return loadAppointments(); loadAppointments(); }
 *   );
 *
 * Events look like `{ id, event, topic, family, entity, entity_id, action, scope,
 * user_id, at }`. `events === null` with `meta.gap === true` means the tab fell
 * too far behind to replay — refresh everything.
 *
 * Topics: catalog · sales · purchasing · inventory · accounting · clinic · admin ·
 * alerts · other, plus the synthetic `heartbeat` (about once a minute) and `*`.
 *
 *   off();                          // unsubscribe (the returned function)
 *   Realtime.quiet(3000);           // ignore changes for 3s after our own write
 *   Realtime.trigger(['sales']);    // dispatch manually (dev / tests)
 *   Realtime.status();              // diagnostics snapshot
 *   Realtime.onStatus(fn);          // 'live' | 'polling' | 'connecting' | …
 */
const Realtime = {
  version: 2,
  started: false,

  /** Cursor over audit_logs.id. null until the first frame establishes it. */
  cursor: null,
  /** Highest event id dispatched — dedupes replays after a reconnect. */
  lastId: 0,

  // Transport
  transport: 'poll',        // 'sse' | 'poll'
  sseAllowed: true,
  es: null,
  sseFailures: 0,
  sseRetryTimer: null,
  sseRetryMs: 300000,       // when SSE keeps failing, retry it every 5 min
  state: 'stopped',

  /** Server-advertised configuration, refreshed with every payload. */
  config: { enabled: true, sse: true, poll_ms: 4000, tick_ms: 1500, lifetime: 25, heartbeat: 10, batch: 200 },

  // Schedule
  base: 12000,              // steady-state poll interval (ms) — overridden by server poll_ms
  max: 60000,               // backoff ceiling (ms)
  interval: 12000,
  coalesce: 750,            // debounce window before fanning out (ms)
  heartbeatMs: 60000,
  minPoll: 1000,            // floor when the server asks for a faster poll

  failures: 0,
  busy: false,
  timer: null,
  flushTimer: null,
  moreTimer: null,
  _pauseTimer: null,
  _bound: false,
  _statusSubs: [],

  subs: [],
  pending: new Set(),       // topics queued for the next flush
  pendingEvents: [],        // events queued for the next flush
  pendingGap: false,
  pendingTableRefresh: false,
  pendingMore: false,       // server says "rows are waiting, ask again now"

  paused: false,
  quietUntil: 0,
  unread: null,
  polls: 0,
  changes: 0,
  eventsSeen: 0,
  gaps: 0,
  errors: 0,
  lastPollAt: 0,
  lastFrameAt: 0,
  _hbAt: 0,

  /* ------------------------------------------------------------------ *
   * Lifecycle
   * ------------------------------------------------------------------ */

  /** Begin syncing; safe to call repeatedly (idempotent). */
  start(opts = {}) {
    if (opts.base) this.base = opts.base;
    if (opts.max) this.max = opts.max;
    if (opts.sse === false) this.sseAllowed = false;
    if (opts.poll_ms) this.base = Math.max(this.minPoll, Number(opts.poll_ms));
    if (this.started) {
      this._wake(0);
      return this;
    }
    this.started = true;
    this.interval = this.base;
    this._hbAt = Date.now();
    if (!this._bound) {
      this._bound = true;
      document.addEventListener('visibilitychange', () => this._onVisibility());
      // Defer auto-refresh while any modal/dialog is open so a background reload
      // can never clobber a half-filled form; flush once it closes.
      document.addEventListener('show.bs.modal', () => this._syncModal());
      document.addEventListener('hidden.bs.modal', () => {
        this._syncModal();
        setTimeout(() => this._syncModal(), 60);
      });
    }
    this._open();
    return this;
  },

  /** Stop syncing and drop the cursor (used on logout). */
  stop() {
    this.started = false;
    this._closeStream();
    clearTimeout(this.timer);
    clearTimeout(this.flushTimer);
    clearTimeout(this.moreTimer);
    clearTimeout(this._pauseTimer);
    clearTimeout(this.sseRetryTimer);
    this.timer = null;
    this.flushTimer = null;
    this.moreTimer = null;
    this.cursor = null;
    this.lastId = 0;
    this.unread = null;
    this.pending.clear();
    this.pendingEvents = [];
    this.pendingGap = false;
    this.pendingMore = false;
    this.failures = 0;
    this.sseFailures = 0;
    this.paused = false;
    this.interval = this.base;
    this._setState('stopped');
  },

  /** Adopt the server's realtime settings (called with every payload). */
  configure(cfg) {
    if (!cfg || typeof cfg !== 'object') return this.config;
    this.config = { ...this.config, ...cfg };
    if (this.config.enabled === false) {
      this.stop();
      return this.config;
    }
    if (this.config.poll_ms) {
      this.base = Math.max(this.minPoll, Number(this.config.poll_ms));
      if (this.failures === 0) this.interval = this.base;
    }
    return this.config;
  },

  /** Force a transport ('sse' | 'poll') — the status pill uses this. */
  setTransport(kind) {
    if (kind === 'poll') {
      this._closeStream();
      this.transport = 'poll';
      this.sseAllowed = false;
      clearTimeout(this.timer);
      this.timer = null;
      this._setState('polling');
      this._wake(0);
      return this;
    }
    this.sseAllowed = true;
    this.sseFailures = 0;
    this.transport = 'sse';
    this._closeStream();
    clearTimeout(this.timer);
    this.timer = null;
    this._open();
    return this;
  },

  /** Tear down and re-establish the connection right now. */
  reconnect() {
    if (!this.started) {
      this.start();
      return this;
    }
    clearTimeout(this.timer);
    clearTimeout(this.sseRetryTimer);
    this.timer = null;
    this.failures = 0;
    this.sseFailures = 0;
    this.sseAllowed = true;
    this._closeStream();
    this._open();
    return this;
  },

  /* ------------------------------------------------------------------ *
   * Connection
   * ------------------------------------------------------------------ */

  _open() {
    if (!this.started || document.hidden || this.config.enabled === false) return;
    if (this.sseAllowed && this.config.sse !== false) {
      this.transport = 'sse';
      this._openStream();
      return;
    }
    this.transport = 'poll';
    this._wake(0);
  },

  _streamUrl() {
    const q = [];
    if (this.cursor !== null) q.push('since=' + encodeURIComponent(this.cursor));
    q.push('lifetime=' + encodeURIComponent(this.config.lifetime));
    if (this.topics) q.push('topics=' + encodeURIComponent(this.topics));
    return AppAPI.base + '/realtime/stream?' + q.join('&');
  },

  _openStream() {
    if (this.es || !window.EventSource || document.hidden) return;
    this._setState('connecting');
    let es;
    try {
      es = new EventSource(this._streamUrl(), { withCredentials: true });
    } catch (err) {
      this._onStreamError(err);
      return;
    }
    this.es = es;
    es.addEventListener('open', () => {
      this.sseFailures = 0;
      this.failures = 0;
      this.interval = this.base;
      this.lastFrameAt = Date.now();
      this._setState('live');
    });
    es.addEventListener('changes', (ev) => {
      this.lastFrameAt = Date.now();
      let data = null;
      try {
        data = JSON.parse(ev.data);
      } catch (err) {
        return;
      }
      this._ingest(data);
    });
    es.addEventListener('bye', () => {
      // The server closes at `lifetime` to recycle its Apache worker; reconnect
      // at once instead of waiting for a read timeout.
      this._closeStream();
      this._wake(150);
    });
    es.addEventListener('error', () => this._onStreamError());
  },

  _onStreamError(err) {
    this._closeStream();
    this.sseFailures += 1;
    this.errors += 1;
    this.failures += 1;
    if (this.sseFailures >= 2) {
      // Buffering proxy, blocked EventSource or a broken stream: fall back to the
      // JSON poll (which is what /sync/changes exists for) and retry SSE later.
      this.transport = 'poll';
      this.interval = this.base;
      this._setState('polling');
      console.warn('[realtime] SSE unavailable, polling instead', err || '');
      this._wake(0);
      clearTimeout(this.sseRetryTimer);
      this.sseRetryTimer = setTimeout(() => {
        if (!this.started || document.hidden) return;
        this.sseFailures = 0;
        this.transport = 'sse';
        this._open();
      }, this.sseRetryMs);
      return;
    }
    this._setState('reconnecting');
    this._wake(Math.min(8000, 1000 * this.sseFailures));
  },

  _closeStream() {
    if (!this.es) return;
    try {
      this.es.close();
    } catch (err) {
      /* already closed */
    }
    this.es = null;
  },

  /* ------------------------------------------------------------------ *
   * Payloads
   * ------------------------------------------------------------------ */

  /**
   * Fold one payload (SSE frame or poll response) into the cursor + queue.
   * `cursor` is monotonic, events are deduped by id, and nothing is dispatched
   * here — the flush below coalesces bursts into a single fan-out.
   */
  _ingest(data) {
    if (data.realtime) this.configure(data.realtime);
    this.polls += 1;
    this.lastPollAt = Date.now();
    this.failures = 0;

    const cursor = Number(data.cursor);
    if (Number.isFinite(cursor) && (this.cursor === null || cursor > this.cursor)) {
      this.cursor = cursor;
    }
    this._paintUnread(data.unread);

    if (data.gap) {
      // Too far behind to replay: ask every subscriber for a full refresh.
      this.gaps += 1;
      this.pendingGap = true;
      this.pending.add('*');
    }
    if (data.pending) this.pendingMore = true;

    const incoming = Array.isArray(data.events) ? data.events : [];
    incoming.forEach((evt) => {
      const id = Number(evt.id);
      if (!Number.isFinite(id) || id <= this.lastId) return;   // replay guard
      this.lastId = id;
      this.pendingEvents.push(evt);
      if (evt.topic) this.pending.add(evt.topic);
    });

    if (this.pendingMore) {
      this.pendingMore = false;
      this._askAgain();
    }
    if (Date.now() - this._hbAt >= this.heartbeatMs) {
      this._hbAt = Date.now();
      this._fanout(['heartbeat'], { heartbeat: true });
    }
    this._flush();
  },

  /** The server clipped its batch: follow up quickly, but never in a hot loop. */
  _askAgain() {
    if (!this.started || document.hidden) return;
    clearTimeout(this.moreTimer);
    this.moreTimer = setTimeout(() => this.touch(0), 250);
  },

  /** Current poll URL; `since` is omitted until the first frame sets a baseline. */
  _pollUrl() {
    const q = [];
    if (this.cursor !== null) q.push('since=' + encodeURIComponent(this.cursor));
    if (this.topics) q.push('topics=' + encodeURIComponent(this.topics));
    return '/sync/changes' + (q.length ? '?' + q.join('&') : '');
  },

  async _poll() {
    if (!this.started || this.transport !== 'poll') return;
    if (document.hidden) {
      this.timer = null;
      return;
    }
    if (this.busy) return;
    this.busy = true;
    try {
      const res = await AppAPI.get(this._pollUrl());
      this.interval = this.base;
      this._ingest(res.data || {});
    } catch (err) {
      this.errors += 1;
      if (err && err.status === 401) {
        // AppAPI already bounced to the login screen; stop piling on requests.
        this.stop();
        return;
      }
      this.failures += 1;
      this._setState('offline');
      this.interval = Math.min(this.max, this.base * Math.pow(2, Math.min(this.failures, 4)));
    } finally {
      this.busy = false;
      if (this.started && this.transport === 'poll') this._wake(this.interval);
    }
  },

  /* ------------------------------------------------------------------ *
   * Scheduling
   * ------------------------------------------------------------------ */

  /** Schedule the next poll (immediate when delay is 0). SSE needs no timer. */
  _wake(delay = 0) {
    if (!this.started) return;
    if (this.transport === 'sse') {
      if (!this.es) this._openStream();
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this._poll(), Math.max(0, delay));
  },

  /** Kept for API compatibility: "check right now / soon". */
  touch(delay = 0) {
    if (!this.started) return;
    if (this.transport === 'sse') {
      // Nothing to poll, but a hidden-then-visible tab may still owe a refresh.
      this._flush();
      return;
    }
    this._wake(delay);
  },

  _onVisibility() {
    if (document.hidden) {
      // No background traffic: drop the stream and the pending poll.
      this._closeStream();
      clearTimeout(this.timer);
      this.timer = null;
      return;
    }
    this.interval = this.base;
    this.failures = 0;
    this.sseFailures = 0;
    this._open();
  },

  /** Modal guard: recomputed from the DOM so stacked modals cannot unbalance it. */
  _syncModal() {
    const open = document.querySelectorAll('.modal.show, .swal2-container').length > 0;
    this.paused = open;
    if (!open) {
      this._flush();
      if (this.pendingTableRefresh) this.refreshTables();
    }
  },

  /**
   * Reload server-side DataTables on the current page (search, sort, page kept).
   * Client-side tables use RealtimeSync.registerClientTable instead.
   */
  refreshTables() {
    if (!window.jQuery || !$.fn.DataTable) return 0;
    const blocked = document.querySelector('.swal2-container, .modal.show, .erp-stack-overlay, .offcanvas.show');
    if (blocked) {
      this.pendingTableRefresh = true;
      return 0;
    }
    let reloaded = 0;
    document.querySelectorAll('#page table.dataTable').forEach((el) => {
      try {
        if (!$.fn.DataTable.isDataTable(el)) return;
        const dt = $(el).DataTable();
        const settings = dt.settings()[0];
        if (!settings?.ajax) return;
        dt.ajax.reload(null, false);
        reloaded += 1;
      } catch (err) {
        console.warn('[realtime] table refresh skipped', err);
      }
    });
    if (reloaded) this.pendingTableRefresh = false;
    if (reloaded) console.debug('[realtime] refreshed tables', reloaded);
    return reloaded;
  },

  /* ------------------------------------------------------------------ *
   * Subscriptions
   * ------------------------------------------------------------------ */

  /**
   * Coarse subscribe (back-compatible): `Realtime.on('sales inventory', fn)`.
   * `fn(topics, meta)` receives the topics that changed. Returns an unsubscribe.
   */
  on(spec, fn) {
    return this.subscribe(spec, fn);
  },

  /**
   * Subscribe with full control:
   *   Realtime.subscribe({ topics, events, scope }, fn)
   *
   *   topics  'clinic sales' | ['clinic']      module families (fn gets topics)
   *   events  'appointment.*' | ['x.created']  event names, `*` wildcards allowed
   *   scope   { patient_id: 12, doctor_id: [3, 4] }   narrow to those records
   *
   * Topic-only subscriptions call `fn(topics, meta)`; anything with `events`
   * calls `fn(events, meta)` where `events` is the matched event list — or `null`
   * when the tab fell behind (`meta.gap === true`) and everything must reload.
   */
  subscribe(spec, fn) {
    if (typeof spec === 'function') {
      fn = spec;
      spec = '*';
    }
    if (typeof fn !== 'function') return () => {};
    const sub = { topics: new Set(), events: [], scope: null, fn };

    if (typeof spec === 'string' || Array.isArray(spec)) {
      this._split(spec).forEach((t) => sub.topics.add(t));
    } else if (spec && typeof spec === 'object') {
      this._split(spec.topics).forEach((t) => sub.topics.add(t));
      sub.events = this._split(spec.events);
      if (spec.scope && typeof spec.scope === 'object') sub.scope = spec.scope;
    }
    if (!sub.topics.size) sub.topics.add('*');
    this.subs.push(sub);
    if (this.started) this._wake(0);
    return () => this._remove(sub);
  },

  /** Remove a subscription by handler (`sub.fn`) — legacy `off` signature. */
  off(fn) {
    this.subs = this.subs.filter((s) => s.fn !== fn);
  },

  _remove(sub) {
    this.subs = this.subs.filter((s) => s !== sub);
  },

  _split(spec) {
    if (spec === undefined || spec === null || spec === '') return [];
    const list = Array.isArray(spec) ? spec : String(spec).split(/[\s,]+/);
    return list.map((t) => String(t).trim()).filter(Boolean);
  },

  /** Does one event satisfy a subscription? Also exported for tests. */
  matches(sub, evt) {
    if (!sub || !evt) return false;
    if (sub.events.length) {
      const name = String(evt.event || '');
      const hit = sub.events.some((p) => this._eventPattern(p, name));
      if (!hit) return false;
      if (sub.scope && !this._scopeMatch(sub.scope, evt.scope || {})) return false;
      if (sub.topics.size && !sub.topics.has('*') && !sub.topics.has(evt.topic)) return false;
      return true;
    }
    return sub.topics.has('*') || sub.topics.has(evt.topic);
  },

  /** `appointment.created`, `appointment.*` and `*` all work. */
  _eventPattern(pattern, name) {
    const p = String(pattern || '');
    if (p === '*' || p === name) return true;
    if (p.endsWith('*')) return name.startsWith(p.slice(0, -1));
    return false;
  },

  /**
   * Scope match: every requested key must be present on the event and equal (or
   * be one of) the requested value. `null` means "any value is fine", and a
   * missing event key never matches — a filtered-out component stays untouched.
   */
  _scopeMatch(want, have) {
    return Object.keys(want).every((key) => {
      const expected = want[key];
      if (expected === null || expected === undefined) return true;
      const actual = have[key];
      if (actual === null || actual === undefined) return false;
      const list = Array.isArray(expected) ? expected : [expected];
      return list.some((v) => String(v) === String(actual));
    });
  },

  /* ------------------------------------------------------------------ *
   * Dispatch
   * ------------------------------------------------------------------ */

  /**
   * Collapse the queued topics/events into a single fan-out. While a modal is
   * open (or a `quiet()` window is active) they stay queued and are replayed
   * afterwards, so the UI catches up without ever reloading under the user.
   */
  _flush() {
    if (!this.started || this.flushTimer) return;
    if (!this.pending.size && !this.pendingEvents.length && !this.pendingGap) return;
    const delay = this.paused
      ? 1000
      : Math.max(this.coalesce, this.quietUntil - Date.now());
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      if (this.paused || Date.now() < this.quietUntil) {
        this._flush();
        return;
      }
      const topics = Array.from(this.pending);
      const events = this.pendingEvents;
      const gap = this.pendingGap;
      this.pending.clear();
      this.pendingEvents = [];
      this.pendingGap = false;
      this.changes += topics.length;
      this.eventsSeen += events.length;
      this._dispatch(topics, events, { gap, transport: this.transport });
    }, delay);
  },

  /** Fan out one batch to topics-only subscribers and to event subscribers. */
  _dispatch(topics, events, meta) {
    if (meta.gap) {
      if (window.RealtimeSync?.handleBatch) {
        try { RealtimeSync.handleBatch([], { ...meta, gap: true }); } catch (e) { console.warn('[realtime] sync gap', e); }
      }
      this._fanout(['*'], { ...meta, reason: 'gap' });
      this._fanoutEvents([], { ...meta, gap: true });     // null events → refresh all
      return;
    }
    if (events.length && window.RealtimeSync?.handleBatch) {
      try { RealtimeSync.handleBatch(events, meta); } catch (e) { console.warn('[realtime] sync batch', e); }
    }
    if (topics.length) this._fanout(topics, meta);
    if (events.length) this._fanoutEvents(events, meta);
  },

  /** Topics-only subscribers (DataTables, page-level reloaders). */
  _fanout(topics, meta) {
    if (!topics || !topics.length) return;
    const all = topics.includes('*');
    this.subs.slice().forEach((sub) => {
      if (sub.events.length) return;                      // event subscribers get events
      const hit = all || sub.topics.has('*') || topics.some((t) => sub.topics.has(t));
      if (!hit) return;
      this._call(sub, topics, meta);
    });
  },

  /** Event subscribers get only the events they asked (and scoped) for. */
  _fanoutEvents(events, meta) {
    this.subs.slice().forEach((sub) => {
      if (!sub.events.length) return;
      const matched = meta.gap ? null : events.filter((evt) => this.matches(sub, evt));
      if (!meta.gap && !matched.length) return;
      this._call(sub, matched, meta);
    });
  },

  _call(sub, payload, meta) {
    try {
      sub.fn(payload, meta);
    } catch (err) {
      console.warn('[realtime] subscriber failed', err);
    }
  },

  /** Dispatch manually, bypassing the network (dev console / tests). */
  trigger(topics, meta = {}) {
    const list = Array.isArray(topics) ? topics : [topics];
    this._fanout(list.filter(Boolean), meta);
  },

  /** The badge is cheap to keep in sync, so the payload carries the unread count. */
  _paintUnread(unread) {
    if (unread === null || unread === undefined) return;
    const n = Number(unread);
    if (!Number.isFinite(n)) return;
    const changed = this.unread !== null && this.unread !== n;
    this.unread = n;
    if (window.ERP?.paintNotifBadge) {
      try { ERP.paintNotifBadge(n); } catch { /* ignore */ }
    }
    if (changed) this._fanout(['alerts'], { unread: n, reason: 'unread' });
  },

  /* ------------------------------------------------------------------ *
   * Guards + diagnostics
   * ------------------------------------------------------------------ */

  /** Suppress fan-out for `ms` — call right after a write this tab already drew. */
  quiet(ms = 2500) {
    this.quietUntil = Math.max(this.quietUntil, Date.now() + ms);
  },

  /** Hold fan-out until `resume()` (or `ms` elapses). */
  pause(ms = 0) {
    this.paused = true;
    clearTimeout(this._pauseTimer);
    if (ms > 0) this._pauseTimer = setTimeout(() => this.resume(), ms);
  },

  resume() {
    this.paused = false;
    clearTimeout(this._pauseTimer);
    this._syncModal();
  },

  /** Observe connection state for a Live/Reconnecting/Offline indicator. */
  onStatus(fn) {
    if (typeof fn !== 'function') return () => {};
    this._statusSubs.push(fn);
    fn(this.state, this.status());
    return () => {
      this._statusSubs = this._statusSubs.filter((s) => s !== fn);
    };
  },

  _setState(state) {
    if (this.state === state) return;
    this.state = state;
    const snapshot = this.status();
    this._statusSubs.slice().forEach((fn) => {
      try {
        fn(state, snapshot);
      } catch (err) {
        console.warn('[realtime] status subscriber failed', err);
      }
    });
  },

  /** Current state snapshot — handy in the console or from tests. */
  status() {
    return {
      version: this.version,
      started: this.started,
      state: this.state,
      transport: this.transport,
      hidden: typeof document !== 'undefined' ? document.hidden : null,
      cursor: this.cursor,
      lastId: this.lastId,
      interval: this.interval,
      failures: this.failures,
      sseFailures: this.sseFailures,
      streamOpen: !!this.es,
      paused: this.paused,
      quietMs: Math.max(0, this.quietUntil - Date.now()),
      pending: Array.from(this.pending),
      pendingEvents: this.pendingEvents.length,
      subscribers: {
        total: this.subs.length,
        topics: this.subs.filter((s) => !s.events.length).length,
        events: this.subs.filter((s) => s.events.length).length,
        status: this._statusSubs.length,
      },
      polls: this.polls,
      changes: this.changes,
      eventsSeen: this.eventsSeen,
      gaps: this.gaps,
      errors: this.errors,
      unread: this.unread,
      lastPollAt: this.lastPollAt,
      lastFrameAt: this.lastFrameAt,
      config: this.config,
      timer: this.timer !== null,
    };
  },
};

window.Realtime = Realtime;
