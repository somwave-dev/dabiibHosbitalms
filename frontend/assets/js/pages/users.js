Pages.users = async function (parts) {
  // Token of this mount: async work below must not paint into a later page.
  const routeToken = ERP.pageToken();
  const allTabs = [['users', 'Users'], ['privileges', 'User privileges']];
  const requested = parts[0] === 'privileges' ? 'privileges' : 'users';
  const resolved = ERP.resolveTab('users', allTabs, requested, '#/users/');
  if (resolved.redirected) return;
  const tabs = resolved.tabs;
  const tab = resolved.tab;
  if (!tab) {
    ERP.setPageHtml(UI.empty('No access', 'No Users tabs assigned to this account.'), 'users', routeToken);
    return;
  }
  const page = document.getElementById('page');
  if (!page) return;
  const titles = {
    users: 'Login accounts',
    privileges: 'Pages, actions and dashboard cards for each active user',
  };

  page.innerHTML = `
    ${UI.pageHead({
      title: 'Users',
      subtitle: titles[tab],
      actions: tab === 'users' && ERP.canTabAction('users', 'users', 'insert')
        ? '<button class="btn btn-primary btn-sm" id="nu"><i class="bi bi-plus-lg"></i> New user</button>'
        : '',
    })}
    ${UI.pills(tabs, tab, '#/users/')}
    ${tab === 'users' ? '<div class="table-shell"><table id="userTable" class="table table-hover w-100"></table></div>' : '<div id="privList"></div>'}`;

  if (tab === 'users') {
    await renderUsers(routeToken);
    return;
  }
  await renderPrivileges(routeToken);
  if (ERP.isActiveRoute('users', routeToken)) UI.bindPage();
};

async function renderUsers(routeToken) {
  if (!ERP.isActiveRoute('users', routeToken) || !document.getElementById('userTable')) return;
  // Presence is fetched alongside the table request so the first draw already has
  // real dots, and it keeps ticking on its own timer from here on.
  startPresence();
  DT.server('#userTable', {
    url: '/users',
    buttons: true,
    columns: [
      { title: 'Employee', data: 'full_name', render: (v, type, r) => presenceColumn(v, type, r) },
      { title: 'Username', data: 'username', render: (v) => UI.esc(v) },
      { title: 'Role', data: 'roles', render: (v) => UI.esc((v || []).map((x) => x.name).join(', ') || '—') },
      { title: 'Status', data: 'status', render: (v) => UI.badge(v) },
      { title: 'Last login', data: 'last_login_at', render: (v) => UI.esc(v || '-') },
      DT.actionCol((r) => {
        const mine = String(r.id) === String(ERP.session?.user?.id);
        const active = r.status === 'active';
        const canUpdate = ERP.canTabAction('users', 'users', 'update');
        const items = [];
        if (canUpdate) items.push({ act: 'edit', title: 'Edit', icon: DT.icon('edit'), class: 'btn-outline-secondary' });
        if (canUpdate && !mine) {
          items.push({
            act: 'toggle',
            title: active ? 'Set inactive' : 'Set active',
            icon: active ? 'bi-person-dash' : 'bi-person-check',
            class: active ? 'btn-outline-warning' : 'btn-outline-success',
          });
        }
        if (canUpdate) items.push({ act: 'reset', title: 'Send reset code', icon: 'bi-envelope', class: 'btn-outline-primary' });
        return DT.rowActions(r, items);
      }),
    ],
    // Repaint presence in place after every draw (paging, search, live reload).
    // Only the dots change — the table itself is never reloaded, so paging,
    // search, scroll position and open dialogs are all left alone.
    drawCallback: () => {
      paintPresence();
      ensurePresenceForRenderedRows();
    },
    on: {
      edit: (r) => openUserForm(r),
      toggle: (r) => toggleUserStatus(r),
      reset: async (r) => {
        if (!r.email) { UI.toast('Add an email on the employee record first', 'warning'); return; }
        const ok = await UI.confirm('Send a password reset code to ' + r.email + '?', 'Send reset code');
        if (!ok) return;
        await AppAPI.post('/users/' + r.id + '/send-reset');
        UI.toast('Reset code sent to ' + r.email);
      },
    },
  });
  document.getElementById('nu')?.addEventListener('click', () => openUserForm());
  bindPresencePopovers();
}

