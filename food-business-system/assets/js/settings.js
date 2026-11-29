/* =========================================================
   settings.js - Business settings, preferences and CSV exports
   ========================================================= */
'use strict';

const SettingsPage = {
  title: 'Settings',
  subtitle: 'Configure business details, currency, receipt layout, alert thresholds and preferences',

  async render(el) {
    const s = App.settings;
    const p = Prefs.all();

    el.innerHTML = `
      <div class="row g-3 align-items-start">
        <!-- Business & Receipt Settings -->
        <div class="col-lg-8">
          <form id="settings-form" class="card" novalidate>
            <div class="card-header"><i class="bi bi-building me-2"></i>Business, Currency &amp; Receipt Settings</div>
            <div class="card-body"><div class="row g-3">
              <div class="col-md-8"><label class="form-label required" for="set-business-name">Business Name</label>
                <input class="form-control" id="set-business-name" name="businessName" autocomplete="organization" value="${Utils.esc(s.businessName)}" maxlength="80"></div>
              <div class="col-md-4"><label class="form-label required" for="set-currency">Currency</label>
                <select class="form-select" id="set-currency" name="currency">
                  <option value="PHP|₱" ${s.currency === 'PHP' ? 'selected' : ''}>PHP (₱) — Philippine Peso</option>
                  <option value="USD|$" ${s.currency === 'USD' ? 'selected' : ''}>USD ($) — US Dollar</option>
                </select></div>
              <div class="col-12"><label class="form-label required" for="set-address">Business Address</label>
                <input class="form-control" id="set-address" name="address" autocomplete="street-address" value="${Utils.esc(s.address)}" maxlength="160"></div>
              <div class="col-sm-6"><label class="form-label required" for="set-phone">Contact Number</label>
                <input class="form-control" id="set-phone" name="phone" autocomplete="tel" value="${Utils.esc(s.phone)}" maxlength="30"></div>
              <div class="col-sm-6"><label class="form-label" for="set-email">Email</label>
                <input type="email" class="form-control" id="set-email" name="email" autocomplete="email" value="${Utils.esc(s.email || '')}" maxlength="80"></div>

              <div class="col-sm-6"><label class="form-label required" for="set-low-stock">Default Low Stock Threshold</label>
                <input type="number" class="form-control" id="set-low-stock" name="lowStockThreshold" aria-describedby="set-low-stock-help" min="0" step="1" value="${s.lowStockThreshold ?? 10}">
                <div class="form-text" id="set-low-stock-help">Default reorder level for newly created menu products.</div></div>
              <div class="col-sm-6 d-flex align-items-center">
                <button type="button" class="btn btn-soft btn-sm mt-sm-2" id="apply-threshold">
                  <i class="bi bi-arrow-repeat me-1"></i>Apply threshold to menu products
                </button>
              </div>

              <div class="col-12"><hr class="my-1"><h2 class="h6 fw-semibold mb-0">Expiration &amp; Shelf-Life Warning Periods <span class="text-muted fw-normal small">(days before expiration)</span></h2></div>
              <div class="col-sm-4"><label class="form-label required" for="set-expiry-near">Nearing Expiration</label>
                <input type="number" class="form-control" id="set-expiry-near" name="expiryNearDays" aria-describedby="set-expiry-near-help" min="1" max="365" step="1" value="${s.expiryNearDays ?? 7}">
                <div class="form-text" id="set-expiry-near-help">Default: 7 days before expiry.</div></div>
              <div class="col-sm-4"><label class="form-label required" for="set-expiry-very-soon">Expiring Very Soon</label>
                <input type="number" class="form-control" id="set-expiry-very-soon" name="expiryVerySoonDays" aria-describedby="set-expiry-soon-help" min="1" max="365" step="1" value="${s.expiryVerySoonDays ?? 3}">
                <div class="form-text" id="set-expiry-soon-help">Default: 3 days before expiry.</div></div>
              <div class="col-sm-4"><label class="form-label required" for="set-expiry-critical">Immediate Alert</label>
                <input type="number" class="form-control" id="set-expiry-critical" name="expiryCriticalDays" aria-describedby="set-expiry-crit-help" min="0" max="365" step="1" value="${s.expiryCriticalDays ?? 1}">
                <div class="form-text" id="set-expiry-crit-help">Default: 1 day before expiry.</div></div>

              <div class="col-12"><hr class="my-1"><h2 class="h6 fw-semibold mb-0">Receipt Information</h2></div>
              <div class="col-12"><label class="form-label" for="set-receipt-header">Receipt Header Message</label>
                <input class="form-control" id="set-receipt-header" name="receiptHeader" value="${Utils.esc(s.receiptHeader || '')}" maxlength="120"></div>
              <div class="col-12"><label class="form-label" for="set-receipt-footer">Receipt Footer Message</label>
                <input class="form-control" id="set-receipt-footer" name="receiptFooter" value="${Utils.esc(s.receiptFooter || '')}" maxlength="120"></div>
              <div class="col-12">
                <label class="form-check"><input type="checkbox" class="form-check-input" name="receiptShowCashier" ${s.receiptShowCashier !== false ? 'checked' : ''}>
                  <span class="form-check-label">Show cashier name on receipt</span></label></div>

              <div class="col-12"><hr class="my-1"><h2 class="h6 fw-semibold mb-0">Application Preferences</h2></div>
              <div class="col-sm-6"><label class="form-label" for="set-page-size">Table rows per page</label>
                <select class="form-select" id="set-page-size" name="pageSize">
                  ${[5, 10, 20, 50].map(n => `<option value="${n}" ${Number(p.pageSize) === n ? 'selected' : ''}>${n} rows</option>`).join('')}
                </select></div>
              <div class="col-sm-6 d-flex flex-column justify-content-end gap-1">
                <label class="form-check"><input type="checkbox" class="form-check-input" name="showPosImages" ${p.showPosImages !== false ? 'checked' : ''}>
                  <span class="form-check-label">Show product images in POS</span></label>
                <label class="form-check"><input type="checkbox" class="form-check-input" name="autoPrintReceipt" ${p.autoPrintReceipt ? 'checked' : ''}>
                  <span class="form-check-label">Automatically open print dialog after checkout</span></label>
                <label class="form-check"><input type="checkbox" class="form-check-input" name="lowStockAlerts" ${p.lowStockAlerts !== false ? 'checked' : ''}>
                  <span class="form-check-label">Show low-stock notifications</span></label>
                <label class="form-check"><input type="checkbox" class="form-check-input" name="expiryAlerts" ${p.expiryAlerts !== false ? 'checked' : ''}>
                  <span class="form-check-label">Show expiration &amp; shelf-life notifications</span></label>
              </div>
            </div></div>
            <div class="card-footer d-flex justify-content-end">
              <button class="btn btn-primary" type="submit"><i class="bi bi-check-lg me-1"></i>Save Settings</button>
            </div>
          </form>
        </div>

        <!-- CSV Exports -->
        <div class="col-lg-4">
          <div class="card">
            <div class="card-header"><i class="bi bi-filetype-csv me-2"></i>Spreadsheet Exports (CSV)</div>
            <div class="card-body">
              <p class="small text-muted mb-3">Download records as CSV files for Excel or Google Sheets.</p>
              <div class="row g-2">
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="products"><i class="bi bi-box-seam me-1"></i>Products</button></div>
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="inventory"><i class="bi bi-clipboard-data me-1"></i>Inventory</button></div>
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="batches"><i class="bi bi-hourglass-split me-1"></i>Batches &amp; Expiry</button></div>
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="movements"><i class="bi bi-clock-history me-1"></i>Movements</button></div>
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="sales"><i class="bi bi-receipt me-1"></i>Sales</button></div>
                <div class="col-6"><button type="button" class="btn btn-light btn-sm w-100 text-start" data-csv="suppliers"><i class="bi bi-truck me-1"></i>Suppliers</button></div>
                <div class="col-12"><a class="btn btn-soft btn-sm w-100" href="#/reports"><i class="bi bi-bar-chart-line me-1"></i>Open Full Reports</a></div>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    // Settings form submit
    const form = el.querySelector('#settings-form');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const d = Utils.formData(form), errors = {};
      if (!d.businessName || d.businessName.length < 2) errors.businessName = 'Business name is required.';
      if (!d.address) errors.address = 'Business address is required.';
      if (!d.phone || !Utils.isPhone(d.phone)) errors.phone = 'Enter a valid contact number.';
      if (d.email && !Utils.isEmail(d.email)) errors.email = 'Enter a valid email address.';
      if (!Utils.isWholeNumber(d.lowStockThreshold)) errors.lowStockThreshold = 'Enter a whole number of 0 or more.';
      if (!Utils.isWholeNumber(d.expiryNearDays) || parseInt(d.expiryNearDays, 10) < 1) errors.expiryNearDays = 'Enter days (1 or more).';
      if (!Utils.isWholeNumber(d.expiryVerySoonDays) || parseInt(d.expiryVerySoonDays, 10) < 1) errors.expiryVerySoonDays = 'Enter days (1 or more).';
      if (!Utils.isWholeNumber(d.expiryCriticalDays) || parseInt(d.expiryCriticalDays, 10) < 0) errors.expiryCriticalDays = 'Enter days (0 or more).';
      if (!Utils.showErrors(form, errors)) return;

      const [currency, currencySymbol] = String(d.currency || 'PHP|₱').split('|');
      const verySoon = Math.max(1, parseInt(d.expiryVerySoonDays, 10) || 3);
      const near = Math.max(verySoon + 1, parseInt(d.expiryNearDays, 10) || 7);
      const critical = Math.min(verySoon, Math.max(0, parseInt(d.expiryCriticalDays, 10) || 1));
      const next = {
        businessName: d.businessName, address: d.address, phone: d.phone, email: d.email || '',
        currency, currencySymbol, lowStockThreshold: parseInt(d.lowStockThreshold, 10),
        expiryNearDays: near,
        expiryVerySoonDays: verySoon,
        expiryCriticalDays: critical,
        receiptHeader: d.receiptHeader || '', receiptFooter: d.receiptFooter || '',
        receiptShowCashier: !!form.receiptShowCashier.checked
      };
      try {
        await DB.setSetting('business', next);
        Prefs.setMany({
          pageSize: parseInt(d.pageSize, 10) || 10,
          showPosImages: !!form.showPosImages.checked,
          autoPrintReceipt: !!form.autoPrintReceipt.checked,
          lowStockAlerts: !!form.lowStockAlerts.checked,
          expiryAlerts: !!form.expiryAlerts.checked
        });
        await App.loadSettings();
        await App.dataChanged();
        Utils.toast('Settings saved successfully.');
      } catch (err) { Utils.toast(DB.friendlyError(err), 'danger'); }
    });

    // Apply threshold to menu products only (does not overwrite raw ingredient thresholds)
    el.querySelector('#apply-threshold').addEventListener('click', async () => {
      const val = parseInt(form.lowStockThreshold.value, 10);
      if (isNaN(val) || val < 0) { Utils.toast('Enter a valid threshold first.', 'warning'); return; }
      const ok = await Utils.confirm({
        title: 'Update reorder level on menu products',
        confirmText: 'Update Menu Products',
        message: `Set the reorder level of all existing finished menu products to <strong>${val}</strong>? (Raw ingredient reorder thresholds in Inventory will not be changed.)`
      });
      if (!ok) return;
      try {
        await DB.run(['products'], 'readwrite', async tx => {
          const ps = tx.objectStore('products');
          const all = await DB.req(ps.getAll());
          for (const p of all) {
            if (p.isIngredient || String(p.id || '').startsWith('ING-')) continue;
            p.reorderLevel = val;
            await DB.req(ps.put(p));
          }
        });
        await App.dataChanged();
        Utils.toast(`Reorder level set to ${val} for all menu products.`);
      } catch (err) { Utils.toast(DB.friendlyError(err), 'danger'); }
    });

    // CSV buttons
    el.querySelectorAll('[data-csv]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.csv;
      if (k === 'products') Products.exportCSV();
      if (k === 'inventory') Inventory.exportStockCSV();
      if (k === 'batches') Inventory.exportBatchesCSV();
      if (k === 'movements') Inventory.exportMovementsCSV();
      if (k === 'sales') Sales.exportCSV();
      if (k === 'suppliers') Suppliers.exportCSV();
    }));
  }
};
