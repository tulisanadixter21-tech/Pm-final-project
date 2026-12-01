/* =========================================================
   app.js - Application bootstrap, layout, routing, notifications
   ========================================================= */
'use strict';

const App = {
  settings: {},
  current: null,
  shellBound: false,

  modules() {
    return {
      dashboard: Dashboard, products: Products, inventory: Inventory, sales: Sales,
      suppliers: Suppliers, reports: Reports, users: Users, settings: SettingsPage
    };
  },

  async init() {
    const bootMsg = document.getElementById('boot-message');
    try {
      await DB.open();
      bootMsg.textContent = 'Preparing data…';
      const seeded = await SampleData.seedIfNeeded();
      if (seeded) console.info('Initial store data prepared.');
      await this.loadSettings();
    } catch (err) {
      console.error(err);
      document.getElementById('boot-screen').innerHTML = `<div class="card p-4 text-center" style="max-width:460px">
        <div class="stat-icon tone-red mx-auto mb-3"><i class="bi bi-database-x"></i></div>
        <h5>Unable to start the application</h5><p class="text-muted">${Utils.esc(DB.friendlyError(err))}</p>
        <button class="btn btn-primary" onclick="location.reload()">Try again</button></div>`;
      return;
    }
    this.setupNetworkStatus();
    this.registerServiceWorker();
    this.bindLogin();
    const user = await Auth.restore().catch(() => null);
    document.getElementById('boot-screen').remove();
    if (user) this.showApp(); else this.showLogin();
  },

  async loadSettings() {
    this.settings = Object.assign(SampleData.defaultSettings(), await DB.getSetting('business', {}));
    document.querySelectorAll('.js-business-name').forEach(el => { el.textContent = this.settings.businessName; });
    document.title = `${this.settings.businessName} · Inventory & Sales`;
  },

  /* ---------------- Login ---------------- */
  async showLogin() {
    document.getElementById('app-shell').classList.add('d-none');
    document.getElementById('login-screen').classList.remove('d-none');
    document.getElementById('login-form').reset();
    document.getElementById('login-error').classList.add('d-none');
    // Quick sign-in shortcuts (from active accounts)
    const users = (await DB.getAll('users')).filter(u => u.status === 'active').slice(0, 4);
    const chipRole = u => {
      if (u.role === 'admin') return 'Admin';
      const perms = u.permissions || [];
      if (perms.includes('inventory') && !perms.includes('sales')) return 'Inventory Staff';
      if (perms.includes('sales') && !perms.includes('inventory')) return 'POS Cashier';
      return 'Staff';
    };
    const holder = document.getElementById('quick-accounts');
    holder.innerHTML = users.map(u => `<button type="button" class="quick-chip" data-u="${Utils.esc(u.username)}" data-p="${Utils.esc(u.password)}">
      <i class="bi bi-${u.role === 'admin' ? 'shield-lock' : 'person'} me-1"></i>${Utils.esc(u.username)} <span class="text-muted">· ${chipRole(u)}</span></button>`).join('')
      || '<span class="small text-muted">No active accounts.</span>';
    setTimeout(() => document.getElementById('login-username').focus(), 50);
  },

  bindLogin() {
    const form = document.getElementById('login-form');
    const err = document.getElementById('login-error');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.classList.add('d-none');
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        await Auth.login(form.username.value, form.password.value);
        this.showApp();
        Utils.toast(`Welcome, ${Auth.user.fullName}!`);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('d-none');
      } finally { btn.disabled = false; }
    });
    document.getElementById('quick-accounts').addEventListener('click', e => {
      const chip = e.target.closest('.quick-chip');
      if (!chip) return;
      form.username.value = chip.dataset.u;
      form.password.value = chip.dataset.p;
      form.requestSubmit();
    });
    document.getElementById('login-toggle-pw').addEventListener('click', e => {
      const input = document.getElementById('login-password');
      const unmasked = input.type === 'password';
      input.type = unmasked ? 'text' : 'password';
      e.currentTarget.setAttribute('aria-pressed', String(unmasked));
      e.currentTarget.setAttribute('aria-label', unmasked ? 'Hide password' : 'Show password');
      e.currentTarget.title = unmasked ? 'Hide password' : 'Show password';
      e.currentTarget.innerHTML = `<i class="bi bi-eye${unmasked ? '-slash' : ''}"></i>`;
    });
  },

  /* ---------------- Shell ---------------- */
  showApp() {
    document.getElementById('login-screen').classList.add('d-none');
    document.getElementById('app-shell').classList.remove('d-none');
    if (Prefs.get('sidebarCollapsed')) document.body.classList.add('sidebar-collapsed');
    this.bindShell();
    this.renderUser();
    this.buildSidebar();
    this.route();
    this.refreshNotifications();
  },

  bindShell() {
    if (this.shellBound) return;
    this.shellBound = true;
    window.addEventListener('hashchange', () => { if (Auth.user) this.route(); });
    document.getElementById('sidebar-toggle').addEventListener('click', () => {
      if (window.innerWidth < 992) {
        document.body.classList.toggle('sidebar-open');
      } else {
        const collapsed = document.body.classList.toggle('sidebar-collapsed');
        Prefs.set('sidebarCollapsed', collapsed);
      }
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', () => document.body.classList.remove('sidebar-open'));
    document.getElementById('menu-logout').addEventListener('click', async () => {
      const ok = await Utils.confirm({ title: 'Sign out', message: 'Are you sure you want to sign out?', confirmText: 'Sign Out' });
      if (!ok) return;
      Auth.logout();
      if (typeof Sales !== 'undefined' && Sales.pos) {
        Sales.pos = { search: '', category: '', cart: [], customerId: '', discountType: 'none', discountValue: '', cash: '', busy: false };
      }
      Utils.destroyCharts();
      document.getElementById('page-content').innerHTML = '';
      this.current = null;
      history.replaceState(null, '', location.pathname);
      this.showLogin();
    });
    document.getElementById('menu-profile').addEventListener('click', () => this.showProfile());
    document.getElementById('sidebar-nav').addEventListener('click', e => {
      const link = e.target.closest('.sidebar-link[data-route="inventory"]');
      if (link && typeof Inventory !== 'undefined') {
        Inventory.view = 'stock';
        Inventory.state = Object.assign(Inventory.state, { search: '', category: '', status: '', expiry: '', page: 1 });
        Inventory.bstate = { search: '', filter: 'all', page: 1 };
        if (this.currentKey === 'inventory') {
          e.preventDefault();
          document.body.classList.remove('sidebar-open');
          Inventory.render(document.getElementById('page-content'));
        }
      }
    });
    document.getElementById('notif-mark-all').addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      this.markAllNotificationsRead();
    });
    document.getElementById('notif-list').addEventListener('click', e => {
      const item = e.target.closest('.notif-item');
      if (!item) return;
      if (item.dataset.notifKey) this.markNotificationRead(item.dataset.notifKey);
      const tab = item.dataset.invTab;
      const prodName = item.dataset.prodName || '';
      if (tab && typeof Inventory !== 'undefined') {
        Inventory.view = tab;
        if (tab === 'expiring') {
          Inventory.bstate = { search: prodName, filter: 'attention', page: 1 };
        } else if (tab === 'stock') {
          Inventory.state = Object.assign(Inventory.state, { search: prodName, category: '', status: '', expiry: '', page: 1 });
        }
        if (this.currentKey === 'inventory') {
          e.preventDefault();
          Inventory.render(document.getElementById('page-content'));
        }
      }
      const btn = document.getElementById('notif-btn');
      if (btn && typeof bootstrap !== 'undefined') {
        const dd = bootstrap.Dropdown.getOrCreateInstance(btn);
        if (dd) dd.hide();
      }
    });
  },

  renderUser() {
    const u = Auth.user;
    document.getElementById('user-name').textContent = u.fullName;
    document.getElementById('user-role').textContent = Auth.roleLabel(u.role, u);
    document.getElementById('user-avatar').textContent = Utils.initials(u.fullName);
    document.getElementById('menu-settings-li').classList.toggle('d-none', !Auth.can('settings'));
  },

  buildSidebar() {
    let html = '', section = '';
    Auth.MODULES.filter(m => Auth.can(m.key)).forEach(m => {
      if (m.section !== section) { section = m.section; html += `<div class="nav-section">${section}</div>`; }
      html += `<a href="#/${m.key}" class="sidebar-link" data-route="${m.key}" title="${m.label}">
        <i class="bi bi-${m.icon}"></i><span class="nav-label">${m.label}</span>
        ${m.key === 'inventory' ? '<span class="badge bg-danger rounded-pill nav-badge d-none" id="nav-low-badge"></span>' : ''}</a>`;
    });
    document.getElementById('sidebar-nav').innerHTML = html;
  },

  route() {
    const mods = this.modules();
    let key = location.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
    if (!mods[key]) key = Auth.firstAllowed();
    if (!key) { Utils.toast('Your account has no module permissions.', 'danger'); return; }
    if (!Auth.can(key)) {
      Utils.toast('You do not have permission to access that module.', 'warning');
      key = Auth.firstAllowed();
    }
    if (location.hash !== '#/' + key) history.replaceState(null, '', '#/' + key);
    this.navigate(key);
  },

  async navigate(key) {
    const mod = this.modules()[key];
    Utils.destroyCharts();
    if (this.current && this.current.destroy) this.current.destroy();
    this.current = mod;
    this.currentKey = key;
    document.body.classList.remove('sidebar-open');
    document.querySelectorAll('.sidebar-link').forEach(a => a.classList.toggle('active', a.dataset.route === key));
    const meta = Auth.MODULES.find(m => m.key === key);
    document.getElementById('page-title').textContent = mod.title || meta.label;
    document.getElementById('page-subtitle').textContent = mod.subtitle || '';
    document.getElementById('breadcrumb').innerHTML = key === 'dashboard'
      ? '<li class="breadcrumb-item active"><i class="bi bi-house-door me-1"></i>Home</li>'
      : `<li class="breadcrumb-item"><a href="#/${Auth.firstAllowed()}"><i class="bi bi-house-door me-1"></i>Home</a></li>
         <li class="breadcrumb-item active">${meta.section}</li><li class="breadcrumb-item active" aria-current="page">${meta.label}</li>`;
    const container = document.getElementById('page-content');
    container.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-primary"></div></div>';
    try {
      await mod.render(container);
    } catch (err) {
      console.error(err);
      container.innerHTML = `<div class="card">${Utils.emptyState('exclamation-octagon', 'Something went wrong', DB.friendlyError(err))}</div>`;
    }
    window.scrollTo(0, 0);
  },

  /** Called by modules after any data change, keeps all modules in sync. */
  async dataChanged() {
    await this.refreshNotifications();
  },

  /* ---------------- Notifications (with Unread / Read Tracking) ---------------- */
  lastNotifKeys: [],

  notifStorageKey() {
    const uid = (typeof Auth !== 'undefined' && Auth.user && Auth.user.id) ? Auth.user.id : 'anon';
    return `fbs_read_notifs_${uid}`;
  },

  getReadNotifs() {
    try {
      const arr = JSON.parse(localStorage.getItem(this.notifStorageKey()) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  },

  saveReadNotifs(set) {
    try {
      localStorage.setItem(this.notifStorageKey(), JSON.stringify([...set]));
    } catch (_) {}
  },

  markNotificationRead(key) {
    if (!key) return;
    const set = this.getReadNotifs();
    if (!set.has(key)) {
      set.add(key);
      this.saveReadNotifs(set);
    }
    this.refreshNotifications();
  },

  markAllNotificationsRead() {
    const set = this.getReadNotifs();
    (this.lastNotifKeys || []).forEach(k => set.add(k));
    this.saveReadNotifs(set);
    this.refreshNotifications();
  },

  /** Marks post-discard stock alerts for an ingredient as seen so discarding expired stock clears red badges cleanly. */
  acknowledgeAlertsForProduct(productId, types = ['out', 'low']) {
    if (!productId) return;
    const set = this.getReadNotifs();
    types.forEach(t => set.add(`${t}:${productId}`));
    this.saveReadNotifs(set);
  },

  /** Marks active notification keys matching any given prefix (e.g. 'out:', 'exp:') as read. */
  acknowledgeAlertsByPrefix(prefixes = []) {
    if (!prefixes.length) return;
    const set = this.getReadNotifs();
    let changed = false;
    (this.lastNotifKeys || []).forEach(k => {
      if (prefixes.some(pref => k.startsWith(pref)) && !set.has(k)) {
        set.add(k);
        changed = true;
      }
    });
    if (changed) {
      this.saveReadNotifs(set);
      this.refreshNotifications();
    }
  },

  async refreshNotifications() {
    try {
      const allActive = (await DB.getAll('products')).filter(p => p.status === 'active');
      const ingredients = allActive.filter(p => p.isIngredient || String(p.id || '').startsWith('ING-'));
      const out = ingredients.filter(p => Utils.stockStatus(p).key === 'out');
      const low = ingredients.filter(p => Utils.stockStatus(p).key === 'low');
      const items = [];
      const showExpiry = Auth.can('inventory') && Prefs.get('expiryAlerts') !== false;
      const showLow = Auth.can('inventory') && Prefs.get('lowStockAlerts') !== false;
      const coveredByExpiredAlert = new Set();

      if (showExpiry) {
        ingredients.forEach(p => {
          const sum = Utils.productShelfSummary(p);
          if (sum.expiredQty > 0) {
            if (sum.sellableQty <= 0) coveredByExpiredAlert.add(p.id);
            items.push({
              key: `exp:${p.id}:${sum.expiredQty}`,
              critical: true,
              icon: 'calendar-x', tone: 'red', invTab: 'expiring', prodName: p.name,
              title: sum.sellableQty <= 0
                ? `${p.name}: ${Utils.num(sum.expiredQty)} ${p.unit} expired (0 usable)`
                : `${p.name}: ${Utils.num(sum.expiredQty)} ${p.unit} expired`,
              text: 'Discard expired ingredient batch(es) in Inventory.',
              href: '#/inventory'
            });
          }
          const verySoonBatches = sum.batches.filter(b => b.status.key === 'very-soon');
          const nearBatches = sum.batches.filter(b => b.status.key === 'nearing');
          if (verySoonBatches.length) {
            const b = verySoonBatches[0];
            items.push({
              key: `vsoon:${p.id}:${b.id}`,
              critical: true,
              icon: 'hourglass-bottom', tone: 'orange', invTab: 'expiring', prodName: p.name,
              title: `${p.name} expiring very soon (${b.status.daysText})`,
              text: `${Utils.num(sum.expiringVerySoonQty)} ${p.unit} across ${verySoonBatches.length} batch(es) · Exp ${Utils.fmtDate(b.expirationDate)}`,
              href: '#/inventory'
            });
          } else if (nearBatches.length) {
            const b = nearBatches[0];
            items.push({
              key: `near:${p.id}:${b.id}`,
              critical: false,
              icon: 'hourglass-split', tone: 'amber', invTab: 'expiring', prodName: p.name,
              title: `${p.name} nearing expiration (${b.status.daysText})`,
              text: `${Utils.num(sum.nearingQty)} ${p.unit} · Exp ${Utils.fmtDate(b.expirationDate)}`,
              href: '#/inventory'
            });
          }
        });
      }

      if (showLow) {
        out.forEach(p => {
          if (coveredByExpiredAlert.has(p.id)) return;
          items.push({
            key: `out:${p.id}`,
            critical: true,
            icon: 'x-octagon', tone: 'red', invTab: 'stock', prodName: p.name,
            title: `${p.name} is out of stock (0 ${p.unit})`,
            text: Number(p.stock) > 0 ? 'All remaining stock is expired — discard and restock.' : 'Restock this ingredient from an assigned supplier.',
            href: '#/inventory'
          });
        });
        low.forEach(p => items.push({
          key: `low:${p.id}`,
          critical: false,
          icon: 'exclamation-triangle', tone: 'amber', invTab: 'stock', prodName: p.name,
          title: `${p.name} is low on usable stock`,
          text: `${Utils.num(Utils.sellableStock(p))} ${p.unit} usable left (reorder at ${p.reorderLevel})`,
          href: '#/inventory'
        }));
      }

      const activeKeys = new Set(items.map(n => n.key));
      this.lastNotifKeys = [...activeKeys];
      const readSet = this.getReadNotifs();
      // Prune resolved alerts so if an ingredient runs low/out again in the future, it alerts as unread
      let pruned = false;
      for (const k of readSet) {
        if (!activeKeys.has(k)) { readSet.delete(k); pruned = true; }
      }
      if (pruned) this.saveReadNotifs(readSet);

      const unreadItems = items.filter(n => !readSet.has(n.key));
      const unreadCount = unreadItems.length;
      const hasCriticalUnread = unreadItems.some(n => n.critical);
      const markAllBtn = document.getElementById('notif-mark-all');
      if (markAllBtn) markAllBtn.classList.toggle('d-none', unreadCount === 0);
      const notifBtn = document.getElementById('notif-btn');
      if (notifBtn) {
        notifBtn.setAttribute('aria-label', unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications');
      }

      document.getElementById('notif-list').innerHTML = items.length
        ? items.map(n => {
            const unread = !readSet.has(n.key);
            return `<a class="notif-item ${unread ? 'is-unread' : 'is-read'}" href="${n.href}" data-notif-key="${Utils.esc(n.key)}" ${n.invTab ? `data-inv-tab="${n.invTab}"` : ''} ${n.prodName ? `data-prod-name="${Utils.esc(n.prodName)}"` : ''}>
              <span class="notif-icon tone-${n.tone}" aria-hidden="true"><i class="bi bi-${n.icon}"></i></span>
              <span class="flex-grow-1 min-w-0"><span class="d-block ${unread ? 'fw-semibold' : 'fw-medium text-secondary'}">${Utils.esc(n.title)}${unread ? '<span class="visually-hidden"> (unread)</span>' : ''}</span><span class="text-muted small">${Utils.esc(n.text)}</span></span>
              ${unread ? '<span class="notif-unread-dot" aria-hidden="true"></span>' : ''}</a>`;
          }).join('')
        : Utils.emptyState('bell-slash', 'All caught up', 'No notifications right now.');
      const badge = document.getElementById('notif-count');
      badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
      badge.classList.toggle('d-none', unreadCount === 0);
      badge.classList.toggle('is-warning', unreadCount > 0 && !hasCriticalUnread);

      const navBadge = document.getElementById('nav-low-badge');
      const navCount = Auth.can('inventory') ? unreadCount : 0;
      if (navBadge) {
        navBadge.textContent = navCount > 99 ? '99+' : navCount;
        navBadge.classList.toggle('d-none', navCount === 0);
        navBadge.classList.toggle('bg-danger', navCount > 0 && hasCriticalUnread);
        navBadge.classList.toggle('bg-warning', navCount > 0 && !hasCriticalUnread);
        navBadge.classList.toggle('text-dark', navCount > 0 && !hasCriticalUnread);
        navBadge.title = navCount > 0 ? `${navCount} unread inventory alert${navCount === 1 ? '' : 's'}` : '';
      }
    } catch (e) { console.warn('Notifications failed', e); }
  },

  /* ---------------- Profile ---------------- */
  showProfile() {
    const u = Auth.user;
    const m = Utils.modal({
      title: '<i class="bi bi-person-circle me-2"></i>My Profile',
      body: `<div class="d-flex align-items-center gap-3 mb-4"><span class="avatar" style="width:56px;height:56px;font-size:1.2rem">${Utils.esc(Utils.initials(u.fullName))}</span>
          <div><div class="fw-bold fs-5">${Utils.esc(u.fullName)}</div><div class="text-muted">${Auth.roleLabel(u.role, u)} · @${Utils.esc(u.username)}</div></div></div>
        <div class="detail-grid mb-4">
          <div><div class="detail-label">User ID</div><div class="detail-value">${Utils.esc(u.id)}</div></div>
          <div><div class="detail-label">Contact</div><div class="detail-value">${Utils.esc(u.phone || '—')}</div></div>
          <div><div class="detail-label">Status</div><div class="detail-value text-capitalize">${Utils.esc(u.status)}</div></div>
        </div>
        <div class="detail-label mb-2">Module access</div>
        <div class="d-flex flex-wrap gap-1 mb-4">${Auth.MODULES.filter(x => Auth.can(x.key)).map(x => `<span class="badge badge-soft-success">${x.label}</span>`).join('')}</div>
        <form id="pw-form" novalidate><div class="detail-label mb-2">Change password</div>
          <div class="row g-2"><div class="col-sm-6"><input type="password" class="form-control" name="current" aria-label="Current password" autocomplete="current-password" placeholder="Current password"></div>
          <div class="col-sm-6"><input type="password" class="form-control" name="next" aria-label="New password" autocomplete="new-password" placeholder="New password (min. 4 chars)"></div></div>
          <button class="btn btn-soft btn-sm mt-2" type="submit"><i class="bi bi-key me-1"></i>Update Password</button></form>`
    });
    m.el.querySelector('#pw-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, d = Utils.formData(f), errors = {};
      if (d.current !== Auth.user.password) errors.current = 'Current password is incorrect.';
      if (!d.next || d.next.length < 4) errors.next = 'New password must be at least 4 characters.';
      if (!Utils.showErrors(f, errors)) return;
      try {
        const rec = await DB.get('users', Auth.user.id);
        rec.password = d.next;
        rec.updatedAt = new Date().toISOString();
        await DB.put('users', rec);
        Auth.user = rec;
        Utils.toast('Password updated.');
        m.close();
      } catch (err) { Utils.toast(DB.friendlyError(err), 'danger'); }
    });
  },

  /* ---------------- Connection Status / PWA ---------------- */
  setupNetworkStatus() {
    const el = document.getElementById('network-status');
    const update = () => {
      const online = navigator.onLine;
      el.className = `badge rounded-pill network-badge ${online ? 'online' : 'offline'}`;
      el.innerHTML = `<i class="bi bi-${online ? 'wifi' : 'wifi-off'}"></i> <span class="d-none d-sm-inline">${online ? 'Online' : 'Offline'}</span>`;
      el.title = online ? 'System online' : 'Offline mode — changes remain queued on this device.';
    };
    window.addEventListener('online', () => { update(); Utils.toast('Back online.', 'info'); });
    window.addEventListener('offline', () => { update(); Utils.toast('Connection lost — working in offline mode.', 'warning'); });
    update();
  },

  registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
      if (location.protocol === 'file:') console.info('Service Worker requires http(s)://. Serve the folder with a local web server for offline/PWA support.');
      return;
    }
    navigator.serviceWorker.register('sw.js').then(reg => {
      console.info('Service Worker registered:', reg.scope);
    }).catch(err => console.warn('Service Worker registration failed:', err));
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
