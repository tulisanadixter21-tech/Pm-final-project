/* =========================================================
   suppliers.js - Supplier Management & Supplied Products
   ========================================================= */
'use strict';

const Suppliers = {
  title: 'Suppliers',
  subtitle: 'Manage raw-ingredient suppliers, assigned ingredients and restock logs',
  state: { search: '', status: '', product: '', page: 1 },
  suppliers: [],
  products: [],
  movements: [],

  async render(el) {
    const isAdmin = Auth.isAdmin();
    const canEditSup = isAdmin || Auth.can('suppliers');
    const subEl = document.getElementById('page-subtitle');
    if (subEl) {
      subEl.textContent = 'Manage raw-ingredient suppliers, assigned ingredients and restock logs';
    }
    el.innerHTML = `
      <div class="card">
        <div class="card-body border-bottom"><div class="toolbar">
          <div class="search-box"><i class="bi bi-search"></i>
            <input type="search" class="form-control" id="sup-search" aria-label="Search suppliers" placeholder="Search supplier, contact person or address…" value="${Utils.esc(this.state.search)}"></div>
          <select class="form-select" id="sup-status" aria-label="Filter by supplier status"><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
          <select class="form-select" id="sup-prod" aria-label="Filter by supplied ingredient"><option value="">All supplied ingredients</option></select>
          <div class="ms-auto d-flex gap-2">
            ${isAdmin ? '<button class="btn btn-light" id="sup-export"><i class="bi bi-filetype-csv me-1"></i>Export CSV</button>' : ''}
            ${canEditSup ? '<button class="btn btn-primary" id="sup-add"><i class="bi bi-plus-lg me-1"></i>Add Supplier</button>' : ''}
          </div>
        </div></div>
        <div class="table-wrap"><table class="table table-hover"><thead><tr>
          <th>Supplier ID</th><th>Supplier Name</th><th>Contact Person</th><th>Contact Number</th>
          <th>Email</th><th>Ingredients Supplied</th><th>Status</th><th class="text-end">Actions</th>
        </tr></thead><tbody id="sup-tbody"></tbody></table></div>
        <div id="sup-pager"></div>
      </div>`;
    const s = this.state;
    el.querySelector('#sup-status').value = s.status;
    el.querySelector('#sup-search').addEventListener('input', Utils.debounce(e => { s.search = e.target.value.trim(); s.page = 1; this.renderTable(); }));
    el.querySelector('#sup-status').addEventListener('change', e => { s.status = e.target.value; s.page = 1; this.renderTable(); });
    el.querySelector('#sup-prod').addEventListener('change', e => { s.product = e.target.value; s.page = 1; this.renderTable(); });
    const addBtn = el.querySelector('#sup-add');
    if (addBtn) addBtn.addEventListener('click', () => this.openForm());
    const expBtn = el.querySelector('#sup-export');
    if (expBtn) expBtn.addEventListener('click', () => this.exportCSV(this.filtered()));
    Utils.bindPager(el.querySelector('#sup-pager'), p => { s.page = p; this.renderTable(); });
    el.querySelector('#sup-tbody').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const sup = this.suppliers.find(x => x.id === b.dataset.id);
      if (!sup) return;
      if (b.dataset.act === 'view') this.view(sup);
      if (b.dataset.act === 'edit') this.openForm(sup);
      if (b.dataset.act === 'delete') this.remove(sup);
    });
    await this.load();
  },

  async load() {
    const [sups, allProds, moves] = await Promise.all([DB.getAll('suppliers'), DB.getAll('products'), DB.getAll('movements')]);
    this.suppliers = sups.sort((a, b) => a.name.localeCompare(b.name));
    // Suppliers can ONLY supply raw ingredients (never finished menu products)
    this.products = allProds
      .filter(p => p.isIngredient || String(p.id || '').startsWith('ING-'))
      .sort((a, b) => a.name.localeCompare(b.name));
    this.movements = moves.sort((a, b) => b.date.localeCompare(a.date));
    const sel = document.getElementById('sup-prod');
    if (sel) {
      sel.innerHTML = '<option value="">All supplied ingredients</option>' +
        this.products.map(p => `<option value="${p.id}">${Utils.esc(p.name)}</option>`).join('');
      sel.value = this.state.product;
    }
    this.renderTable();
  },

  supplierLogs(supplier) {
    return (this.movements || []).filter(m =>
      m.type === 'Stock In' && (m.supplierId === supplier.id || (!m.supplierId && m.supplierName === supplier.name))
    );
  },

  prodNames(ids = []) {
    return ids.map(id => (this.products.find(p => p.id === id) || {}).name).filter(Boolean);
  },

  filtered() {
    const s = this.state, q = s.search.toLowerCase();
    return this.suppliers.filter(sup => {
      if (s.status && sup.status !== s.status) return false;
      if (s.product && !(sup.productIds || []).includes(s.product)) return false;
      if (!q) return true;
      const hay = [sup.id, sup.name, sup.contactPerson, sup.phone, sup.email, sup.address, ...this.prodNames(sup.productIds)].join(' ').toLowerCase();
      return hay.includes(q);
    });
  },

  renderTable() {
    const tbody = document.getElementById('sup-tbody');
    if (!tbody) return;
    const isAdmin = Auth.isAdmin();
    const canEditSup = isAdmin || Auth.can('suppliers');
    const list = this.filtered();
    const pg = Utils.paginate(list, this.state.page, Prefs.get('pageSize'));
    this.state.page = pg.page;
    tbody.innerHTML = pg.items.length ? pg.items.map(s => {
      const names = this.prodNames(s.productIds);
      return `<tr>
        <td class="mono">${Utils.esc(s.id)}</td>
        <td><div class="cell-title">${Utils.esc(s.name)}</div><div class="cell-sub text-nowrap-ellipsis" title="${Utils.esc(s.address)}">${Utils.esc(s.address || '')}</div></td>
        <td>${Utils.esc(s.contactPerson || '—')}</td>
        <td>${Utils.esc(s.phone || '—')}</td>
        <td class="small">${Utils.esc(s.email || '—')}</td>
        <td>${names.length
          ? names.slice(0, 3).map(n => `<span class="badge badge-soft-success me-1">${Utils.esc(n)}</span>`).join('') +
            (names.length > 3 ? `<span class="badge badge-soft-secondary">+${names.length - 3}</span>` : '')
          : '<span class="text-muted small">None assigned</span>'}</td>
        <td><span class="badge badge-soft-${s.status === 'active' ? 'success' : 'secondary'} text-capitalize">${s.status}</span></td>
        <td class="text-end text-nowrap">
          <button class="btn btn-light btn-action" data-act="view" data-id="${s.id}" title="View"><i class="bi bi-eye"></i></button>
          ${canEditSup ? `<button class="btn btn-light btn-action" data-act="edit" data-id="${s.id}" title="Edit"><i class="bi bi-pencil"></i></button>` : ''}
          ${isAdmin ? `<button class="btn btn-light btn-action text-danger" data-act="delete" data-id="${s.id}" title="Delete"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>`;
    }).join('') : Utils.emptyRow(8, 'truck', this.suppliers.length ? 'No matching suppliers' : 'No suppliers yet',
      'Add your ingredient and food suppliers to keep contact details and supplied products organized.');
    document.getElementById('sup-pager').innerHTML = Utils.pagerHTML(pg);
  },

  openForm(supplier = null) {
    if (!Auth.isAdmin() && !Auth.can('suppliers')) {
      Utils.toast('You do not have permission to add or edit suppliers.', 'warning');
      return;
    }
    const isEdit = !!supplier;
    const s = supplier || {
      id: Utils.nextId('SUP-', this.suppliers.map(x => x.id), 3),
      name: '', contactPerson: '', phone: '', email: '', address: '', productIds: [], status: 'active'
    };
    const ingCats = (typeof Prefs !== 'undefined' && Array.isArray(Prefs.INGREDIENT_CATEGORIES))
      ? Prefs.INGREDIENT_CATEGORIES
      : [{ id: 'INGCAT-08', name: 'Kitchen Supplies' }];
    const units = (typeof Inventory !== 'undefined' && Array.isArray(Inventory.UNITS))
      ? Inventory.UNITS
      : ['kg', 'g', 'L', 'mL', 'pack', 'pc', 'box', 'bottle', 'can', 'tray'];
    const newlyAddedIds = new Set();

    const m = Utils.modal({
      title: isEdit ? '<i class="bi bi-pencil-square me-2"></i>Edit Supplier' : '<i class="bi bi-truck me-2"></i>Add Supplier',
      size: 'lg', staticBackdrop: true,
      body: `<form id="sup-form" novalidate><div class="row g-3">
        <div class="col-sm-4"><label class="form-label">Supplier ID</label><input class="form-control mono" name="id" value="${Utils.esc(s.id)}" readonly></div>
        <div class="col-sm-8"><label class="form-label required">Supplier Name</label><input class="form-control" name="name" value="${Utils.esc(s.name)}" maxlength="80" autofocus></div>
        <div class="col-sm-6"><label class="form-label required">Contact Person</label><input class="form-control" name="contactPerson" value="${Utils.esc(s.contactPerson)}" maxlength="80"></div>
        <div class="col-sm-6"><label class="form-label required">Contact Number</label><input class="form-control" name="phone" value="${Utils.esc(s.phone)}" placeholder="e.g. 0917 111 2233" maxlength="20"></div>
        <div class="col-sm-8"><label class="form-label">Email</label><input type="email" class="form-control" name="email" value="${Utils.esc(s.email)}" maxlength="80"></div>
        <div class="col-sm-4"><label class="form-label">Status</label>
          <select class="form-select" name="status"><option value="active">Active</option><option value="inactive" ${s.status === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>
        <div class="col-12"><label class="form-label required">Business Address</label><textarea class="form-control" name="address" rows="2" maxlength="200">${Utils.esc(s.address)}</textarea></div>
        <div class="col-12">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div>
              <label class="form-label mb-0">Ingredients Supplied <span class="text-muted fw-normal small">(Raw Ingredients Only)</span></label>
              <div class="form-text mt-0">Suppliers can only restock raw ingredients assigned here. Finished menu products cannot be supplied.</div>
            </div>
            <button type="button" class="btn btn-soft btn-sm" id="sup-toggle-new-ing">
              <i class="bi bi-plus-circle me-1"></i>Add New Ingredient
            </button>
          </div>

          <!-- Inline Brand-New Raw Ingredient Creator -->
          <div class="p-3 mb-2 border rounded-3 bg-light d-none" id="sup-new-ing-box">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="fw-semibold small"><i class="bi bi-box-seam text-primary me-1"></i>Create Brand-New Raw Ingredient</span>
              <span class="text-muted small">Adds to Inventory &amp; selects for this supplier</span>
            </div>
            <div class="row g-2">
              <div class="col-sm-6">
                <label class="form-label small mb-1 required" for="sni-name">Ingredient Name</label>
                <input type="text" class="form-control form-control-sm" id="sni-name" maxlength="80" placeholder="e.g. Fresh Lettuce, Tomato Sauce">
              </div>
              <div class="col-sm-6">
                <label class="form-label small mb-1 required" for="sni-cat">Category</label>
                <select class="form-select form-select-sm" id="sni-cat">
                  ${ingCats.map(c => `<option value="${Utils.esc(c.id)}">${Utils.esc(c.name)}</option>`).join('')}
                </select>
              </div>
              <div class="col-sm-3 col-6">
                <label class="form-label small mb-1 required" for="sni-unit">Unit</label>
                <select class="form-select form-select-sm" id="sni-unit">
                  ${units.map(u => `<option value="${Utils.esc(u)}">${Utils.esc(u)}</option>`).join('')}
                </select>
              </div>
              <div class="col-sm-3 col-6">
                <label class="form-label small mb-1 required" for="sni-cost">Unit Cost (${Utils.currencySymbol()})</label>
                <input type="number" class="form-control form-control-sm" id="sni-cost" min="0" step="0.01" value="50">
              </div>
              <div class="col-sm-3 col-6">
                <label class="form-label small mb-1 required" for="sni-reorder">Reorder Level</label>
                <input type="number" class="form-control form-control-sm" id="sni-reorder" min="0" step="any" value="10">
              </div>
              <div class="col-sm-3 col-6">
                <label class="form-label small mb-1" for="sni-shelf">Shelf Life (Days)</label>
                <input type="number" class="form-control form-control-sm" id="sni-shelf" min="1" max="3650" step="1" value="14">
              </div>
              <div class="col-12">
                <div class="text-danger small d-none" id="sni-error"></div>
                <div class="d-flex justify-content-end gap-2 mt-1">
                  <button type="button" class="btn btn-light btn-sm" id="sni-cancel">Cancel</button>
                  <button type="button" class="btn btn-primary btn-sm" id="sni-save"><i class="bi bi-plus-lg me-1"></i>Create &amp; Select Ingredient</button>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-2 p-2 border rounded-3" id="sup-ing-list" style="max-height:210px;overflow-y:auto"></div>
        </div>
      </div></form>`,
      footer: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
        <button class="btn btn-primary" id="sup-save"><i class="bi bi-check-lg me-1"></i>${isEdit ? 'Save Changes' : 'Add Supplier'}</button>`
    });
    const form = m.el.querySelector('#sup-form');
    const ingListEl = m.el.querySelector('#sup-ing-list');
    const newIngBox = m.el.querySelector('#sup-new-ing-box');
    const toggleNewIngBtn = m.el.querySelector('#sup-toggle-new-ing');
    const sniError = m.el.querySelector('#sni-error');

    const getCheckedIds = () => new Set(
      Array.from(ingListEl.querySelectorAll('input[name="productIds"]:checked')).map(cb => cb.value)
    );

    const renderIngCheckboxes = (selectedSet) => {
      ingListEl.innerHTML = this.products.length ? this.products.map(p => `<div class="col-sm-6">
        <label class="form-check d-flex align-items-center gap-2 mb-0">
          <input type="checkbox" class="form-check-input mt-0" name="productIds" value="${Utils.esc(p.id)}" ${selectedSet.has(p.id) ? 'checked' : ''}>
          <span class="small">${Utils.esc(p.name)} <span class="text-muted">(${Utils.esc(p.id)})</span>${newlyAddedIds.has(p.id) ? ' <span class="badge badge-soft-info">New</span>' : ''}</span>
        </label></div>`).join('') : '<div class="text-muted small">No raw ingredients available. Click "Add New Ingredient" above to create one.</div>';
    };
    renderIngCheckboxes(new Set(s.productIds || []));

    toggleNewIngBtn.addEventListener('click', () => {
      const opening = newIngBox.classList.toggle('d-none') === false;
      if (opening) {
        sniError.classList.add('d-none');
        m.el.querySelector('#sni-name').focus();
      }
    });
    m.el.querySelector('#sni-cancel').addEventListener('click', () => {
      newIngBox.classList.add('d-none');
      sniError.classList.add('d-none');
    });

    m.el.querySelector('#sni-save').addEventListener('click', async ev => {
      const btn = ev.currentTarget;
      try {
        sniError.classList.add('d-none');
        const name = m.el.querySelector('#sni-name').value.trim();
        const categoryId = m.el.querySelector('#sni-cat').value;
        const unit = m.el.querySelector('#sni-unit').value || 'pc';
        const costRaw = m.el.querySelector('#sni-cost').value;
        const reorderRaw = m.el.querySelector('#sni-reorder').value;
        const shelfDays = parseInt(m.el.querySelector('#sni-shelf').value, 10) > 0 ? parseInt(m.el.querySelector('#sni-shelf').value, 10) : 14;

        const allExisting = await DB.getAll('products');
        let errMsg = '';
        if (!name || name.length < 2) errMsg = 'Enter an ingredient name (at least 2 characters).';
        else if (allExisting.some(x => String(x.name || '').toLowerCase() === name.toLowerCase())) errMsg = `An item named "${name}" already exists.`;
        else if (!categoryId) errMsg = 'Select an ingredient category.';
        else if (!Utils.isNonNegNumber(costRaw)) errMsg = 'Enter a valid unit cost (0 or more).';
        else if (!Utils.isNonNegNumber(reorderRaw)) errMsg = 'Enter a valid reorder level (0 or more).';

        if (errMsg) {
          sniError.textContent = errMsg;
          sniError.classList.remove('d-none');
          return;
        }

        btn.disabled = true;
        const ingIds = allExisting
          .filter(x => x.isIngredient || String(x.id || '').startsWith('ING-'))
          .map(x => x.id);
        const newId = Utils.nextId('ING-', ingIds, 3);
        const catObj = ingCats.find(c => c.id === categoryId);
        const nowIso = new Date().toISOString();
        const cost = Utils.round2(costRaw);
        const newIng = {
          id: newId,
          name,
          categoryId,
          categoryName: catObj ? catObj.name : 'Kitchen Supplies',
          cost,
          price: cost,
          stock: 0,
          reorderLevel: Utils.roundQty(parseFloat(reorderRaw) || 0),
          unit,
          description: '',
          status: 'active',
          isIngredient: true,
          image: (typeof Prefs !== 'undefined' && Prefs.defaultFoodImage ? Prefs.defaultFoodImage({ id: newId, name, isIngredient: true }) : '') || 'assets/images/ingredients/placeholder-ingredient.svg',
          defaultShelfLifeDays: shelfDays,
          batches: [],
          createdAt: nowIso,
          updatedAt: nowIso
        };
        await DB.put('products', newIng);
        if (isEdit) {
          const curSup = await DB.get('suppliers', s.id);
          if (curSup) {
            curSup.productIds = [...new Set([...(curSup.productIds || []), newId])];
            await DB.put('suppliers', curSup);
            s.productIds = curSup.productIds;
          }
        }
        const checked = getCheckedIds();
        checked.add(newId);
        newlyAddedIds.add(newId);
        this.products.push(newIng);
        this.products.sort((a, b) => a.name.localeCompare(b.name));
        renderIngCheckboxes(checked);

        const filterSel = document.getElementById('sup-prod');
        if (filterSel) {
          filterSel.innerHTML = '<option value="">All supplied ingredients</option>' +
            this.products.map(p => `<option value="${p.id}">${Utils.esc(p.name)}</option>`).join('');
          filterSel.value = this.state.product;
        }

        m.el.querySelector('#sni-name').value = '';
        newIngBox.classList.add('d-none');
        if (typeof App !== 'undefined' && App.dataChanged) App.dataChanged();
        Utils.toast(`Brand-new ingredient "${name}" (${newId}) added to Inventory and selected!`);
      } catch (err) {
        sniError.textContent = DB.friendlyError(err);
        sniError.classList.remove('d-none');
      } finally {
        btn.disabled = false;
      }
    });

    form.addEventListener('submit', e => { e.preventDefault(); m.el.querySelector('#sup-save').click(); });
    m.el.querySelector('#sup-save').addEventListener('click', async ev => {
      const d = Utils.formData(form), errors = {};
      if (!d.name || d.name.length < 2) errors.name = 'Supplier name is required.';
      else if (this.suppliers.some(x => x.name.toLowerCase() === d.name.toLowerCase() && (!isEdit || x.id !== s.id))) errors.name = 'A supplier with this name already exists.';
      if (!d.contactPerson) errors.contactPerson = 'Contact person is required.';
      if (!d.phone) errors.phone = 'Contact number is required.';
      else if (!Utils.isPhone(d.phone)) errors.phone = 'Enter a valid phone number (7–15 digits).';
      if (d.email && !Utils.isEmail(d.email)) errors.email = 'Enter a valid email address.';
      if (!d.address) errors.address = 'Business address is required.';
      if (!Utils.showErrors(form, errors)) return;
      const validIngIds = new Set(this.products.map(p => p.id));
      const productIds = (d.productIds ? [].concat(d.productIds) : []).filter(id => validIngIds.has(id));
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        await DB.put('suppliers', {
          id: s.id, name: d.name, contactPerson: d.contactPerson, phone: d.phone,
          email: d.email || '', address: d.address, productIds,
          status: d.status === 'inactive' ? 'inactive' : 'active',
          createdAt: s.createdAt || new Date().toISOString()
        });
        Utils.toast(isEdit ? 'Supplier updated.' : 'Supplier added.');
        m.close();
        await this.load();
      } catch (err) {
        Utils.toast(DB.friendlyError(err), 'danger');
        btn.disabled = false;
      }
    });
  },

  view(s) {
    const isAdmin = Auth.isAdmin();
    const canEditSup = isAdmin || Auth.can('suppliers');
    const prods = (s.productIds || []).map(id => this.products.find(p => p.id === id)).filter(Boolean);
    const logs = this.supplierLogs(s);
    const totalSuppliedQty = logs.reduce((sum, mv) => sum + (Number(mv.quantity) || 0), 0);
    const m = Utils.modal({
      title: '<i class="bi bi-truck me-2"></i>Supplier Details &amp; Stock Log', size: 'lg',
      body: `
        <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
          <h4 class="mb-0">${Utils.esc(s.name)}</h4>
          <span class="badge badge-soft-${s.status === 'active' ? 'success' : 'secondary'} text-capitalize">${s.status}</span>
        </div>
        <div class="detail-grid mb-4">
          <div><div class="detail-label">Supplier ID</div><div class="detail-value mono">${Utils.esc(s.id)}</div></div>
          <div><div class="detail-label">Contact Person</div><div class="detail-value">${Utils.esc(s.contactPerson)}</div></div>
          <div><div class="detail-label">Contact Number</div><div class="detail-value">${Utils.esc(s.phone)}</div></div>
          <div><div class="detail-label">Email</div><div class="detail-value">${Utils.esc(s.email || '—')}</div></div>
          <div><div class="detail-label">Restock Deliveries</div><div class="detail-value">${Utils.num(logs.length)} (${Utils.num(totalSuppliedQty)} units)</div></div>
          <div style="grid-column:1/-1"><div class="detail-label">Business Address</div><div class="detail-value">${Utils.esc(s.address)}</div></div>
        </div>
        <h6 class="fw-semibold">Assigned Raw Ingredients (${prods.length})</h6>
        <div class="table-wrap mb-4"><table class="table table-sm">
          <thead><tr><th>ID</th><th>Ingredient</th>${isAdmin ? '<th class="text-end">Unit Cost</th>' : ''}<th class="text-end">Current Stock</th><th>Status</th></tr></thead>
          <tbody>${prods.length ? prods.map(p => `<tr>
            <td class="mono">${Utils.esc(p.id)}</td><td class="fw-semibold">${Utils.esc(p.name)}</td>
            ${isAdmin ? `<td class="text-end">${Utils.money(p.cost)}</td>` : ''}<td class="text-end">${Utils.num(p.stock)} ${Utils.esc(p.unit)}</td>
            <td>${Utils.stockBadge(p)}</td></tr>`).join('')
          : Utils.emptyRow(isAdmin ? 5 : 4, 'box', 'No raw ingredients linked to this supplier')}</tbody></table></div>
        <h6 class="fw-semibold">Supplier Stock Log (${logs.length})</h6>
        <div class="table-wrap"><table class="table table-sm">
          <thead><tr><th>Date &amp; Time</th><th>Ingredient</th><th>Batch ID</th><th class="text-end">Qty Stocked</th><th>Expiration</th><th>Recorded By</th></tr></thead>
          <tbody>${logs.length ? logs.map(mv => `<tr>
            <td class="small">${Utils.fmtDateTime(mv.date)}</td>
            <td class="fw-semibold">${Utils.esc(mv.productName)} <span class="mono text-muted small">(${Utils.esc(mv.productId)})</span></td>
            <td class="mono small">${Utils.esc(mv.batchId || '—')}</td>
            <td class="text-end text-success fw-semibold">+${Utils.num(mv.quantity)}</td>
            <td class="small">${mv.expirationDate ? Utils.fmtDate(mv.expirationDate) : '—'}</td>
            <td class="small">${Utils.esc(mv.userName || 'System')}</td></tr>`).join('')
          : Utils.emptyRow(6, 'clock-history', 'No restock deliveries logged for this supplier yet')}</tbody></table></div>`,
      footer: `<button class="btn btn-light" data-bs-dismiss="modal">Close</button>
        ${canEditSup ? '<button class="btn btn-primary" id="sup-view-edit"><i class="bi bi-pencil me-1"></i>Edit Supplier</button>' : ''}`
    });
    const editBtn = m.el.querySelector('#sup-view-edit');
    if (editBtn) editBtn.addEventListener('click', () => { m.close(); setTimeout(() => this.openForm(s), 300); });
  },

  async remove(s) {
    if (!Auth.isAdmin()) {
      Utils.toast('Only an Administrator can delete suppliers.', 'warning');
      return;
    }
    const ok = await Utils.confirm({
      title: 'Delete supplier', danger: true, confirmText: 'Delete Supplier',
      message: `Delete supplier <strong>${Utils.esc(s.name)}</strong> (${Utils.esc(s.id)})?`
    });
    if (!ok) return;
    try {
      await DB.remove('suppliers', s.id);
      Utils.toast('Supplier deleted.');
      await this.load();
    } catch (err) { Utils.toast(DB.friendlyError(err), 'danger'); }
  },

  async exportCSV(list) {
    if (!Auth.isAdmin()) {
      Utils.toast('Only an Administrator can export supplier records.', 'warning');
      return;
    }
    if (!list) { await this.load(); list = this.suppliers; }
    Utils.exportCSV(`suppliers-${Utils.stamp()}.csv`, [
      { label: 'Supplier ID', key: 'id' }, { label: 'Supplier Name', key: 'name' },
      { label: 'Contact Person', key: 'contactPerson' }, { label: 'Contact Number', key: 'phone' },
      { label: 'Email', key: 'email' }, { label: 'Business Address', key: 'address' },
      { label: 'Products Supplied', value: s => this.prodNames(s.productIds).join('; ') },
      { label: 'Status', key: 'status' }
    ], list);
  }
};
