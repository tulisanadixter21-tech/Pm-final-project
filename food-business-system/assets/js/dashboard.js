/* =========================================================
   dashboard.js - Organized Executive Overview & Modern Analytics
   Includes KPI Summary Strip, Unified Sales & Order Trend Studio,
   Center-Callout Inventory Ring, Top-Sellers & Category Mix, and
   Tabbed Operational Watchlists.
   ========================================================= */
'use strict';

const Dashboard = {
  title: 'Dashboard',
  subtitle: "Overview of today's sales, shelf-life alerts, revenue trends and kitchen stock health",
  bestSort: 'qty',
  trendMode: 'daily',
  mixMode: 'category',
  opsTab: 'recent',

  FONT_FAMILY: '"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif',

  async render(el) {
    if (typeof Prefs !== 'undefined' && typeof Prefs.syncProductImages === 'function') {
      await Prefs.syncProductImages();
    }
    const [allProducts, txns, categories] = await Promise.all([
      DB.getAll('products'),
      DB.getAll('transactions'),
      DB.getAll('categories')
    ]);
    const menuProducts = allProducts.filter(p => !p.isIngredient && !String(p.id || '').startsWith('ING-'));
    const ingredients = allProducts.filter(p => p.isIngredient || String(p.id || '').startsWith('ING-'));
    this.products = menuProducts;
    this.ingredients = ingredients;
    this.txns = Stats.completed(txns).sort((a, b) => b.date.localeCompare(a.date));
    this.allTxnsCount = txns.length;
    this.categories = categories;

    const now = new Date();
    const today = Stats.totals(Stats.between(this.txns, Utils.startOfDay(now), Utils.endOfDay(now)));
    const yesterday = Stats.totals(Stats.between(this.txns, Utils.startOfDay(Utils.addDays(now, -1)), Utils.endOfDay(Utils.addDays(now, -1))));
    const active = menuProducts.filter(p => p.status === 'active');
    const totalReadyServings = active.reduce((sum, p) => sum + Math.max(0, Number(p.stock) || 0), 0);
    const activeIngredients = ingredients.filter(p => p.status === 'active');
    const status = { in: 0, low: 0, out: 0 };
    activeIngredients.forEach(p => status[Utils.stockStatus(p).key]++);

    // Smart today vs yesterday messaging (avoids alarming -100% when today has 0 orders so far)
    const change = (today.count > 0 && yesterday.revenue > 0)
      ? ((today.revenue - yesterday.revenue) / yesterday.revenue) * 100
      : null;
    let todayPill = '';
    let todaySub = '';
    if (today.count === 0) {
      todayPill = '<span class="dash-kpi-pill neutral">0 orders today</span>';
      todaySub = yesterday.revenue > 0
        ? `Yesterday: ${Utils.money(yesterday.revenue)} (${yesterday.count} order${yesterday.count === 1 ? '' : 's'})`
        : 'Ready for counter orders';
    } else if (change !== null) {
      const up = change >= 0;
      todayPill = `<span class="dash-kpi-pill ${up ? 'up' : 'down'}"><i class="bi bi-arrow-${up ? 'up' : 'down'}-right"></i>${Math.abs(change).toFixed(1)}%</span>`;
      todaySub = `${today.count} order${today.count === 1 ? '' : 's'} today · vs ${Utils.money(yesterday.revenue)} yesterday`;
    } else {
      todayPill = `<span class="dash-kpi-pill up">${today.count} order${today.count === 1 ? '' : 's'} today</span>`;
      todaySub = `${Utils.num(today.items)} item${today.items === 1 ? '' : 's'} sold today`;
    }

    // Gather shelf-life & expiration summary across raw ingredients in Inventory
    const expBatches = [];
    let expiredUnits = 0, verySoonUnits = 0, nearingUnits = 0, safeUnits = 0;
    const ingCats = (typeof Prefs !== 'undefined' && Array.isArray(Prefs.INGREDIENT_CATEGORIES)) ? Prefs.INGREDIENT_CATEGORIES : [];
    const catMap = new Map([...categories, ...ingCats].map(c => [c.id, c.name]));
    activeIngredients.forEach(p => {
      const sum = Utils.productShelfSummary(p, now);
      expiredUnits += sum.expiredQty;
      verySoonUnits += sum.expiringVerySoonQty;
      nearingUnits += sum.nearingQty;
      safeUnits += sum.safeQty;
      sum.batches.forEach(b => {
        if (b.status.key !== 'safe') {
          expBatches.push({
            productId: p.id,
            productName: p.name,
            category: p.categoryName || catMap.get(p.categoryId) || 'Kitchen Supply',
            unit: p.unit,
            batchId: b.id,
            dateReceived: b.dateReceived,
            expirationDate: b.expirationDate,
            qty: b.qty,
            status: b.status
          });
        }
      });
    });
    expBatches.sort((a, b) => a.status.days - b.status.days || a.productName.localeCompare(b.productName));
    this.expBatches = expBatches;
    this.shelfTotals = {
      expiredUnits: Utils.roundQty(expiredUnits),
      expiringUnits: Utils.roundQty(verySoonUnits + nearingUnits),
      safeUnits: Utils.roundQty(safeUnits)
    };

    const range = Prefs.get('dashboardRange') || '7';
    const th = Utils.expiryThresholds();
    const allTimeTotals = Stats.totals(this.txns);
    const expBatchCount = expBatches.filter(b => b.status.key === 'expired').length;
    const verySoonBatchCount = expBatches.filter(b => b.status.key === 'very-soon').length;
    const nearBatchCount = expBatches.filter(b => b.status.key === 'nearing').length;
    const canSeeSales = Auth.isAdmin() || Auth.can('sales');
    const subEl = document.getElementById('page-subtitle');
    if (subEl) {
      subEl.textContent = canSeeSales
        ? "Overview of today's sales, shelf-life alerts, revenue trends and kitchen stock health"
        : 'Overview of kitchen menu servings, raw ingredient shelf-life alerts and stock levels';
    }

    const alertIssues = status.out + status.low;
    const stockHealthPill = alertIssues > 0
      ? `<span class="dash-kpi-pill ${status.out > 0 ? 'down' : 'warn'}">${status.out > 0 ? `${status.out} out` : ''}${status.out > 0 && status.low > 0 ? ' · ' : ''}${status.low > 0 ? `${status.low} low` : ''}</span>`
      : '<span class="dash-kpi-pill up">All stocked</span>';
    const stockHealthSub = expBatchCount > 0
      ? `${expBatchCount} expired batch${expBatchCount === 1 ? '' : 'es'} excluded (FEFO)`
      : 'Perishable batches tracked via FEFO';

    el.innerHTML = `
      ${Auth.can('inventory') && (expBatchCount > 0 || verySoonBatchCount > 0) && Prefs.get('expiryAlerts') !== false ? `
      <div class="dash-alert-banner ${expBatchCount > 0 ? 'is-danger' : 'is-warning'} mb-3" role="region" aria-label="Ingredient expiration alert">
        <span class="dash-alert-icon"><i class="bi bi-${expBatchCount > 0 ? 'calendar-x' : 'hourglass-bottom'}"></i></span>
        <div class="dash-alert-body">
          <span class="fw-bold me-1">Perishable Batch Alert:</span>
          ${expBatchCount > 0 ? `<span class="fw-semibold">${Utils.num(expBatchCount)} expired</span>` : ''}
          ${expBatchCount > 0 && verySoonBatchCount > 0 ? ' · ' : ''}
          ${verySoonBatchCount > 0 ? `<span class="fw-semibold">${Utils.num(verySoonBatchCount)} expiring within ${th.verySoon}d</span>` : ''}
          ${nearBatchCount > 0 ? ` · <span>${Utils.num(nearBatchCount)} nearing expiry (≤${th.near}d)</span>` : ''}
          <span class="text-muted d-none d-md-inline"> — FEFO auto-excludes expired stock from kitchen prep.</span>
        </div>
        <a href="#/inventory" class="btn btn-sm ${expBatchCount > 0 ? 'btn-danger' : 'btn-outline-dark'} dash-alert-cta" id="dash-open-expiring">
          <i class="bi bi-hourglass-split me-1"></i>Review Batches
        </a>
      </div>` : ''}

      <!-- Tier 1: Executive KPI Grid (All cards clickable) -->
      <div class="dash-kpi-grid mb-3">
        ${canSeeSales ? `
          <a href="#/sales" class="dash-kpi-link text-decoration-none text-reset">
            <article class="card dash-kpi-card h-100">
              <div class="dash-kpi-top">
                <span class="stat-label mb-0">Today's Sales</span>
                <span class="stat-icon tone-green"><i class="bi bi-cash-coin"></i></span>
              </div>
              <div class="dash-kpi-main">
                <div class="dash-kpi-value">${Utils.money(today.revenue)}</div>
                ${todayPill}
              </div>
              <div class="stat-sub mt-auto d-flex align-items-center justify-content-between gap-2">
                <span>${Utils.esc(todaySub)}</span>
                <i class="bi bi-arrow-right-short dash-kpi-arrow" aria-hidden="true"></i>
              </div>
            </article>
          </a>

          <a href="${Auth.can('reports') ? '#/reports' : '#/sales'}" class="dash-kpi-link text-decoration-none text-reset">
            <article class="card dash-kpi-card h-100">
              <div class="dash-kpi-top">
                <span class="stat-label mb-0">Cumulative Revenue</span>
                <span class="stat-icon tone-blue"><i class="bi bi-receipt"></i></span>
              </div>
              <div class="dash-kpi-main">
                <div class="dash-kpi-value">${Utils.money(allTimeTotals.revenue)}</div>
                <span class="dash-kpi-pill info">${Utils.num(this.txns.length)} order${this.txns.length === 1 ? '' : 's'}</span>
              </div>
              <div class="stat-sub mt-auto d-flex align-items-center justify-content-between gap-2">
                <span>Avg ${Utils.money(allTimeTotals.avgOrder)}/order · Est. profit ${Utils.money(allTimeTotals.profit)}</span>
                <i class="bi bi-arrow-right-short dash-kpi-arrow" aria-hidden="true"></i>
              </div>
            </article>
          </a>
        ` : ''}

        ${Auth.can('products') ? `<a href="#/products" class="dash-kpi-link text-decoration-none text-reset">` : '<div class="d-block">'}
          <article class="card dash-kpi-card h-100">
            <div class="dash-kpi-top">
              <span class="stat-label mb-0">Menu Catalog</span>
              <span class="stat-icon tone-purple"><i class="bi bi-box-seam"></i></span>
            </div>
            <div class="dash-kpi-main">
              <div class="dash-kpi-value">${Utils.num(active.length)} <span class="dash-kpi-unit">/ ${Utils.num(menuProducts.length)} active</span></div>
              <span class="dash-kpi-pill neutral">${Utils.num(totalReadyServings)} servings</span>
            </div>
            <div class="stat-sub mt-auto d-flex align-items-center justify-content-between gap-2">
              <span>Prepared menu servings available for POS</span>
              ${Auth.can('products') ? '<i class="bi bi-arrow-right-short dash-kpi-arrow" aria-hidden="true"></i>' : ''}
            </div>
          </article>
        ${Auth.can('products') ? `</a>` : '</div>'}

        ${Auth.can('inventory') ? `<a href="#/inventory" class="dash-kpi-link text-decoration-none text-reset" id="dash-kpi-inventory">` : '<div class="d-block">'}
          <article class="card dash-kpi-card h-100">
            <div class="dash-kpi-top">
              <span class="stat-label mb-0">Ingredient Stock Health</span>
              <span class="stat-icon ${status.out > 0 ? 'tone-red' : status.low > 0 ? 'tone-amber' : 'tone-teal'}"><i class="bi bi-${status.out > 0 ? 'exclamation-octagon' : status.low > 0 ? 'exclamation-triangle' : 'check2-circle'}"></i></span>
            </div>
            <div class="dash-kpi-main">
              <div class="dash-kpi-value">${Utils.num(status.in)} <span class="dash-kpi-unit">/ ${Utils.num(activeIngredients.length)} healthy</span></div>
              ${stockHealthPill}
            </div>
            <div class="stat-sub mt-auto d-flex align-items-center justify-content-between gap-2">
              <span>${Utils.esc(stockHealthSub)}</span>
              ${Auth.can('inventory') ? '<i class="bi bi-arrow-right-short dash-kpi-arrow" aria-hidden="true"></i>' : ''}
            </div>
          </article>
        ${Auth.can('inventory') ? `</a>` : '</div>'}
      </div>

      ${canSeeSales ? `
      <!-- Tier 2: Sales Performance Studio + Inventory Health Ring -->
      <div class="row g-3 mb-3">
        <div class="col-xl-8">
          <div class="card h-100 dash-studio-card">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h2 class="card-title-sm mb-0"><i class="bi bi-graph-up-arrow text-primary me-1"></i>Sales &amp; Order Performance</h2>
                <div class="cell-sub mt-1" id="dash-range-label"></div>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-2">
                <select class="form-select form-select-sm" id="dash-range" aria-label="Sales analysis period" style="width:auto">
                  <option value="7">Last 7 days</option>
                  <option value="14">Last 14 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="month">This month</option>
                  <option value="custom">Custom range</option>
                </select>
                <div class="d-flex gap-1 align-items-center ${range === 'custom' ? '' : 'd-none'}" id="dash-custom">
                  <input type="date" class="form-control form-control-sm" id="dash-from" aria-label="Custom start date">
                  <span class="small text-muted">–</span>
                  <input type="date" class="form-control form-control-sm" id="dash-to" aria-label="Custom end date">
                </div>
                <div class="btn-group btn-group-sm" id="dash-trend-mode" role="group" aria-label="Trend granularity">
                  <button type="button" class="btn ${this.trendMode === 'daily' ? 'btn-primary' : 'btn-light'}" data-tmode="daily">Daily</button>
                  <button type="button" class="btn ${this.trendMode === 'weekly' ? 'btn-primary' : 'btn-light'}" data-tmode="weekly">Weekly</button>
                  <button type="button" class="btn ${this.trendMode === 'monthly' ? 'btn-primary' : 'btn-light'}" data-tmode="monthly">Monthly</button>
                </div>
              </div>
            </div>

            <div class="dash-metric-ribbon" id="dash-trend-summary"></div>

            <div class="card-body pt-3 d-flex flex-column">
              <div class="chart-box dash-main-chart flex-grow-1"><canvas id="chart-daily"></canvas></div>
              <div class="mt-3 pt-2 border-top small d-flex flex-wrap justify-content-between gap-2 align-items-center" id="dash-peak-insights"></div>
            </div>
          </div>
        </div>

        <div class="col-xl-4">
          <div class="card h-100 d-flex flex-column">
            <div class="card-header d-flex justify-content-between align-items-center">
              <h2 class="card-title-sm mb-0"><i class="bi bi-pie-chart text-primary me-1"></i>Inventory Breakdown</h2>
              ${Auth.can('inventory') ? '<a href="#/inventory" class="btn btn-sm btn-soft" id="dash-btn-inventory">Inventory</a>' : ''}
            </div>
            <div class="card-body d-flex flex-column justify-content-between">
              <div class="chart-box dash-donut-box" id="inv-chart-box"><canvas id="chart-inventory"></canvas></div>
              <div id="inv-legend-box" class="mt-3"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Tier 3: Top-Selling Menu Items + Category / Hourly Mix -->
      <div class="row g-3 mb-3">
        <div class="col-xl-7">
          <div class="card h-100 dash-best-card">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h2 class="card-title-sm mb-0"><i class="bi bi-trophy text-warning me-1"></i>Top-Selling Menu Items</h2>
                <div class="cell-sub" id="best-sort-label">Ranked by quantity sold in selected period</div>
              </div>
              <div class="d-flex align-items-center gap-2">
                <div class="btn-group btn-group-sm" id="dash-best-sort" role="group" aria-label="Rank best-sellers">
                  <button type="button" class="btn ${this.bestSort === 'qty' ? 'btn-primary' : 'btn-light'}" data-bsort="qty">By Qty</button>
                  <button type="button" class="btn ${this.bestSort === 'revenue' ? 'btn-primary' : 'btn-light'}" data-bsort="revenue">By Revenue</button>
                </div>
                ${Auth.can('reports') ? '<a href="#/reports" class="btn btn-sm btn-soft">Full Report</a>' : ''}
              </div>
            </div>
            <div class="card-body">
              <div class="dash-best-split" id="best-split-wrap">
                <div id="best-chart-body"><div class="chart-box sm"><canvas id="chart-best"></canvas></div></div>
                <div id="best-leaderboard" class="dash-leaderboard"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-xl-5">
          <div class="card h-100">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h2 class="card-title-sm mb-0"><i class="bi bi-bar-chart-steps text-primary me-1"></i><span id="mix-card-title">${this.mixMode === 'hourly' ? 'Hourly Order Activity' : 'Revenue by Category'}</span></h2>
                <div class="cell-sub" id="mix-card-sub">Distribution in selected period</div>
              </div>
              <div class="btn-group btn-group-sm" id="dash-mix-mode" role="group" aria-label="Secondary chart view">
                <button type="button" class="btn ${this.mixMode === 'category' ? 'btn-primary' : 'btn-light'}" data-mmode="category">Categories</button>
                <button type="button" class="btn ${this.mixMode === 'hourly' ? 'btn-primary' : 'btn-light'}" data-mmode="hourly">Hourly</button>
              </div>
            </div>
            <div class="card-body" id="mix-chart-body">
              <div class="chart-box sm"><canvas id="chart-mix"></canvas></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Tier 4: Perishable Batch Watchlist + Tabbed Operational Activity -->
      <div class="row g-3">
        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <h2 class="card-title-sm mb-0"><i class="bi bi-hourglass-split text-warning me-1"></i>Shelf-Life &amp; Expiry Watchlist</h2>
              <div class="d-flex flex-wrap gap-1 align-items-center">
                ${this.expiryHeaderBadges(expBatchCount, verySoonBatchCount, nearBatchCount)}
                ${Auth.can('inventory') ? '<a href="#/inventory" class="btn btn-sm btn-soft ms-1" id="dash-manage-expiry">Batches</a>' : ''}
              </div>
            </div>
            <div class="table-wrap">
              <table class="table table-sm table-hover">
                <thead><tr><th>Ingredient &amp; Batch</th><th>Expiration</th><th class="text-end">Qty</th><th>Status</th></tr></thead>
                <tbody>${this.expirationRows(expBatches)}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div class="btn-group btn-group-sm" id="dash-ops-tabs" role="group" aria-label="Operational activity views">
                <button type="button" class="btn ${this.opsTab === 'recent' ? 'btn-primary' : 'btn-light'}" data-otab="recent">Recent Sales</button>
                <button type="button" class="btn ${this.opsTab === 'slow' ? 'btn-primary' : 'btn-light'}" data-otab="slow">Slow Movers</button>
                <button type="button" class="btn ${this.opsTab === 'low' ? 'btn-primary' : 'btn-light'}" data-otab="low">Low Stock (${status.low + status.out})</button>
              </div>
              <div id="dash-ops-action"></div>
            </div>
            <div class="table-wrap" id="dash-ops-body"></div>
          </div>
        </div>
      </div>` : `
      <!-- Kitchen & Inventory Overview (Staff without Sales Access) -->
      <div class="row g-3 mb-3">
        <div class="col-xl-4">
          <div class="card h-100">
            <div class="card-header"><h2 class="card-title-sm mb-0">Inventory Breakdown</h2></div>
            <div class="card-body">
              <div class="chart-box dash-donut-box" id="inv-chart-box"><canvas id="chart-inventory"></canvas></div>
              <div id="inv-legend-box" class="mt-3"></div>
            </div>
          </div>
        </div>
        <div class="col-xl-8">
          <div class="card h-100">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <h2 class="card-title-sm mb-0"><i class="bi bi-hourglass-split text-warning me-1"></i>Shelf-Life &amp; Expiry Watchlist</h2>
              <div class="d-flex flex-wrap gap-1 align-items-center">
                ${this.expiryHeaderBadges(expBatchCount, verySoonBatchCount, nearBatchCount)}
                ${Auth.can('inventory') ? '<a href="#/inventory" class="btn btn-sm btn-soft ms-1" id="dash-manage-expiry">Batches</a>' : ''}
              </div>
            </div>
            <div class="table-wrap">
              <table class="table table-sm table-hover">
                <thead><tr><th>Ingredient &amp; Batch</th><th>Expiration</th><th class="text-end">Qty</th><th>Status</th></tr></thead>
                <tbody>${this.expirationRows(expBatches)}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-xl-6"><div class="card h-100"><div class="card-header d-flex justify-content-between align-items-center"><h2 class="card-title-sm mb-0">Low / Out-of-Stock Ingredients</h2>
            ${Auth.can('inventory') ? '<a href="#/inventory" class="btn btn-sm btn-soft" data-inv-filter="low-out">Manage</a>' : ''}</div>
          <div class="table-wrap"><table class="table table-sm"><thead><tr><th>Ingredient</th><th class="text-end">Usable</th><th class="text-end">Reorder</th><th>Status</th></tr></thead>
          <tbody>${this.lowRows()}</tbody></table></div></div></div>
        <div class="col-xl-6"><div class="card h-100"><div class="card-header d-flex justify-content-between align-items-center"><h2 class="card-title-sm mb-0">Menu Servings Status</h2>
            ${Auth.can('products') ? '<a href="#/products" class="btn btn-sm btn-soft">Make Servings</a>' : ''}</div>
          <div class="table-wrap"><table class="table table-sm"><thead><tr><th>Menu Item</th><th class="text-end">Available</th><th class="text-end">Reorder</th><th>Status</th></tr></thead>
          <tbody>${this.menuPrepRows(catMap)}</tbody></table></div></div></div>
      </div>`}`;

    const openExp = el.querySelector('#dash-open-expiring');
    if (openExp) openExp.addEventListener('click', () => { Inventory.bstate = { search: '', filter: 'attention', page: 1 }; Inventory.view = 'expiring'; });
    const manageExp = el.querySelector('#dash-manage-expiry');
    if (manageExp) manageExp.addEventListener('click', () => { Inventory.bstate = { search: '', filter: 'attention', page: 1 }; Inventory.view = 'expiring'; });
    el.querySelectorAll('#dash-kpi-inventory, #dash-btn-inventory').forEach(link => link.addEventListener('click', () => {
      Inventory.view = 'stock';
      Inventory.state = Object.assign(Inventory.state, { search: '', category: '', status: '', expiry: '', page: 1 });
    }));
    el.addEventListener('click', e => {
      const fLink = e.target.closest('[data-inv-filter]');
      if (fLink) {
        Inventory.view = 'stock';
        Inventory.state = Object.assign(Inventory.state, { search: '', category: '', status: fLink.dataset.invFilter, expiry: '', page: 1 });
      }
      const expLink = e.target.closest('[data-inv-tab="expiring"]');
      if (expLink) {
        Inventory.view = 'expiring';
        Inventory.bstate = { search: '', filter: 'attention', page: 1 };
      }
    });

    if (canSeeSales) {
      const sel = el.querySelector('#dash-range');
      sel.value = range;
      const from = el.querySelector('#dash-from'), to = el.querySelector('#dash-to');
      to.value = Utils.dateKey(now);
      from.value = Utils.dateKey(Utils.addDays(now, -13));
      sel.addEventListener('change', () => {
        Prefs.set('dashboardRange', sel.value);
        el.querySelector('#dash-custom').classList.toggle('d-none', sel.value !== 'custom');
        this.renderRangeCharts();
      });
      [from, to].forEach(i => i.addEventListener('change', () => this.renderRangeCharts()));

      el.querySelector('#dash-trend-mode').addEventListener('click', e => {
        const b = e.target.closest('[data-tmode]');
        if (!b) return;
        this.trendMode = b.dataset.tmode;
        el.querySelectorAll('#dash-trend-mode .btn').forEach(x => {
          x.classList.toggle('btn-primary', x === b);
          x.classList.toggle('btn-light', x !== b);
        });
        this.renderRangeCharts();
      });

      el.querySelector('#dash-best-sort').addEventListener('click', e => {
        const b = e.target.closest('[data-bsort]');
        if (!b) return;
        this.bestSort = b.dataset.bsort;
        el.querySelectorAll('#dash-best-sort .btn').forEach(x => {
          x.classList.toggle('btn-primary', x === b);
          x.classList.toggle('btn-light', x !== b);
        });
        this.renderRangeCharts();
      });

      el.querySelector('#dash-mix-mode').addEventListener('click', e => {
        const b = e.target.closest('[data-mmode]');
        if (!b) return;
        this.mixMode = b.dataset.mmode;
        el.querySelectorAll('#dash-mix-mode .btn').forEach(x => {
          x.classList.toggle('btn-primary', x === b);
          x.classList.toggle('btn-light', x !== b);
        });
        const [rFrom, rTo] = this.getRange();
        this.renderMixChart(Stats.between(this.txns, rFrom, rTo));
      });

      el.querySelector('#dash-ops-tabs').addEventListener('click', e => {
        const b = e.target.closest('[data-otab]');
        if (!b) return;
        this.opsTab = b.dataset.otab;
        el.querySelectorAll('#dash-ops-tabs .btn').forEach(x => {
          x.classList.toggle('btn-primary', x === b);
          x.classList.toggle('btn-light', x !== b);
        });
        const [rFrom, rTo] = this.getRange();
        this.renderOpsPanel(Stats.between(this.txns, rFrom, rTo));
      });
    }

    this.renderInventoryRing(status);
    if (canSeeSales) this.renderRangeCharts();
  },

  /* ---------- Modern Chart Styling Helpers ---------- */
  tooltipTheme(extraCallbacks = {}) {
    return {
      backgroundColor: 'rgba(15, 23, 42, 0.94)',
      titleColor: '#f8fafc',
      bodyColor: '#e2e8f0',
      borderColor: 'rgba(255, 255, 255, 0.12)',
      borderWidth: 1,
      cornerRadius: 10,
      padding: { top: 10, right: 13, bottom: 10, left: 13 },
      boxPadding: 5,
      usePointStyle: true,
      titleFont: { family: this.FONT_FAMILY, size: 12, weight: '700' },
      bodyFont: { family: this.FONT_FAMILY, size: 12, weight: '500' },
      callbacks: extraCallbacks
    };
  },

  verticalGradient(context, topColor, bottomColor) {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return topColor;
    const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    return g;
  },

  horizontalGradient(context, leftColor, rightColor) {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return rightColor;
    const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
    g.addColorStop(0, leftColor);
    g.addColorStop(1, rightColor);
    return g;
  },

  /* ---------- Inventory Ring + Accessible Breakdown ---------- */
  renderInventoryRing(status) {
    const total = status.in + status.low + status.out;
    const box = document.getElementById('inv-chart-box');
    const legendBox = document.getElementById('inv-legend-box');
    if (!box) return;

    if (!total) {
      box.innerHTML = Utils.emptyState('box', 'No active ingredients', 'Add raw ingredients to view stock distribution.');
      if (legendBox) legendBox.innerHTML = '';
      return;
    }

    const existing = Chart.getChart('chart-inventory');
    if (existing) existing.destroy();

    const centerCalloutPlugin = {
      id: 'dashCenterCallout',
      afterDraw(chart) {
        const meta = chart.getDatasetMeta(0);
        if (!meta || !meta.data || !meta.data.length) return;
        const { ctx } = chart;
        const x = meta.data[0].x;
        const y = meta.data[0].y;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 24px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
        ctx.fillText(String(total), x, y - 7);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 10px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
        ctx.fillText('INGREDIENTS', x, y + 13);
        ctx.restore();
      }
    };

    Utils.chart(document.getElementById('chart-inventory'), {
      type: 'doughnut',
      data: {
        labels: ['Healthy Stock', 'Low Stock', 'Out / Expired'],
        datasets: [{
          data: [status.in, status.low, status.out],
          backgroundColor: ['#16a34a', '#f59e0b', '#ef4444'],
          hoverBackgroundColor: ['#15803d', '#d97706', '#dc2626'],
          borderWidth: 0,
          borderRadius: 6,
          spacing: total > 1 ? 3 : 0,
          hoverOffset: 5
        }]
      },
      plugins: [centerCalloutPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '74%',
        plugins: {
          legend: { display: false },
          tooltip: this.tooltipTheme({
            label: c => {
              const pct = total > 0 ? ((c.parsed / total) * 100).toFixed(0) : 0;
              return ` ${c.label}: ${c.parsed} item${c.parsed === 1 ? '' : 's'} (${pct}%)`;
            }
          })
        }
      }
    });

    if (legendBox) {
      const pct = v => total > 0 ? Math.round((v / total) * 100) : 0;
      const sh = this.shelfTotals || { safeUnits: 0, expiringUnits: 0, expiredUnits: 0 };
      const unitSum = sh.safeUnits + sh.expiringUnits + sh.expiredUnits;
      const uPct = v => unitSum > 0 ? Math.max(0, Math.min(100, (v / unitSum) * 100)) : 0;
      const canInv = Auth.can('inventory');
      const rowTagOpen = stKey => canInv ? `<a href="#/inventory" class="dash-ring-row dash-ring-link" data-inv-filter="${stKey}">` : '<div class="dash-ring-row">';
      const rowTagClose = canInv ? '</a>' : '</div>';

      legendBox.innerHTML = `
        <div class="dash-ring-legend">
          ${rowTagOpen('in')}
            <span class="dash-dot" style="background:#16a34a"></span>
            <span class="dash-ring-label">Healthy Stock</span>
            <span class="dash-ring-val">${status.in} <span class="text-muted fw-normal">(${pct(status.in)}%)</span></span>
          ${rowTagClose}
          ${rowTagOpen('low')}
            <span class="dash-dot" style="background:#f59e0b"></span>
            <span class="dash-ring-label">Low Stock</span>
            <span class="dash-ring-val">${status.low} <span class="text-muted fw-normal">(${pct(status.low)}%)</span></span>
          ${rowTagClose}
          ${rowTagOpen('out')}
            <span class="dash-dot" style="background:#ef4444"></span>
            <span class="dash-ring-label">Out / Expired</span>
            <span class="dash-ring-val">${status.out} <span class="text-muted fw-normal">(${pct(status.out)}%)</span></span>
          ${rowTagClose}
        </div>
        <div class="pt-2 mt-2 border-top">
          ${canInv ? '<a href="#/inventory" class="dash-ring-link d-block" data-inv-tab="expiring">' : '<div>'}
            <div class="d-flex justify-content-between small mb-1">
              <span class="text-muted fw-semibold">Batch Shelf-Life Units</span>
              <span class="text-muted">${Utils.num(sh.safeUnits)} safe · ${Utils.num(sh.expiringUnits)} soon · ${Utils.num(sh.expiredUnits)} exp</span>
            </div>
            <div class="dash-stacked-bar" role="img" aria-label="Batch shelf-life breakdown: ${Utils.num(sh.safeUnits)} safe, ${Utils.num(sh.expiringUnits)} expiring soon, ${Utils.num(sh.expiredUnits)} expired">
              ${unitSum > 0 ? `
                <span style="width:${uPct(sh.safeUnits)}%;background:#16a34a"></span>
                <span style="width:${uPct(sh.expiringUnits)}%;background:#f59e0b"></span>
                <span style="width:${uPct(sh.expiredUnits)}%;background:#ef4444"></span>
              ` : '<span style="width:100%;background:#e2e8e5"></span>'}
            </div>
          ${canInv ? '</a>' : '</div>'}
        </div>`;

      if (canInv) {
        legendBox.querySelectorAll('[data-inv-filter]').forEach(link => link.addEventListener('click', () => {
          Inventory.view = 'stock';
          Inventory.state.status = link.dataset.invFilter;
          Inventory.state.page = 1;
        }));
        const expLink = legendBox.querySelector('[data-inv-tab="expiring"]');
        if (expLink) expLink.addEventListener('click', () => {
          Inventory.view = 'expiring';
          Inventory.bstate.filter = 'attention';
        });
      }
    }
  },

  /* ---------- Range & Trend Studio ---------- */
  getRange() {
    const now = new Date();
    const sel = document.getElementById('dash-range');
    const v = sel ? sel.value : '7';
    if (v === 'month') return [Utils.startOfMonth(now), Utils.endOfDay(now)];
    if (v === 'custom') {
      let a = Utils.parseDate(document.getElementById('dash-from').value) || Utils.addDays(now, -6);
      let b = Utils.parseDate(document.getElementById('dash-to').value) || now;
      if (a > b) [a, b] = [b, a];
      if ((b - a) / 86400000 > 366) a = Utils.addDays(b, -366);
      return [Utils.startOfDay(a), Utils.endOfDay(b)];
    }
    return [Utils.startOfDay(Utils.addDays(now, -(parseInt(v, 10) - 1))), Utils.endOfDay(now)];
  },

  deltaPill(val, fallbackText) {
    if (val === null || val === undefined || isNaN(val)) {
      return `<span class="cell-sub">${Utils.esc(fallbackText)}</span>`;
    }
    const up = val >= 0;
    return `<span class="dash-kpi-pill ${up ? 'up' : 'down'}"><i class="bi bi-arrow-${up ? 'up' : 'down'}-right"></i>${Math.abs(val).toFixed(1)}%</span> <span class="cell-sub">vs prior</span>`;
  },

  renderRangeCharts() {
    const [from, to] = this.getRange();
    const inRange = Stats.between(this.txns, from, to);
    const cmp = Stats.comparePeriods(this.txns, from, to);
    const totals = cmp.current;
    const marginPct = totals.revenue > 0 ? ((totals.profit / totals.revenue) * 100).toFixed(1) : '0.0';

    // Build meaningful buckets for Daily / Weekly / Monthly
    let buckets;
    let horizonNote = `${Utils.fmtDate(from)} – ${Utils.fmtDate(to)} (${cmp.days}d)`;
    if (this.trendMode === 'weekly') {
      buckets = cmp.days < 28 ? Stats.byWeek(this.txns, 8, to) : Stats.groupRange(inRange, from, to, 'week');
      if (cmp.days < 28) horizonNote = `Last 8 weeks ending ${Utils.fmtDate(to)} · KPI strip shows ${cmp.days}d filter`;
    } else if (this.trendMode === 'monthly') {
      buckets = cmp.days < 90 ? Stats.byMonth(this.txns, 12, to) : Stats.groupRange(inRange, from, to, 'month');
      if (cmp.days < 90) horizonNote = `Last 12 months ending ${Utils.fmtDate(to)} · KPI strip shows ${cmp.days}d filter`;
    } else {
      buckets = Stats.byDay(inRange, from, to);
    }

    const rangeLabelEl = document.getElementById('dash-range-label');
    if (rangeLabelEl) rangeLabelEl.textContent = horizonNote;

    // Metric Ribbon inside Sales Studio (zero repetitive "Insufficient prior period data" spam)
    const summaryEl = document.getElementById('dash-trend-summary');
    if (summaryEl) {
      const canCmp = cmp.sufficientForComparison;
      summaryEl.innerHTML = `
        <div class="dash-ribbon-item">
          <div class="prod-metric-label">Period Revenue</div>
          <div class="dash-ribbon-val text-primary">${Utils.money(totals.revenue)}</div>
          <div class="mt-1">${canCmp ? this.deltaPill(cmp.deltas.revenue, '') : `<span class="cell-sub">Gross ${Utils.money(totals.gross)}</span>`}</div>
        </div>
        <div class="dash-ribbon-item">
          <div class="prod-metric-label">Est. Profit</div>
          <div class="dash-ribbon-val">${Utils.money(totals.profit)}</div>
          <div class="mt-1"><span class="dash-kpi-pill ${totals.profit > 0 ? 'up' : 'neutral'}">${marginPct}% margin</span></div>
        </div>
        <div class="dash-ribbon-item">
          <div class="prod-metric-label">Completed Orders</div>
          <div class="dash-ribbon-val">${Utils.num(totals.count)}</div>
          <div class="mt-1">${canCmp ? this.deltaPill(cmp.deltas.count, '') : `<span class="cell-sub">${Utils.num(totals.items)} item${totals.items === 1 ? '' : 's'} sold</span>`}</div>
        </div>
        <div class="dash-ribbon-item">
          <div class="prod-metric-label">Avg. Order Value</div>
          <div class="dash-ribbon-val">${Utils.money(totals.avgOrder)}</div>
          <div class="mt-1">${canCmp ? this.deltaPill(cmp.deltas.avgOrder, '') : `<span class="cell-sub">${totals.discount > 0 ? Utils.money(totals.discount) + ' discounts' : 'No discounts applied'}</span>`}</div>
        </div>`;
    }

    // Peak Sales Day & Hour insights
    const peaks = Stats.peakPatterns(inRange);
    const peakEl = document.getElementById('dash-peak-insights');
    if (peakEl) {
      if (!peaks.sufficient) {
        peakEl.innerHTML = `
          <span class="text-muted"><i class="bi bi-clock-history me-1"></i><strong>Peak Activity:</strong> ${peaks.validTimestamps} completed order${peaks.validTimestamps === 1 ? '' : 's'} across ${peaks.distinctDays} active day${peaks.distinctDays === 1 ? '' : 's'} (peak day &amp; hour badges appear at 3+ orders across 2+ days).</span>`;
      } else {
        peakEl.innerHTML = `
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="badge badge-soft-success"><i class="bi bi-calendar-event me-1"></i>Peak Day: ${Utils.esc(peaks.peakDay.label)} (${Utils.money(peaks.peakDay.revenue)} · ${peaks.peakDay.count} order${peaks.peakDay.count === 1 ? '' : 's'})</span>
            <span class="badge badge-soft-info"><i class="bi bi-clock me-1"></i>Peak Hour: ${Utils.esc(peaks.peakHour.label)} (${peaks.peakHour.count} order${peaks.peakHour.count === 1 ? '' : 's'} · ${Utils.money(peaks.peakHour.revenue)})</span>
          </div>`;
      }
    }

    // Main Revenue Chart (#chart-daily) — Single clean series (no overlapping dual-axis line)
    const existingMain = Chart.getChart('chart-daily');
    if (existingMain) existingMain.destroy();

    const useAreaLine = this.trendMode === 'monthly' || buckets.length > 16;

    Utils.chart(document.getElementById('chart-daily'), {
      type: useAreaLine ? 'line' : 'bar',
      data: {
        labels: buckets.map(d => d.label),
        datasets: [
          useAreaLine ? {
            label: 'Revenue',
            data: buckets.map(d => d.revenue),
            borderColor: '#16a34a',
            borderWidth: 2.5,
            backgroundColor: ctx => this.verticalGradient(ctx, 'rgba(22, 163, 74, 0.28)', 'rgba(22, 163, 74, 0.01)'),
            fill: true,
            tension: 0.36,
            cubicInterpolationMode: 'monotone',
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#16a34a',
            pointBorderWidth: 2
          } : {
            label: 'Revenue',
            data: buckets.map(d => d.revenue),
            backgroundColor: ctx => this.verticalGradient(ctx, '#22c55e', '#15803d'),
            hoverBackgroundColor: '#16a34a',
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 38
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 8, right: 6, left: 0, bottom: 0 } },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: this.tooltipTheme({
            title: items => buckets[items[0].dataIndex]?.label || '',
            label: c => {
              const b = buckets[c.dataIndex];
              return ` Revenue: ${Utils.money(b.revenue)}`;
            },
            afterLabel: c => {
              const b = buckets[c.dataIndex];
              return ` Orders: ${Utils.num(b.count)} (${Utils.num(b.items)} item${b.items === 1 ? '' : 's'})`;
            }
          })
        },
        scales: {
          y: {
            beginAtZero: true,
            grace: '12%',
            suggestedMax: 200,
            border: { display: false, dash: [4, 4] },
            grid: { color: 'rgba(148, 163, 184, 0.18)' },
            ticks: {
              padding: 8,
              precision: 0,
              maxTicksLimit: 6,
              color: '#64748b',
              font: { family: this.FONT_FAMILY, size: 11 },
              callback: v => Utils.currencySymbol() + Utils.num(v)
            }
          },
          x: {
            border: { display: false },
            grid: { display: false },
            ticks: {
              padding: 6,
              maxRotation: 0,
              autoSkipPadding: 14,
              color: '#64748b',
              font: { family: this.FONT_FAMILY, size: 11 }
            }
          }
        }
      }
    });

    this.renderBestSellers(inRange);
    this.renderMixChart(inRange);
    this.renderOpsPanel(inRange);
  },

  /* ---------- Top-Selling Menu Items (Chart + Share Leaderboard) ---------- */
  renderBestSellers(inRange) {
    const isRev = this.bestSort === 'revenue';
    const best = Stats.productSales(inRange, this.bestSort);
    const sortLabel = document.getElementById('best-sort-label');
    if (sortLabel) sortLabel.textContent = isRev ? 'Ranked by net revenue in selected period' : 'Ranked by quantity sold in selected period';

    const existingBest = Chart.getChart('chart-best');
    if (existingBest) existingBest.destroy();

    const chartBody = document.getElementById('best-chart-body');
    const boardEl = document.getElementById('best-leaderboard');
    if (!chartBody || !boardEl) return;

    if (!best.length) {
      chartBody.innerHTML = Utils.emptyState('trophy', 'No sales in this period', 'Try selecting a wider date range.');
      boardEl.innerHTML = '';
      return;
    }

    if (!document.getElementById('chart-best')) {
      chartBody.innerHTML = '<div class="chart-box sm"><canvas id="chart-best"></canvas></div>';
    }
    const top = best.slice(0, 5);
    const barColors = ['#16a34a', '#0ea5e9', '#8b5cf6', '#f59e0b', '#14b8a6'];

    Utils.chart(document.getElementById('chart-best'), {
      type: 'bar',
      data: {
        labels: top.map(b => b.name.length > 18 ? b.name.slice(0, 17) + '…' : b.name),
        datasets: [{
          label: isRev ? 'Revenue' : 'Units Sold',
          data: top.map(b => isRev ? b.revenue : b.qty),
          backgroundColor: barColors.slice(0, top.length),
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 22,
          categoryPercentage: 0.72,
          barPercentage: 0.85
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 8 } },
        plugins: {
          legend: { display: false },
          tooltip: this.tooltipTheme({
            title: items => top[items[0].dataIndex]?.name || '',
            label: c => {
              const row = top[c.dataIndex];
              return isRev
                ? ` Revenue: ${Utils.money(row.revenue)} (${row.revenueShare.toFixed(1)}% · ${Utils.num(row.qty)} sold)`
                : ` Sold: ${Utils.num(row.qty)} (${row.qtyShare.toFixed(1)}% · ${Utils.money(row.revenue)})`;
            }
          })
        },
        scales: {
          x: {
            beginAtZero: true,
            grace: '8%',
            border: { display: false, dash: [4, 4] },
            grid: { color: 'rgba(148, 163, 184, 0.16)' },
            ticks: {
              precision: 0,
              maxTicksLimit: 5,
              color: '#64748b',
              font: { family: this.FONT_FAMILY, size: 11 },
              callback: v => isRev ? Utils.currencySymbol() + Utils.num(v) : v
            }
          },
          y: {
            border: { display: false },
            grid: { display: false },
            ticks: {
              color: '#1e293b',
              font: { family: this.FONT_FAMILY, size: 11.5, weight: '600' }
            }
          }
        }
      }
    });

    const canProd = Auth.can('products');
    boardEl.innerHTML = best.slice(0, 5).map((b, i) => {
      const share = isRev ? b.revenueShare : b.qtyShare;
      const color = barColors[i % barColors.length];
      return `
        ${canProd ? '<a href="#/products" class="dash-rank-item text-decoration-none text-reset d-block">' : '<div class="dash-rank-item">'}
          <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
            <div class="d-flex align-items-center gap-2 min-w-0">
              <span class="dash-rank-num" style="background:${color}18;color:${color}">${i + 1}</span>
              <div class="min-w-0">
                <div class="fw-semibold small text-truncate">${Utils.esc(b.name)}</div>
                <div class="cell-sub text-truncate">${Utils.esc(b.category || 'Menu')}</div>
              </div>
            </div>
            <div class="text-end flex-shrink-0">
              <div class="fw-bold small">${isRev ? Utils.money(b.revenue) : `${Utils.num(b.qty)} sold`}</div>
              <div class="cell-sub">${isRev ? `${Utils.num(b.qty)} sold` : Utils.money(b.revenue)} · ${share.toFixed(1)}%</div>
            </div>
          </div>
          <div class="dash-share-track">
            <span class="dash-share-fill" style="width:${Math.max(4, Math.min(100, share))}%;background:${color}"></span>
          </div>
        ${canProd ? '</a>' : '</div>'}`;
    }).join('');
  },

  /* ---------- Secondary Chart: Category Revenue OR Hourly Activity ---------- */
  renderMixChart(inRange) {
    const titleEl = document.getElementById('mix-card-title');
    const subEl = document.getElementById('mix-card-sub');
    const body = document.getElementById('mix-chart-body');
    if (!body) return;

    const existingMix = Chart.getChart('chart-mix');
    if (existingMix) existingMix.destroy();

    if (this.mixMode === 'hourly') {
      if (titleEl) titleEl.textContent = 'Hourly Order Activity';
      if (subEl) subEl.textContent = 'Completed orders by hour of day in selected period';
      const peaks = Stats.peakPatterns(inRange);
      const activeHours = peaks.hours.filter(h => h.hour >= 7 && h.hour <= 21 || h.count > 0);
      if (!inRange.length) {
        body.innerHTML = Utils.emptyState('clock-history', 'No hourly activity yet', 'Orders in this date range will plot by time of day.');
        return;
      }
      if (!document.getElementById('chart-mix')) body.innerHTML = '<div class="chart-box sm"><canvas id="chart-mix"></canvas></div>';
      Utils.chart(document.getElementById('chart-mix'), {
        type: 'bar',
        data: {
          labels: activeHours.map(h => h.label),
          datasets: [{
            label: 'Orders',
            data: activeHours.map(h => h.count),
            backgroundColor: ctx => this.verticalGradient(ctx, '#3b82f6', '#1d4ed8'),
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 22
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 8 } },
          plugins: {
            legend: { display: false },
            tooltip: this.tooltipTheme({
              label: c => {
                const h = activeHours[c.dataIndex];
                return ` ${h.count} order${h.count === 1 ? '' : 's'} · ${Utils.money(h.revenue)}`;
              }
            })
          },
          scales: {
            y: {
              beginAtZero: true,
              grace: '12%',
              suggestedMax: 3,
              border: { display: false, dash: [4, 4] },
              grid: { color: 'rgba(148, 163, 184, 0.16)' },
              ticks: { precision: 0, stepSize: 1, color: '#64748b', font: { family: this.FONT_FAMILY, size: 11 } }
            },
            x: {
              border: { display: false },
              grid: { display: false },
              ticks: { maxRotation: 0, autoSkipPadding: 10, color: '#64748b', font: { family: this.FONT_FAMILY, size: 10.5 } }
            }
          }
        }
      });
      return;
    }

    if (titleEl) titleEl.textContent = 'Revenue by Category';
    if (subEl) subEl.textContent = 'Net sales share across menu categories';
    const byCat = new Map();
    const catLookup = new Map((this.categories || []).map(c => [c.id, c.name]));
    const prodCatLookup = new Map((this.products || []).map(p => [p.id, catLookup.get(p.categoryId) || 'Menu']));
    inRange.forEach(t => {
      const ratio = t.subtotal > 0 ? t.total / t.subtotal : 1;
      (t.items || []).forEach(i => {
        const cat = i.category || prodCatLookup.get(i.productId) || 'Menu';
        const cur = byCat.get(cat) || { label: cat, revenue: 0, qty: 0 };
        cur.revenue = Utils.round2(cur.revenue + i.subtotal * ratio);
        cur.qty += i.qty;
        byCat.set(cat, cur);
      });
    });
    const catRows = [...byCat.values()].sort((a, b) => b.revenue - a.revenue);
    if (!catRows.length) {
      body.innerHTML = Utils.emptyState('pie-chart', 'No category sales in period', 'Category distribution appears once orders are completed.');
      return;
    }
    if (!document.getElementById('chart-mix')) body.innerHTML = '<div class="chart-box sm"><canvas id="chart-mix"></canvas></div>';
    const catColors = ['#16a34a', '#2563eb', '#8b5cf6', '#f59e0b', '#14b8a6', '#ec4899', '#f97316'];
    const totalCatRev = catRows.reduce((s, r) => s + r.revenue, 0);

    Utils.chart(document.getElementById('chart-mix'), {
      type: 'bar',
      data: {
        labels: catRows.map(c => c.label),
        datasets: [{
          label: 'Category Revenue',
          data: catRows.map(c => c.revenue),
          backgroundColor: catRows.map((_, i) => catColors[i % catColors.length]),
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 22,
          categoryPercentage: 0.72,
          barPercentage: 0.85
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 8 } },
        plugins: {
          legend: { display: false },
          tooltip: this.tooltipTheme({
            label: c => {
              const r = catRows[c.dataIndex];
              const pct = totalCatRev > 0 ? ((r.revenue / totalCatRev) * 100).toFixed(1) : '0.0';
              return ` ${Utils.money(r.revenue)} (${pct}% · ${Utils.num(r.qty)} items)`;
            }
          })
        },
        scales: {
          x: {
            beginAtZero: true,
            grace: '8%',
            border: { display: false, dash: [4, 4] },
            grid: { color: 'rgba(148, 163, 184, 0.16)' },
            ticks: {
              precision: 0,
              maxTicksLimit: 5,
              color: '#64748b',
              font: { family: this.FONT_FAMILY, size: 11 },
              callback: v => Utils.currencySymbol() + Utils.num(v)
            }
          },
          y: {
            border: { display: false },
            grid: { display: false },
            ticks: { color: '#1e293b', font: { family: this.FONT_FAMILY, size: 11.5, weight: '600' } }
          }
        }
      }
    });
  },

  /* ---------- Tabbed Operational Activity Card ---------- */
  renderOpsPanel(inRange) {
    const bodyEl = document.getElementById('dash-ops-body');
    const actEl = document.getElementById('dash-ops-action');
    if (!bodyEl || !actEl) return;

    if (this.opsTab === 'slow') {
      actEl.innerHTML = Auth.can('reports') ? '<a href="#/reports" class="btn btn-sm btn-soft">Analyze</a>' : '';
      const slow = Stats.slowMovers(this.products, inRange, this.categories).slice(0, 6);
      bodyEl.innerHTML = `
        <table class="table table-sm table-hover">
          <thead><tr><th>Menu Item</th><th class="text-end">Servings</th><th class="text-end">Sold in Period</th><th class="text-end">Tied Cost</th><th>Status</th></tr></thead>
          <tbody>${slow.length ? slow.map(s => {
            const prod = this.products.find(p => p.id === s.productId);
            return `<tr>
              <td><div class="cell-title small">${Utils.esc(s.name)}</div><div class="cell-sub">${Utils.esc(s.category)}</div></td>
              <td class="text-end">${Utils.num(s.stock)} <span class="cell-sub">${Utils.esc(s.unit)}</span></td>
              <td class="text-end">${s.qty === 0 ? '<span class="badge badge-soft-secondary">0 sold</span>' : `${Utils.num(s.qty)} (${s.txns} txn)`}</td>
              <td class="text-end small">${Utils.money(s.stockValueCost)}</td>
              <td>${prod ? Utils.stockBadge(prod) : '—'}</td>
            </tr>`;
          }).join('') : Utils.emptyRow(5, 'box', 'No active products to evaluate')}</tbody>
        </table>`;
      return;
    }

    if (this.opsTab === 'low') {
      actEl.innerHTML = Auth.can('inventory') ? '<a href="#/inventory" class="btn btn-sm btn-soft" data-inv-filter="low-out">Restock</a>' : '';
      bodyEl.innerHTML = `
        <table class="table table-sm table-hover">
          <thead><tr><th>Ingredient</th><th class="text-end">Usable</th><th class="text-end">Reorder</th><th>Status</th></tr></thead>
          <tbody>${this.lowRows()}</tbody>
        </table>`;
      return;
    }

    actEl.innerHTML = Auth.can('sales') ? '<a href="#/sales" class="btn btn-sm btn-soft">Open POS</a>' : '';
    bodyEl.innerHTML = `
      <table class="table table-sm table-hover">
        <thead><tr><th>Transaction</th><th>Date &amp; Time</th><th class="text-end">Items</th><th class="text-end">Total</th></tr></thead>
        <tbody>${this.recentRows()}</tbody>
      </table>`;
  },

  expiryHeaderBadges(expCount, verySoonCount, nearCount) {
    const parts = [];
    if (expCount > 0) parts.push(`<span class="badge badge-soft-danger" title="Expired batches">${Utils.num(expCount)} Expired</span>`);
    if (verySoonCount > 0) parts.push(`<span class="badge badge-soft-orange" title="Expiring very soon">${Utils.num(verySoonCount)} Very Soon</span>`);
    if (nearCount > 0) parts.push(`<span class="badge badge-soft-warning" title="Nearing expiration">${Utils.num(nearCount)} Nearing</span>`);
    if (!parts.length) return '<span class="badge badge-soft-success"><i class="bi bi-shield-check me-1" aria-hidden="true"></i>All Batches Safe</span>';
    return parts.join('');
  },

  expirationRows(expBatches) {
    const list = expBatches.slice(0, 6);
    if (!list.length) return Utils.emptyRow(4, 'shield-check', 'All stock is safe', 'No batches are expired or nearing expiration.');
    return list.map(b => `<tr>
      <td><div class="cell-title small">${Utils.esc(b.productName)}</div><div class="cell-sub mono">${Utils.esc(b.batchId)} · ${Utils.esc(b.category)}</div></td>
      <td class="small"><div>${Utils.fmtDate(b.expirationDate)}</div><div class="cell-sub">${Utils.esc(b.status.daysText)}</div></td>
      <td class="text-end fw-semibold">${Utils.num(b.qty)} <span class="cell-sub">${Utils.esc(b.unit)}</span></td>
      <td>${Utils.shelfBadge(b.status)}</td>
    </tr>`).join('');
  },

  recentRows() {
    const list = this.txns.slice(0, 6);
    if (!list.length) return Utils.emptyRow(4, 'receipt', 'No transactions yet', 'Completed POS orders will appear here.');
    return list.map(t => `<tr>
      <td class="mono fw-semibold">${Utils.esc(t.id)}</td>
      <td class="small">${Utils.fmtDateTime(t.date)}</td>
      <td class="text-end small">${Utils.num(t.itemCount)}</td>
      <td class="text-end fw-semibold">${Utils.money(t.total)}</td>
    </tr>`).join('');
  },

  lowRows() {
    const source = (this.ingredients && this.ingredients.length) ? this.ingredients : this.products;
    const list = source.filter(p => p.status === 'active' && Utils.stockStatus(p).key !== 'in')
      .sort((a, b) => Utils.sellableStock(a) - Utils.sellableStock(b)).slice(0, 6);
    if (!list.length) return Utils.emptyRow(4, 'check2-circle', 'Stock levels look good', 'No ingredients are at or below their reorder level.');
    return list.map(p => `<tr>
      <td><div class="cell-title small">${Utils.esc(p.name)}</div><div class="cell-sub">${Utils.esc(p.id)}</div></td>
      <td class="text-end">${Utils.num(Utils.sellableStock(p))} <span class="cell-sub">${Utils.esc(p.unit)}</span></td>
      <td class="text-end">${p.reorderLevel}</td>
      <td>${Utils.stockBadge(p)}</td>
    </tr>`).join('');
  },

  menuPrepRows(catMap) {
    const list = (this.products || []).filter(p => p.status === 'active')
      .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0) || a.name.localeCompare(b.name)).slice(0, 6);
    if (!list.length) return Utils.emptyRow(4, 'box-seam', 'No active menu items', 'Active menu products will appear here.');
    return list.map(p => `<tr>
      <td><div class="cell-title small">${Utils.esc(p.name)}</div><div class="cell-sub">${Utils.esc((catMap && catMap.get(p.categoryId)) || p.id)}</div></td>
      <td class="text-end fw-semibold">${Utils.num(p.stock)} <span class="cell-sub">${Utils.esc(p.unit)}</span></td>
      <td class="text-end">${p.reorderLevel}</td>
      <td>${Utils.stockBadge(p)}</td>
    </tr>`).join('');
  }
};