function suggestUsername(emp) {
  const raw = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || (emp.email || '').split('@')[0] || ('user' + emp.id);
  return String(raw).toLowerCase().replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '') || ('user' + emp.id);
}

async function openUserForm(row) {
  const [rolesRes, usersRes] = await Promise.all([
    AppAPI.get('/roles'),
    row ? Promise.resolve({ data: { available_employees: [] } }) : AppAPI.get('/users'),
  ]);
  const roles = rolesRes.data.roles || [];
  const available = usersRes.data.available_employees || [];
  if (!row && !available.length) {
    UI.toast('Add the person under Employees first, then create their login here.', 'warning');
    return;
  }
  const roleIds = (row?.roles || []).map((r) => String(r.id));
  const empLabel = (e) => `${e.employee_no ? e.employee_no + ' — ' : ''}${(e.first_name || '')} ${(e.last_name || '')}`.trim();
  const el = await UI.modalForm(row ? 'Edit user' : 'New user', `
    <p class="small text-muted">Login account only. Name, email and phone stay on Employees.</p>
    ${row ? `<div class="mb-3"><div class="text-muted small">Employee</div><div class="fw-semibold">${UI.esc(row.employee_name || row.full_name || '—')}</div></div>` : `
    <label class="form-label">Employee</label>
    <select name="employee_id" class="form-select mb-2" required>${available.map((e) =>
      `<option value="${e.id}">${UI.esc(empLabel(e))}</option>`).join('')}</select>`}
    <label class="form-label">Username</label>
    <input name="username" class="form-control mb-2" required autocomplete="off" value="${UI.esc(row?.username || (available[0] ? suggestUsername(available[0]) : ''))}" placeholder="e.g. a.mohamed">
    <label class="form-label">Role</label>
    <select name="role_ids" class="form-select mb-2">${roleOptGroups(roles, roleIds)}</select>
    ${row ? '' : '<p class="small text-muted mb-0">First login password is <strong>123456</strong>.</p>'}`, async (d) => {
    if (!d.role_ids) throw new Error('Pick a role for this login.');
    d.role_ids = [d.role_ids];
    d.branch_ids = ERP.session.branch_ids || [ERP.session.context.branch_id];
    d.location_ids = ERP.session.location_ids || [ERP.session.context.location_id];
    if (row) {
      await AppAPI.put('/users/' + row.id, d);
      UI.toast('User updated');
    } else {
      const res = await AppAPI.post('/users', d);
      const pwd = res.data?.default_password || '123456';
      if (window.Swal) {
        await Swal.fire({
          ...UI.swalBase(),
          icon: 'success',
          title: 'Login created',
          html: `<p class="mb-2">Username: <code>${UI.esc(d.username)}</code></p>
            <p class="mb-0">Password: <code>${UI.esc(pwd)}</code></p>`,
        });
      } else {
        UI.toast('User created. Password is 123456');
      }
    }
    ERP.route();
  }, { submitText: row ? 'Save' : 'Create login', size: 'modal-md' });
  if (!row) {
    const empSel = el.querySelector('[name=employee_id]');
    const userInp = el.querySelector('[name=username]');
    empSel?.addEventListener('change', () => {
      const emp = available.find((e) => String(e.id) === String(empSel.value));
      if (emp && userInp) userInp.value = suggestUsername(emp);
    });
  }
}

async function toggleUserStatus(row) {
  const next = row.status === 'active' ? 'inactive' : 'active';
  const name = row.full_name || row.username;
  const ok = await UI.confirm(
    next === 'inactive'
      ? name + ' will not be able to sign in until the account is activated again.'
      : name + ' will be able to sign in again.',
    next === 'inactive' ? 'Deactivate this user?' : 'Activate this user?',
    { confirmText: next === 'inactive' ? 'Deactivate' : 'Activate', danger: next === 'inactive' }
  );
  if (!ok) return;
  await UI.modalForm('Enter your password', `
    <p class="small text-muted mb-3">Confirm as <strong>${UI.esc(ERP.session?.user?.username || 'you')}</strong> to set ${UI.esc(name)} <strong>${next}</strong>.</p>
    <label class="form-label">Your password</label>
    <input name="password" type="password" class="form-control mb-2" required autocomplete="current-password">
    <label class="form-label">Description <span class="text-muted fw-normal">(optional)</span></label>
    <textarea name="description" class="form-control" rows="3" placeholder="Why are you changing this account?"></textarea>`, async (d) => {
    await AppAPI.post('/users/' + row.id + '/status', {
      password: d.password,
      description: d.description || '',
    });
    UI.toast(next === 'inactive' ? 'User deactivated' : 'User activated');
    ERP.route();
  }, { submitText: 'Confirm', size: 'erp-modal-sm' });
}

function privEditorBoards(boards) {
  const list = boards || [];
  if (ERP.can('*')) return list;
  return list.filter((b) => {
    const view = b.crud?.view;
    if (!view) return true;
    return ERP.can(view);
  });
}

async function renderPrivileges(routeToken) {
  if (!ERP.can('roles.manage')) {
    const privHost = document.getElementById('privList');
    if (privHost) privHost.innerHTML = UI.empty('No access', 'You cannot assign privileges.');
    return;
  }
  const res = await AppAPI.get('/privileges');
  // Awaited: the Users page (or tab) may be gone by now.
  if (!ERP.isActiveRoute('users', routeToken) || !document.getElementById('privList')) return;
  const pack = res.data || {};
  const users = pack.users || [];
  let assigned = pack.assigned || [];
  let loadedUser = null;
  let dirty = false;
  const crudLabels = { view: 'View', insert: 'Insert', update: 'Update', delete: 'Delete' };
  const crudIcons = { view: 'eye', insert: 'plus-lg', update: 'pencil', delete: 'trash' };
  const boardPermCodes = (b) => {
    const codes = Object.values(b.crud || {});
    (b.extra || []).forEach((x) => codes.push(x.code));
    (b.tabs || []).forEach((t) => {
      codes.push(t.code);
      (t.actions || []).forEach((a) => codes.push(a.code));
    });
    (b.tab_groups || []).forEach((tg) => (tg.tabs || []).forEach((t) => codes.push(t.code)));
    (b.cards || []).forEach((c) => codes.push(c.code));
    return codes.filter(Boolean);
  };

  const assignedHtml = () => {
    if (!assigned.length) {
      return '<div class="small text-muted">No personal privilege set yet. Load a user, tick boards, then save.</div>';
    }
    return `<div class="small text-muted mb-1">Saved for</div>
      <div class="priv-chips">${assigned.map((u) =>
        `<button type="button" class="priv-chip ${loadedUser && String(loadedUser.id) === String(u.id) ? 'active' : ''}" data-uid="${u.id}">${UI.esc(u.display_name || u.username)}</button>`
      ).join('')}</div>`;
  };

  const boardHtml = (boards, granted) => {
    const g = new Set(granted || []);
    return `<div class="priv-boards">${boards.map((b) => {
      const crud = Object.entries(b.crud || {});
      const extras = b.extra || [];
      const cards = b.cards || [];
      const cardGroups = b.card_groups || [];
      const pageTabs = b.tabs || [];
      const tabGroups = b.tab_groups || [];
      const dashActions = (b.extra || []).filter((x) => String(x.code || '').startsWith('dashboard.action.'));
      const otherExtras = (b.extra || []).filter((x) => !String(x.code || '').startsWith('dashboard.action.'));
      const viewCode = b.crud?.view || '';
      const wide = b.wide || tabGroups.length || pageTabs.length > 5 || cardGroups.length > 0;
      const searchHay = [b.title, b.key, ...pageTabs.map((t) => t.label), ...tabGroups.flatMap((g) => (g.tabs || []).map((t) => t.label)), ...cards.map((c) => c.label), ...dashActions.map((x) => x.label)].join(' ');
      const cardByCode = Object.fromEntries(cards.map((c) => [c.code, c]));
      const cardCheck = (c) => `<label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(c.code)}" ${g.has(c.code) ? 'checked' : ''}> ${UI.esc(c.label)}</label>`;
      const cardGroupsHtml = cardGroups.length
        ? cardGroups.map((grp) => {
          const items = (grp.codes || []).map((code) => cardByCode[code]).filter(Boolean);
          if (!items.length) return '';
          return `<div class="priv-tab-group">
            <div class="priv-cards-label">${UI.esc(grp.label)}</div>
            <div class="priv-cards">${items.map(cardCheck).join('')}</div>
          </div>`;
        }).join('')
        : (cards.length ? `<div class="priv-cards-label">Dashboard cards</div>
          <div class="priv-cards">${cards.map(cardCheck).join('')}</div>` : '');
      const allCodes = boardPermCodes(b);
      const onCount = allCodes.filter((c) => g.has(c)).length;
      return `<div class="priv-board ${wide ? 'priv-board-wide' : ''}" data-view="${UI.esc(viewCode)}" data-search="${UI.esc(searchHay)}">
        <div class="priv-board-head">
          <span class="priv-board-icon"><i class="bi bi-${UI.esc(b.icon || 'grid')}"></i></span>
          <div class="priv-board-title">
            <div class="fw-semibold">${UI.esc(b.title)}</div>
            <span class="priv-board-count" data-priv-count>${onCount}/${allCodes.length} on</span>
          </div>
          <div class="priv-board-toggles ms-auto">
            <button type="button" class="priv-all" data-all="1" title="Enable all">All</button>
            <button type="button" class="priv-all" data-all="0" title="Clear all">None</button>
          </div>
        </div>
        ${crud.length ? `<div class="priv-crud">${crud.map(([k, code]) =>
          `<label class="priv-check priv-check-${k}"><input type="checkbox" name="perm" value="${UI.esc(code)}" ${g.has(code) ? 'checked' : ''}>
            <i class="bi bi-${crudIcons[k] || 'dot'} priv-check-ico" aria-hidden="true"></i>
            <span>${crudLabels[k] || k}</span></label>`
        ).join('')}</div>` : ''}
        ${dashActions.length ? `<div class="priv-cards-label">Dashboard quick buttons</div>
          <div class="priv-cards priv-dash-actions">${dashActions.map((x) =>
          `<label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(x.code)}" ${g.has(x.code) ? 'checked' : ''}> ${UI.esc(x.label)}</label>`
        ).join('')}</div>` : ''}
        ${otherExtras.length ? `<div class="priv-extra">${otherExtras.map((x) =>
          `<label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(x.code)}" ${g.has(x.code) ? 'checked' : ''}> ${UI.esc(x.label)}</label>`
        ).join('')}</div>` : ''}
        ${pageTabs.length ? `<div class="priv-cards-label">Page tabs</div>
          <div class="priv-tabs">${pageTabs.map((t) => {
            const acts = t.actions || [];
            return `<div class="priv-tab-row">
              <label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(t.code)}" ${g.has(t.code) ? 'checked' : ''}> ${UI.esc(t.label)}</label>
              ${acts.length ? `<div class="priv-tab-actions">${acts.map((a) =>
                `<label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(a.code)}" data-tab="${UI.esc(t.code)}" ${g.has(a.code) ? 'checked' : ''}> ${UI.esc(a.label)}</label>`
              ).join('')}</div>` : ''}
            </div>`;
          }).join('')}</div>` : ''}
        ${tabGroups.map((tg) => `<div class="priv-tab-group">
          <div class="priv-cards-label">
            ${UI.esc(tg.label)}
            <span class="priv-board-toggles">
              <button type="button" class="priv-group-all" data-all="1">All</button>
              <button type="button" class="priv-group-all" data-all="0">None</button>
            </span>
          </div>
          <div class="priv-cards">${(tg.tabs || []).map((t) =>
            `<label class="priv-check"><input type="checkbox" name="perm" value="${UI.esc(t.code)}" ${g.has(t.code) ? 'checked' : ''}> ${UI.esc(t.label)}</label>`
          ).join('')}</div>
        </div>`).join('')}
        ${cardGroupsHtml}
      </div>`;
    }).join('')}</div>`;
  };

  document.getElementById('privList').innerHTML = `
    <div class="priv-page">
      <div class="priv-sticky-bar card-soft">
        <div class="priv-sticky-main">
          <div class="priv-toolbar-user">
            <label class="form-label mb-1" for="privUser">User</label>
            <select id="privUser" class="form-select lookup-skip">
              <option value="">Select a user…</option>
              ${users.map((u) => `<option value="${u.id}">${UI.esc(u.label)}</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-outline-primary" type="button" id="privLoad"><i class="bi bi-arrow-down-circle me-1"></i>Load</button>
          <div class="priv-filter-wrap">
            <label class="form-label mb-1" for="privFilter">Filter</label>
            <input type="search" id="privFilter" class="form-control" placeholder="Search modules, tabs, reports…" autocomplete="off">
          </div>
          <button class="btn btn-primary priv-save-btn" type="button" id="privSave" disabled>
            <i class="bi bi-check2-lg me-1"></i>Save privileges
          </button>
        </div>
        <div id="privAssigned" class="priv-assigned-row">${assignedHtml()}</div>
        <div id="privWho" class="priv-who-bar text-muted small d-none"></div>
      </div>
      <div id="privBoards" class="priv-boards-wrap">${UI.empty('Select a user and click Load', 'Only modules you can access are listed. Each person keeps their own permissions.')}</div>
    </div>`;

  const userSel = document.getElementById('privUser');
  if (!userSel) return;
  UI.initSelect2(userSel);

  const paintAssigned = () => {
    const assignedEl = document.getElementById('privAssigned');
    if (!assignedEl) return;
    assignedEl.innerHTML = assignedHtml();
    document.querySelectorAll('.priv-chip').forEach((btn) => {
      btn.onclick = () => {
        userSel.value = btn.dataset.uid;
        if (window.jQuery && $(userSel).data('select2')) $(userSel).val(btn.dataset.uid).trigger('change');
        loadUser(btn.dataset.uid);
      };
    });
  };
  paintAssigned();

  const refreshPrivCounts = () => {
    document.querySelectorAll('#privBoards .priv-board').forEach((board) => {
      const badge = board.querySelector('[data-priv-count]');
      if (!badge) return;
      const boxes = board.querySelectorAll('input[name=perm]');
      const on = Array.from(boxes).filter((el) => el.checked).length;
      badge.textContent = `${on}/${boxes.length} on`;
    });
  };

  const markDirty = () => {
    dirty = true;
    refreshPrivCounts();
    const saveBtn = document.getElementById('privSave');
    if (saveBtn) saveBtn.classList.add('priv-save-dirty');
  };
  const clearDirty = () => {
    dirty = false;
    document.getElementById('privSave')?.classList.remove('priv-save-dirty');
  };

  function applyPrivFilter() {
    const q = String(document.getElementById('privFilter')?.value || '').trim().toLowerCase();
    document.querySelectorAll('#privBoards .priv-board').forEach((el) => {
      const hay = (el.dataset.search || el.textContent || '').toLowerCase();
      el.classList.toggle('d-none', q.length > 0 && !hay.includes(q));
    });
  }

  async function loadUser(id) {
    if (!id) {
      UI.toast('Select a user first', 'warning');
      return;
    }
    const one = await AppAPI.get('/users/' + id + '/privileges');
    // Left the page while loading (or switched tab): drop this result.
    if (!ERP.isActiveRoute('users', routeToken)) return;
    const boardsHost = document.getElementById('privBoards');
    if (!boardsHost) return;
    const data = one.data || {};
    loadedUser = data.user;
    const boards = privEditorBoards(data.boards || pack.boards || []);
    boardsHost.innerHTML = boards.length
      ? boardHtml(boards, data.granted || [])
      : UI.empty('Nothing to assign', 'Your account cannot view any module boards. Ask a super-admin.');
    const who = document.getElementById('privWho');
    if (who) {
      who.classList.remove('d-none');
      who.innerHTML = `Editing <strong>${UI.esc(loadedUser.full_name)}</strong> <span class="text-muted">@${UI.esc(loadedUser.username)}</span>`
        + (loadedUser.privilege_mode === 'custom'
          ? ' <span class="badge text-bg-primary">Personal set</span>'
          : ' <span class="badge text-bg-secondary">Role defaults</span>');
    }
    const saveBtn = document.getElementById('privSave');
    if (saveBtn) saveBtn.disabled = false;
    clearDirty();
    applyPrivFilter();
    paintAssigned();
  }

  document.getElementById('privFilter')?.addEventListener('input', applyPrivFilter);

  document.getElementById('privList').addEventListener('click', (e) => {
    const groupBtn = e.target.closest('.priv-group-all');
    if (groupBtn) {
      const on = groupBtn.dataset.all === '1';
      groupBtn.closest('.priv-tab-group')?.querySelectorAll('[name=perm]').forEach((el) => { el.checked = on; });
      markDirty();
      return;
    }
    const allBtn = e.target.closest('.priv-all');
    if (!allBtn) return;
    const on = allBtn.dataset.all === '1';
    allBtn.closest('.priv-board')?.querySelectorAll('[name=perm]').forEach((el) => { el.checked = on; });
    markDirty();
  });
  document.getElementById('privList').addEventListener('change', (e) => {
    const input = e.target.closest('input[name=perm]');
    if (!input) return;
    const board = input.closest('.priv-board');
    const view = board?.dataset.view;
    const tabCode = input.dataset.tab;
    if (!input.checked && view && input.value === view) {
      board?.querySelectorAll('input[name=perm]').forEach((el) => { el.checked = false; });
    } else if (input.checked) {
      board?.querySelectorAll('input[name=perm]').forEach((el) => {
        if (view && el.value === view) el.checked = true;
        if (tabCode && el.value === tabCode) el.checked = true;
      });
    }
    markDirty();
  });

  document.getElementById('privLoad').onclick = async () => {
    await UI.withBusy(document.getElementById('privLoad'), () => loadUser(userSel.value), { silent: true });
  };

  document.getElementById('privSave').onclick = async () => {
    if (!loadedUser) {
      UI.toast('Load a user first', 'warning');
      return;
    }
    const codes = Array.from(document.querySelectorAll('#privBoards [name=perm]:checked')).map((el) => el.value);
    const btn = document.getElementById('privSave');
    await UI.withBusy(btn, async () => {
      await AppAPI.put('/users/' + loadedUser.id + '/privileges', { permissions: codes });
      UI.toast('Privileges saved for ' + loadedUser.full_name);
      if (!assigned.some((u) => String(u.id) === String(loadedUser.id))) {
        assigned = assigned.concat([{
          id: loadedUser.id,
          display_name: loadedUser.full_name,
          username: loadedUser.username,
        }]);
      }
      if (String(loadedUser.id) === String(ERP.session?.user?.id)) {
        const me = await AppAPI.get('/auth/me');
        if (ERP.session) ERP.session.permissions = me.data.permissions || [];
        const side = document.getElementById('sideNav');
        if (side) side.innerHTML = ERP.nav();
      }
      clearDirty();
      await loadUser(loadedUser.id);
    }, { silent: true });
  };

  // Warn only while this privileges editor is mounted; route()/the next mount
  // removes it, otherwise leaving the page would keep blocking navigation.
  if (Pages._usersDirtyHandler) {
    window.removeEventListener('beforeunload', Pages._usersDirtyHandler);
    Pages._usersDirtyHandler = null;
  }
  const dirtyHandler = (ev) => {
    if (!dirty) return;
    ev.preventDefault();
    ev.returnValue = '';
  };
  Pages._usersDirtyHandler = dirtyHandler;
  window.addEventListener('beforeunload', dirtyHandler);
}

/* ---------------------------------------------------------------------------
   Presence — ONLINE / OFFLINE for the Users table.
   ---------------------------------------------------------------------------
   The server owns presence: it derives "last activity" from the existing session
   / activity data (see PresenceService) and answers GET /users/presence with
   `{ id, online, last_seen_at }` plus its own clock. Nothing here decides who is
   online — this layer only paints what the server said and keeps it fresh:

     • one lightweight poll every 25s, requesting just the ids on screen;
     • repainted again whenever the shared Realtime poller reports a heartbeat or
       an admin change, so a login/logout shows up immediately;
     • DOM updates only — the DataTables instance is never reloaded, so paging,
       search, filters, scroll position and open dialogs all survive;
     • a failed request keeps the last known state and resyncs on reconnect.
--------------------------------------------------------------------------- */

const PRESENCE_POLL_MS = 60000;
const PRESENCE_WINDOW_DEFAULT = 60;

Pages._usersPresenceTimer = null;
Pages._usersPresenceOff = null;
Pages._usersDirtyHandler = null;
Pages._presenceData = null;

function presenceState() {
  if (!Pages._presenceData) {
    Pages._presenceData = { users: {}, window: PRESENCE_WINDOW_DEFAULT, skew: 0, at: 0, stale: false, loading: false };
  }
  return Pages._presenceData;
}

/** Employee cell: name plus the presence indicator. `type` keeps sorting/filtering plain. */
function presenceColumn(value, type, row) {
  const name = row.employee_name || value || '—';
  if (type && type !== 'display') return name;
  return presenceCellHtml(row, name);
}

function presenceCellHtml(row, name) {
  const st = presenceState();
  const online = presenceIsOnline(row, st);
  const cls = online ? 'online' : 'offline';
  const tip = presenceTipHtml(name, row, online);
  return `<span class="presence-cell" data-presence="${UI.esc(row.id)}" data-presence-name="${UI.esc(name)}" data-presence-status="${UI.esc(row.status || '')}">`
    + `<span class="presence-dot ${cls}${st.stale ? ' stale' : ''}" data-bs-toggle="tooltip" data-bs-html="true" data-bs-placement="right" data-bs-delay="120" tabindex="0" role="img" aria-label="${UI.esc(online ? 'Online' : 'Offline')}" title="${UI.esc(tip)}"></span>`
    + `<span class="presence-name">${UI.esc(name)}</span>`
    + `<span class="presence-caption ${cls}">${online ? 'Online' : 'Offline'}</span>`
    + '</span>';
}

/** Server state ∩ account state — an inactive account is never online. */
function presenceIsOnline(row, st) {
  const entry = st.users[String(row.id)];
  return !!(entry && entry.online) && row.status === 'active';
}

/** Small popover content: user, status, then last activity / last seen. */
function presenceTipHtml(name, row, online) {
  const st = presenceState();
  const entry = st.users[String(row.id)];
  const seen = entry && entry.last_seen_at ? entry.last_seen_at : null;
  const enabled = row.status === 'active';
  const lines = [
    `<div class="presence-tip-name"><i class="bi bi-person"></i>${UI.esc(name || 'Unknown user')}</div>`,
    `<div class="presence-tip-status ${online ? 'online' : 'offline'}">`
      + `<span class="presence-dot ${online ? 'online' : 'offline'}"></span>${online ? 'Online' : 'Offline'}</div>`,
  ];
  if (seen) {
    lines.push(`<div class="presence-tip-meta">${online ? 'Last activity' : 'Last seen'}: ${UI.esc(presenceRelative(seen, st))}</div>`);
  } else {
    lines.push('<div class="presence-tip-meta">No activity recorded yet</div>');
  }
  if (!enabled) lines.push('<div class="presence-tip-meta">Account is inactive</div>');
  if (st.stale) lines.push('<div class="presence-tip-meta presence-tip-stale">Showing last known state</div>');
  return `<div class="presence-tip">${lines.join('')}</div>`;
}

/**
 * "just now" / "12 seconds ago" / "2 minutes ago" / "3 hours ago" for anything
 * inside a day, then the system date format (dd-mm-yyyy HH:mm) for older times.
 * Compared against the *server* clock (offset captured at fetch time), so a
 * workstation with a wrong clock cannot produce "-4 hours ago".
 */
function presenceRelative(value, st) {
  const at = presenceServerTime(value);
  if (at === null) return String(value || '');
  let seconds = Math.round((Date.now() - (st.skew || 0) - at) / 1000);
  if (seconds < 0) seconds = 0;
  if (seconds < 10) return 'just now';
  if (seconds < 60) return seconds + ' seconds ago';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : minutes + ' minutes ago';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : hours + ' hours ago';
  return UI.dateTime(value);
}

/** Parse the server's local wall-clock string without re-interpreting a timezone. */
function presenceServerTime(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime();
}

/* ---- polling, painting and teardown --------------------------------------- */

/** Update dots/captions/popovers in place. The DataTable is never touched. */
function paintPresence() {
  const st = presenceState();
  document.querySelectorAll('#page .presence-cell[data-presence]').forEach((cell) => {
    const id = String(cell.dataset.presence);
    const name = cell.dataset.presenceName || '';
    const row = { id, status: cell.dataset.presenceStatus || '' };
    const online = presenceIsOnline(row, st);
    const cls = online ? 'online' : 'offline';
    const tip = presenceTipHtml(name, row, online);
    cell.dataset.presenceOnline = online ? '1' : '0';

    const caption = cell.querySelector('.presence-caption');
    if (caption) {
      caption.classList.toggle('online', online);
      caption.classList.toggle('offline', !online);
      caption.textContent = online ? 'Online' : 'Offline';
    }

    const dot = cell.querySelector('.presence-dot');
    if (!dot) return;
    dot.classList.toggle('online', online);
    dot.classList.toggle('offline', !online);
    dot.classList.toggle('stale', !!st.stale);
    dot.setAttribute('aria-label', online ? 'Online' : 'Offline');
    dot.setAttribute('title', tip);
    const inst = window.bootstrap?.Tooltip?.getInstance(dot);
    if (inst) {
      try { inst.setContent({ '.tooltip-inner': tip }); } catch { /* tooltip disposed */ }
    }
  });
}

/** Ids currently on screen — presence only asks for what it can show. */
function renderedPresenceIds() {
  return Array.from(document.querySelectorAll('#page .presence-cell[data-presence]'))
    .map((cell) => cell.dataset.presence)
    .filter(Boolean);
}

/** Paging/searching can reveal ids never asked about — fetch just those. */
function ensurePresenceForRenderedRows() {
  const st = presenceState();
  if (!document.getElementById('userTable')) return;
  const missing = renderedPresenceIds().filter((id) => !st.users[String(id)]);
  if (missing.length) loadPresence(missing);
}

async function loadPresence(ids) {
  const st = presenceState();
  if (st.loading || !document.getElementById('userTable')) return;
  st.loading = true;
  try {
    const query = ids && ids.length ? '?ids=' + ids.join(',') : '';
    const res = await AppAPI.get('/users/presence' + query);
    const data = res.data || {};
    const next = {};
    (data.users || []).forEach((u) => { next[String(u.id)] = u; });
    // Merge: a scoped refresh must not blank out rows we already knew about.
    st.users = Object.assign({}, st.users, next);
    st.window = Number(data.window) || PRESENCE_WINDOW_DEFAULT;
    st.skew = Number(data.server_epoch_ms) ? Date.now() - Number(data.server_epoch_ms) : 0;
    st.at = Date.now();
    st.stale = false;
  } catch (err) {
    // One failed request must not flip everybody offline: keep the last known
    // state, mark it stale, and resync on the next tick or when the tab reconnects.
    st.stale = true;
    console.warn('[presence] refresh failed — keeping last known state', err && err.message);
  } finally {
    st.loading = false;
    paintPresence();
  }
}

function startPresence() {
  const st = presenceState();
  st.stale = false;
  loadPresence();  // unfiltered: the grid is about to draw, so no ids are known yet
  if (window.Realtime && !Pages._usersPresenceOff) {
    // Reuse the shared poller rather than adding a second heartbeat: a heartbeat
    // or an admin change repaints presence straight away.
    Pages._usersPresenceOff = Realtime.on('heartbeat admin', () => {
      if (!document.getElementById('userTable')) { stopPresence(); return; }
      loadPresence(renderedPresenceIds());
    });
  }
  if (!Pages._usersPresenceTimer) {
    Pages._usersPresenceTimer = setInterval(() => {
      // Self-cancels if the Users screen is gone (belt and braces with route()).
      if (!document.getElementById('userTable')) { stopPresence(); return; }
      loadPresence(renderedPresenceIds());
    }, PRESENCE_POLL_MS);
  }
  window.addEventListener('online', presenceResync);
}

function stopPresence() {
  if (Pages._usersPresenceTimer) { clearInterval(Pages._usersPresenceTimer); Pages._usersPresenceTimer = null; }
  if (Pages._usersPresenceOff) { Pages._usersPresenceOff(); Pages._usersPresenceOff = null; }
  window.removeEventListener('online', presenceResync);
}

/** Connection restored: catch up now instead of waiting for the next tick. */
function presenceResync() {
  if (!document.getElementById('userTable')) return;
  const st = presenceState();
  st.stale = false;
  loadPresence(renderedPresenceIds());
}

/** Hover is handled by Bootstrap; this adds click + keyboard for touch/AT users. */
function bindPresencePopovers() {
  const host = document.getElementById('userTable');
  if (!host || host.dataset.presenceBound === '1') return;
  host.dataset.presenceBound = '1';
  const show = (target) => {
    const dot = target && target.closest ? target.closest('.presence-dot') : null;
    if (!dot) return false;
    window.bootstrap?.Tooltip?.getInstance(dot)?.show();
    return true;
  };
  host.addEventListener('click', (e) => { if (show(e.target)) e.preventDefault(); });
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (show(e.target)) e.preventDefault();
  });
}
